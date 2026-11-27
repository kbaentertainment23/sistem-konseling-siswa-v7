import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { useSibk } from '../context/SibkContext';
import type { ClassDelegation, UserAccount, UserRole } from '../types/sibk';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { ClassCounselorMapTab } from '../components/ClassCounselorMapTab';
import {
  formatDelegationDateShort,
  getActiveGranularPermissionOptions,
  getClassDelegationStatus,
  getLocalTodayDateISO,
  GRANULAR_PERMISSION_OPTIONS,
  MAX_CLASS_DELEGATIONS_PER_USER,
  normalizeUserClassAssignments,
  normalizeUserClassDelegations,
  normalizeUserGranularPermissions,
  resolveEffectiveClassAccessSummary,
  resolvePermanentClassIds,
  resolveUserGranularPermissions,
  validateAndNormalizeClassDelegation,
  type GranularPermissionKey,
  type ResolvedUserGranularPermissions,
} from '../utils/classAccessLogic';
import {
  buildClassCounselorMap,
  computeAssignedStudentWorkload,
  countActiveStudentsByClass,
  groupClassesByLevel,
  mergeUserAccountsWithDefaults,
  toggleLevelClassSelection,
} from '../utils/classMappingLogic';
import {
  canPreviewUserAccount,
  filterUserAccounts,
  resolveCurrentUserPassword,
} from '../utils/profileAndPreviewLogic';
import { useModalDismiss } from '../utils/useModalDismiss';
import { useModalScrollLock } from '../utils/useModalScrollLock';

const DEFAULT_FORM_PERMISSIONS: ResolvedUserGranularPermissions = {
  canManageOwnStudents: false,
  canImportOwnStudents: false,
  canDeleteOwnCases: false,
  canExportAllReports: false,
};

export const UsersView: React.FC = () => {
  const {
    users,
    classes,
    students,
    auditLogs,
    currentUser,
    realCurrentUser,
    saveUserAccount,
    deleteUserAccount,
    startPreviewAsUser,
  } = useSibk();

  const [activeTab, setActiveTab] = useState<'accounts' | 'map'>('accounts');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllPasswords, setShowAllPasswords] = useState(true);
  const [rowPasswordOverride, setRowPasswordOverride] = useState<Record<string, boolean>>({});
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [showArchivedInForm, setShowArchivedInForm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Guru BK');
  const [assignedClassId, setAssignedClassId] = useState('');
  const [assignedClassIds, setAssignedClassIds] = useState<string[]>([]);
  const [permissions, setPermissions] =
    useState<ResolvedUserGranularPermissions>(DEFAULT_FORM_PERMISSIONS);
  const [showPermissionsSection, setShowPermissionsSection] = useState(false);
  const [classDelegations, setClassDelegations] = useState<ClassDelegation[]>([]);
  const [showDelegationBuilder, setShowDelegationBuilder] = useState(false);
  const [delFromUserId, setDelFromUserId] = useState('');
  const [delClassIds, setDelClassIds] = useState<string[]>([]);
  const [delStartDate, setDelStartDate] = useState(() => getLocalTodayDateISO());
  const [delEndDate, setDelEndDate] = useState(() => getLocalTodayDateISO());
  const [delReason, setDelReason] = useState('');
  const [delError, setDelError] = useState('');
  const [active, setActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [pageFeedback, setPageFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Merge Firestore users with default bootstrap accounts (if not yet customized in Firestore)
  const displayedUsers = useMemo(() => mergeUserAccountsWithDefaults(users), [users]);

  const filteredUsers = useMemo(
    () => filterUserAccounts(displayedUsers, searchQuery),
    [displayedUsers, searchQuery]
  );

  const otherGuruBkCandidates = useMemo(
    () =>
      displayedUsers.filter(
        (u) => u.role === 'Guru BK' && u.active !== false && u.id !== editingId
      ),
    [displayedUsers, editingId]
  );

  const classByIdMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const { activeGroups, archivedClasses } = useMemo(
    () => groupClassesByLevel(classes),
    [classes]
  );

  const activeStudentCountByClass = useMemo(
    () => countActiveStudentsByClass(students),
    [students]
  );

  const selectedWorkload = useMemo(
    () => computeAssignedStudentWorkload(assignedClassIds, students),
    [assignedClassIds, students]
  );

  const mapSummary = useMemo(
    () => buildClassCounselorMap({ classes, users, students }).summary,
    [classes, users, students]
  );

  const activeClassIdList = useMemo(
    () => activeGroups.flatMap((g) => g.classes.map((c) => c.id)),
    [activeGroups]
  );

  const activePermissionCount = useMemo(
    () => Object.values(permissions).filter(Boolean).length,
    [permissions]
  );

  const editingTarget = useMemo(
    () => (editingId ? displayedUsers.find((u) => u.id === editingId) : undefined),
    [displayedUsers, editingId]
  );

  const editingCurrentPassword = useMemo(
    () => (editingTarget ? resolveCurrentUserPassword(editingTarget) : ''),
    [editingTarget]
  );

  const resetDelegationBuilder = () => {
    const today = getLocalTodayDateISO();
    setDelFromUserId('');
    setDelClassIds([]);
    setDelStartDate(today);
    setDelEndDate(today);
    setDelReason('');
    setDelError('');
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setEmail('');
    setRole('Guru BK');
    setAssignedClassId('');
    setAssignedClassIds([]);
    setPermissions(DEFAULT_FORM_PERMISSIONS);
    setShowPermissionsSection(false);
    setClassDelegations([]);
    setShowDelegationBuilder(false);
    resetDelegationBuilder();
    setActive(true);
    setShowArchivedInForm(false);
    setModalError(null);
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormModalOpen(false);
    resetForm();
  };

  useModalScrollLock(formModalOpen);
  const formModalBackdropProps = useModalDismiss({
    open: formModalOpen,
    onClose: closeFormModal,
    disabled: saving,
  });

  const openCreateModal = () => {
    resetForm();
    setPageFeedback(null);
    setActiveTab('accounts');
    setFormModalOpen(true);
  };

  const startEdit = (acc: UserAccount) => {
    const resolvedPermanentIds = resolvePermanentClassIds(acc);
    const hasArchivedAssigned = archivedClasses.some((c) => resolvedPermanentIds.includes(c.id));
    const resolvedPerms =
      acc.role === 'Guru BK' ? resolveUserGranularPermissions(acc) : DEFAULT_FORM_PERMISSIONS;
    const normalizedDelegations = normalizeUserClassDelegations(acc.role, acc.classDelegations);
    setEditingId(acc.id);
    setName(acc.name);
    setUsername(acc.username || '');
    setPassword('');
    setShowPassword(false);
    setEmail(acc.email || '');
    setRole(acc.role);
    setAssignedClassId(acc.assignedClassId || resolvedPermanentIds[0] || '');
    setAssignedClassIds(resolvedPermanentIds);
    setPermissions(resolvedPerms);
    setShowPermissionsSection(Object.values(resolvedPerms).some(Boolean));
    setClassDelegations(normalizedDelegations);
    setShowDelegationBuilder(false);
    resetDelegationBuilder();
    setActive(acc.active !== false);
    setShowArchivedInForm(hasArchivedAssigned);
    setModalError(null);
    setPageFeedback(null);
    setActiveTab('accounts');
    setFormModalOpen(true);
  };

  const toggleAssignedClass = (classId: string) => {
    setAssignedClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const toggleGranularPermission = (key: GranularPermissionKey) => {
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSelectDelegationSource = (sourceUserId: string) => {
    setDelFromUserId(sourceUserId);
    setDelError('');
    if (!sourceUserId) return;
    const sourceUser = otherGuruBkCandidates.find((u) => u.id === sourceUserId);
    if (!sourceUser) return;
    const sourceClassIds = resolvePermanentClassIds(sourceUser).filter((id) =>
      classByIdMap.has(id)
    );
    if (sourceClassIds.length > 0) {
      setDelClassIds(sourceClassIds);
    }
  };

  const toggleDelegationClass = (classId: string) => {
    setDelError('');
    setDelClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const handleAddDelegation = () => {
    setDelError('');
    if (classDelegations.length >= MAX_CLASS_DELEGATIONS_PER_USER) {
      setDelError(`Maksimal ${MAX_CLASS_DELEGATIONS_PER_USER} entri delegasi per akun Guru BK.`);
      return;
    }
    const sourceUser = delFromUserId
      ? otherGuruBkCandidates.find((u) => u.id === delFromUserId)
      : undefined;
    const validated = validateAndNormalizeClassDelegation({
      classIds: delClassIds,
      startDate: delStartDate,
      endDate: delEndDate,
      fromUserId: sourceUser?.id,
      fromUserName: sourceUser?.name,
      reason: delReason,
    });
    if (!validated.ok) {
      setDelError(validated.error);
      return;
    }
    setClassDelegations((prev) => [...prev, validated.delegation]);
    resetDelegationBuilder();
    setShowDelegationBuilder(false);
  };

  const handleRemoveDelegation = (delegationId: string) => {
    setClassDelegations((prev) => prev.filter((d) => d.id !== delegationId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, '');
    if (!cleanName || !cleanUsername) {
      setModalError('Nama lengkap dan username wajib diisi.');
      return;
    }

    const duplicate = displayedUsers.find(
      (u) => u.id !== editingId && (u.username || '').trim().toLowerCase() === cleanUsername
    );
    if (duplicate) {
      setModalError(`Username "${cleanUsername}" sudah digunakan oleh ${duplicate.name}.`);
      return;
    }

    const existing = editingId ? displayedUsers.find((u) => u.id === editingId) : undefined;
    const existingResolvedPw = existing ? resolveCurrentUserPassword(existing) : '';
    const finalPassword = password.trim() || existing?.password || existingResolvedPw || '';
    if (!finalPassword) {
      setModalError('Password wajib diisi untuk akun baru.');
      return;
    }
    if (finalPassword.length < 4) {
      setModalError('Password minimal 4 karakter.');
      return;
    }

    let pendingDelegations = classDelegations;
    if (role === 'Guru BK' && showDelegationBuilder && delClassIds.length > 0) {
      if (pendingDelegations.length >= MAX_CLASS_DELEGATIONS_PER_USER) {
        const msg = `Maksimal ${MAX_CLASS_DELEGATIONS_PER_USER} entri delegasi per akun Guru BK.`;
        setDelError(msg);
        setModalError(msg);
        return;
      }
      const sourceUser = delFromUserId
        ? otherGuruBkCandidates.find((u) => u.id === delFromUserId)
        : undefined;
      const pendingValidated = validateAndNormalizeClassDelegation({
        classIds: delClassIds,
        startDate: delStartDate,
        endDate: delEndDate,
        fromUserId: sourceUser?.id,
        fromUserName: sourceUser?.name,
        reason: delReason,
      });
      if (!pendingValidated.ok) {
        setDelError(pendingValidated.error);
        setModalError(pendingValidated.error);
        return;
      }
      pendingDelegations = [...pendingDelegations, pendingValidated.delegation];
    }

    setSaving(true);
    try {
      const targetId = editingId || `usr_${Date.now()}`;
      const normalizedAssignment = normalizeUserClassAssignments({
        role,
        assignedClassId,
        assignedClassIds,
      });
      const normalizedPermissions = normalizeUserGranularPermissions(role, permissions);
      const normalizedDelegations = normalizeUserClassDelegations(role, pendingDelegations);
      await saveUserAccount({
        id: targetId,
        uid: existing?.uid || targetId,
        name: cleanName,
        ...(existing?.nip ? { nip: existing.nip } : {}),
        username: cleanUsername,
        password: finalPassword,
        email: email.trim().toLowerCase() || `${cleanUsername}@sibk.local`,
        role,
        assignedClassId: normalizedAssignment.assignedClassId,
        assignedClassIds: normalizedAssignment.assignedClassIds,
        permissions: normalizedPermissions ?? {},
        classDelegations: normalizedDelegations,
        active,
        createdAt: existing?.createdAt || new Date().toISOString(),
      });
      setPageFeedback({
        type: 'success',
        text: editingId
          ? `Akun "${cleanName}" (@${cleanUsername}) berhasil diperbarui.`
          : `Akun baru "${cleanName}" (@${cleanUsername}) berhasil ditambahkan.`,
      });
      setFormModalOpen(false);
      resetForm();
    } catch {
      setModalError('Gagal menyimpan akun. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc: UserAccount) => {
    if (acc.id === currentUser?.id) return;
    await saveUserAccount({
      ...acc,
      active: acc.active === false,
    });
  };

  const isRowPasswordVisible = (userId: string) =>
    rowPasswordOverride[userId] ?? showAllPasswords;

  const toggleRowPasswordVisibility = (userId: string) => {
    setRowPasswordOverride((prev) => {
      const current = prev[userId] ?? showAllPasswords;
      return { ...prev, [userId]: !current };
    });
  };

  const handleToggleAllPasswords = () => {
    setShowAllPasswords((prev) => !prev);
    setRowPasswordOverride({});
  };

  const handleCopyPassword = async (userId: string, pw: string) => {
    if (!pw) return;
    try {
      await navigator.clipboard.writeText(pw);
      setCopiedUserId(userId);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedUserId(null);
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  const getRoleBadgeClass = (r: UserRole) => {
    if (r === 'Administrator') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (r === 'Guru BK') return 'bg-sky-50 text-sky-700 border-sky-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Manajemen Pengguna &amp; Akun Login
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola akun login Administrator, Guru BK, dan Wali Kelas · Pantau username, password,
            serta kelas binaan secara realtime
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div
          role="tablist"
          aria-label="Tampilan manajemen pengguna"
          className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-xl self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'accounts'}
            onClick={() => setActiveTab('accounts')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'accounts'
                ? 'bg-white text-[#1E3A5F] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            Akun Login ({displayedUsers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'map'}
            onClick={() => setActiveTab('map')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'map'
                ? 'bg-white text-[#1E3A5F] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            Peta Kelas Binaan
            {mapSummary.uncoveredClassesCount > 0 && (
              <span className="px-1.5 py-0.5 text-[11px] font-bold font-mono rounded bg-amber-100 text-amber-900 border border-amber-300">
                {mapSummary.uncoveredClassesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'map' ? (
        <ClassCounselorMapTab
          classes={classes}
          users={users}
          students={students}
          onSaveUserAccount={saveUserAccount}
          onSwitchToAccountsTab={() => setActiveTab('accounts')}
        />
      ) : (
        <div className="space-y-6">
          {pageFeedback && (
            <div
              role={pageFeedback.type === 'error' ? 'alert' : 'status'}
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm ${
                pageFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {pageFeedback.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                )}
                <span>{pageFeedback.text}</span>
              </div>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => setPageFeedback(null)}
                className="p-1 text-slate-500 hover:text-slate-800 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Full-Width Daftar Akun Login */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Table Toolbar */}
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#1E3A5F]/10 text-[#1E3A5F] flex items-center justify-center shrink-0 mt-0.5">
                  <Shield className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900">
                    Daftar Akun Login ({displayedUsers.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Password otomatis terbarui realtime saat pengguna mengubahnya di menu profil
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                <div className="relative w-full sm:w-52">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Cari akun pengguna"
                    placeholder="Cari nama, username..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50/70 focus:bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleToggleAllPasswords}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {showAllPasswords ? (
                    <>
                      <EyeOff className="w-4 h-4 text-slate-500" />
                      Sembunyikan Password
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4 text-slate-500" />
                      Tampilkan Password
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-4 h-4" />
                  Tambah Akun
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Nama &amp; Peran</th>
                    <th className="px-4 py-3 font-semibold">Username</th>
                    <th className="px-4 py-3 font-semibold">Password</th>
                    <th className="px-4 py-3 font-semibold">Kelas Binaan</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                        Tidak ada akun pengguna yang cocok dengan pencarian &ldquo;{searchQuery}
                        &rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = u.id === currentUser?.id;
                      const classSummary = resolveEffectiveClassAccessSummary(u, classes);
                      const activePerms = getActiveGranularPermissionOptions(u);
                      const scheduledDelegationCount = (u.classDelegations || []).filter(
                        (d) => getClassDelegationStatus(d) === 'scheduled'
                      ).length;
                      const isActive = u.active !== false;
                      const effectivePw = resolveCurrentUserPassword(u);
                      const pwVisible = isRowPasswordVisible(u.id);
                      const isCopied = copiedUserId === u.id;

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-slate-900">{u.name}</span>
                              {isSelf && (
                                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                                  Anda
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded border ${getRoleBadgeClass(
                                  u.role
                                )}`}
                              >
                                {u.role}
                              </span>
                              {u.nip && (
                                <span className="text-[11px] font-mono text-slate-500">
                                  NIP. {u.nip}
                                </span>
                              )}
                            </div>
                            {u.email && !u.email.endsWith('@sibk.local') && (
                              <div className="text-xs text-slate-500 truncate max-w-[240px] mt-0.5">
                                {u.email}
                              </div>
                            )}
                            {activePerms.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {activePerms.map((perm) => (
                                  <span
                                    key={`${u.id}-${perm.key}`}
                                    title={perm.description}
                                    className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap"
                                  >
                                    {perm.shortLabel}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <span className="font-mono font-semibold text-slate-800">
                              {u.username ? `@${u.username}` : '—'}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            {effectivePw ? (
                              <div className="inline-flex items-center gap-1">
                                <span
                                  data-testid={`user-password-${u.id}`}
                                  className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 font-mono text-xs font-semibold text-slate-800 tracking-wide"
                                >
                                  {pwVisible ? effectivePw : '••••••••'}
                                </span>
                                <button
                                  type="button"
                                  aria-label={
                                    pwVisible
                                      ? `Sembunyikan password ${u.name}`
                                      : `Tampilkan password ${u.name}`
                                  }
                                  title={
                                    pwVisible ? 'Sembunyikan password' : 'Tampilkan password'
                                  }
                                  onClick={() => toggleRowPasswordVisibility(u.id)}
                                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors"
                                >
                                  {pwVisible ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Salin password ${u.name}`}
                                  title={isCopied ? 'Tersalin!' : 'Salin password'}
                                  onClick={() => handleCopyPassword(u.id, effectivePw)}
                                  className={`p-1.5 rounded-md transition-colors ${
                                    isCopied
                                      ? 'text-emerald-700 bg-emerald-50'
                                      : 'text-slate-400 hover:text-[#1E3A5F] hover:bg-sky-50'
                                  }`}
                                >
                                  {isCopied ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded bg-slate-100 text-slate-500 border border-slate-200">
                                Belum diatur
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            {u.role === 'Administrator' ? (
                              <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                                Semua Kelas
                              </span>
                            ) : (
                              <div className="space-y-1.5">
                                {classSummary.permanentClasses.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {classSummary.permanentClasses.map((cls) => (
                                      <span
                                        key={cls.id}
                                        className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap"
                                      >
                                        {cls.name}
                                      </span>
                                    ))}
                                  </div>
                                ) : classSummary.permanentClassIds.length > 0 ? (
                                  <span className="text-xs text-slate-600 font-mono">
                                    {classSummary.permanentClassIds.length} kelas
                                  </span>
                                ) : !classSummary.hasActiveDelegation ? (
                                  <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                    Belum diatur
                                  </span>
                                ) : null}

                                {classSummary.activeDelegations.map((entry) => (
                                  <div
                                    key={`${u.id}-act-del-${entry.delegation.id}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded bg-sky-50 text-sky-900 border border-sky-200 leading-snug"
                                  >
                                    <CalendarClock className="w-3 h-3 shrink-0 text-sky-700" />
                                    <span>
                                      Titipan: {entry.classNamesLabel} (s.d. {entry.endDateLabel})
                                    </span>
                                  </div>
                                ))}

                                {scheduledDelegationCount > 0 && (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                    {scheduledDelegationCount} delegasi terjadwal
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleToggleActive(u)}
                              title={
                                isSelf
                                  ? 'Akun Anda sendiri tidak bisa dinonaktifkan'
                                  : isActive
                                    ? 'Klik untuk nonaktifkan akun'
                                    : 'Klik untuk aktifkan akun'
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                              } disabled:cursor-default`}
                            >
                              {isActive ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" /> Aktif
                                </>
                              ) : (
                                <>
                                  <UserX className="w-3.5 h-3.5" /> Nonaktif
                                </>
                              )}
                            </button>
                          </td>

                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              {canPreviewUserAccount(realCurrentUser || currentUser, u) && (
                                <button
                                  type="button"
                                  onClick={() => startPreviewAsUser(u)}
                                  aria-label={`Pratinjau tampilan ${u.name}`}
                                  title={`Simulasikan tampilan sistem sebagai ${u.name}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5" /> Pratinjau
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startEdit(u)}
                                aria-label={`Edit akun ${u.name}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-sky-800 bg-slate-100 hover:bg-sky-50 rounded-md transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" /> Edit
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  aria-label={`Hapus pengguna ${u.name}`}
                                  onClick={() => setDeleteTarget(u)}
                                  className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Log */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-bold text-slate-900 mb-3">
              Log Aktivitas Pengguna (Audit Keamanan)
            </h2>
            <div className="divide-y divide-slate-100 text-sm max-h-64 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="text-slate-400 py-4">Belum ada log aktivitas tercatat.</p>
              ) : (
                auditLogs.slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">{log.action}</span>
                      <span className="text-slate-600 ml-2">{log.target}</span>
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      {log.userName} · {log.timestamp.slice(0, 19).replace('T', ' ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Popup Modal Tambah / Edit Akun Pengguna */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-form-modal-title"
          {...formModalBackdropProps}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#1E3A5F]/10 text-[#1E3A5F] flex items-center justify-center shrink-0">
                  {editingId ? <Pencil className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
                </div>
                <div className="min-w-0">
                  <h2
                    id="user-form-modal-title"
                    className="text-lg font-bold text-slate-900 truncate"
                  >
                    {editingId ? 'Edit Akun Login' : 'Tambah Akun Login Baru'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {editingId
                      ? 'Perbarui data akun, password, kelas binaan, izin, atau delegasi'
                      : 'Buat akun untuk Administrator, Guru BK, atau Wali Kelas'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup form akun pengguna"
                title="Keluar"
                disabled={saving}
                onClick={closeFormModal}
                className="p-1.5 text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 overflow-y-auto space-y-4 text-sm">
                {modalError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg border bg-red-50 border-red-200 text-red-700 text-xs font-medium"
                  >
                    {modalError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="user-modal-name"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Nama Lengkap *
                    </label>
                    <input
                      id="user-modal-name"
                      required
                      placeholder="Contoh: Dra. Ni Luh Sari, M.Pd."
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="user-modal-username"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Username Login *
                    </label>
                    <input
                      id="user-modal-username"
                      required
                      autoComplete="off"
                      placeholder="Contoh: guru_sari (tanpa spasi)"
                      value={username}
                      onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="user-modal-password"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Password {editingId ? '(Kosongkan jika tetap)' : '*'}
                    </label>
                    <div className="relative">
                      <input
                        id="user-modal-password"
                        type={showPassword ? 'text' : 'password'}
                        required={!editingId && !editingCurrentPassword}
                        autoComplete="new-password"
                        placeholder={
                          editingId ? 'Isi hanya jika ingin ganti password' : 'Minimal 4 karakter'
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-3 pr-9 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    {editingId && editingCurrentPassword && (
                      <p className="mt-1.5 text-xs text-slate-600 flex items-center gap-1.5 flex-wrap">
                        <span>Password saat ini:</span>
                        <span className="font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800">
                          {editingCurrentPassword}
                        </span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="user-modal-email"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Email (Opsional)
                    </label>
                    <input
                      id="user-modal-email"
                      type="email"
                      placeholder="nama@sekolah.sch.id"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="user-modal-role"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Peran / Hak Akses
                    </label>
                    <select
                      id="user-modal-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-sky-600"
                    >
                      <option value="Administrator">Administrator</option>
                      <option value="Guru BK">Guru BK</option>
                      <option value="Wali Kelas">Wali Kelas</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="user-modal-status"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Status Akun
                    </label>
                    <select
                      id="user-modal-status"
                      value={active ? 'active' : 'inactive'}
                      onChange={(e) => setActive(e.target.value === 'active')}
                      disabled={editingId === currentUser?.id}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                </div>

                {role === 'Administrator' && (
                  <div className="p-3.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 space-y-0.5">
                    <div className="font-semibold">Akses Penuh Semua Kelas</div>
                    <p className="text-indigo-700/90">
                      Administrator dapat mengelola seluruh kelas, siswa, kasus, laporan, serta
                      menetapkan kelas binaan setiap akun Guru BK.
                    </p>
                  </div>
                )}

                {role === 'Guru BK' && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="block font-medium text-slate-700">
                        Kelas Binaan Guru BK ({assignedClassIds.length}/{classes.length})
                      </label>
                      {classes.length > 0 && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setAssignedClassIds(
                                activeClassIdList.length > 0
                                  ? activeClassIdList
                                  : classes.map((c) => c.id)
                              )
                            }
                            className="px-2.5 py-1 text-xs font-medium text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded"
                          >
                            Pilih Semua
                          </button>
                          <button
                            type="button"
                            onClick={() => setAssignedClassIds([])}
                            className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded"
                          >
                            Kosongkan
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Quick select per level */}
                    {activeGroups.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeGroups.map((group) => {
                          const allInLevelSelected =
                            group.classes.length > 0 &&
                            group.classes.every((c) => assignedClassIds.includes(c.id));
                          return (
                            <button
                              key={group.level}
                              type="button"
                              onClick={() =>
                                setAssignedClassIds((prev) =>
                                  toggleLevelClassSelection(prev, group.classes)
                                )
                              }
                              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                                allInLevelSelected
                                  ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              Pilih Semua {group.level}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Live Student Workload Indicator */}
                    {classes.length > 0 && (
                      <div className="px-3 py-2 rounded-lg bg-sky-50/70 border border-sky-200 flex items-center justify-between gap-2 text-xs text-sky-900">
                        <span>Siswa aktif diampu:</span>
                        <span className="font-bold font-mono tabular-nums whitespace-nowrap">
                          {selectedWorkload.activeStudentCount} siswa (
                          {selectedWorkload.selectedClassCount} kelas)
                        </span>
                      </div>
                    )}

                    {classes.length === 0 ? (
                      <div className="p-3 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500">
                        Belum ada data kelas. Tambahkan kelas terlebih dahulu di menu Data Kelas.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-52 overflow-y-auto p-3 border border-slate-200 rounded-lg bg-slate-50/50">
                        {activeGroups.length === 0 ? (
                          <div className="text-xs text-slate-500 py-1">
                            Belum ada kelas aktif untuk tahun ajaran ini.
                          </div>
                        ) : (
                          activeGroups.map((group) => (
                            <div key={group.level} className="space-y-1.5">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-0.5">
                                Tingkat {group.level} ({group.classes.length})
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                {group.classes.map((c) => {
                                  const checked = assignedClassIds.includes(c.id);
                                  const stuCount = activeStudentCountByClass.get(c.id) || 0;
                                  return (
                                    <label
                                      key={c.id}
                                      className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                                        checked
                                          ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => toggleAssignedClass(c.id)}
                                          className="rounded border-slate-300 text-[#1E3A5F] focus:ring-sky-600 shrink-0"
                                        />
                                        <span className="truncate">{c.name}</span>
                                      </span>
                                      <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                                        {stuCount}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          ))
                        )}

                        {archivedClasses.length > 0 && (
                          <div className="pt-1.5 border-t border-slate-200">
                            <button
                              type="button"
                              aria-expanded={showArchivedInForm}
                              onClick={() => setShowArchivedInForm((prev) => !prev)}
                              className="w-full flex items-center justify-between gap-2 text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
                            >
                              <span className="inline-flex items-center gap-1">
                                {showArchivedInForm ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                Kelas Arsip ({archivedClasses.length})
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {showArchivedInForm ? 'Sembunyikan' : 'Tampilkan'}
                              </span>
                            </button>

                            {showArchivedInForm && (
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mt-1.5">
                                {archivedClasses.map((c) => {
                                  const checked = assignedClassIds.includes(c.id);
                                  return (
                                    <label
                                      key={c.id}
                                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                                        checked
                                          ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
                                          : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleAssignedClass(c.id)}
                                        className="rounded border-slate-300 text-[#1E3A5F] focus:ring-sky-600 shrink-0"
                                      />
                                      <span className="truncate">
                                        {c.name} ({c.academicYear})
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {assignedClassIds.length === 0 &&
                      classDelegations.length === 0 &&
                      classes.length > 0 && (
                        <p className="text-xs text-amber-700">
                          Akun Guru BK yang belum dipilih kelas binaannya tidak dapat melihat data
                          siswa hingga minimal 1 kelas tetap atau delegasi sementara ditetapkan.
                        </p>
                      )}

                    {/* Bagian Lipatan: Izin Tambahan (Opsional) */}
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 overflow-hidden">
                      <button
                        type="button"
                        aria-expanded={showPermissionsSection}
                        onClick={() => setShowPermissionsSection((prev) => !prev)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 transition-colors"
                      >
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-[#1E3A5F]" />
                          Izin Tambahan (Opsional)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-mono font-semibold rounded border ${
                              activePermissionCount > 0
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-white text-slate-500 border-slate-200'
                            }`}
                          >
                            {activePermissionCount}/{GRANULAR_PERMISSION_OPTIONS.length} aktif
                          </span>
                          {showPermissionsSection ? (
                            <ChevronDown className="w-4 h-4 text-slate-500" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-500" />
                          )}
                        </span>
                      </button>

                      {showPermissionsSection && (
                        <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-200 space-y-2 bg-white">
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            Wewenang di bawah tetap terkunci khusus pada kelas binaan dan delegasi
                            aktif milik akun ini (kecuali ekspor laporan).
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {GRANULAR_PERMISSION_OPTIONS.map((opt) => {
                              const checked = permissions[opt.key];
                              return (
                                <label
                                  key={opt.key}
                                  className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-sky-50/70 border-sky-300 text-slate-900'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleGranularPermission(opt.key)}
                                    className="mt-0.5 rounded border-slate-300 text-[#1E3A5F] focus:ring-sky-600 shrink-0"
                                  />
                                  <span className="min-w-0">
                                    <span className="block font-semibold text-slate-900">
                                      {opt.label}
                                    </span>
                                    <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                                      {opt.description}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Delegasi / Guru BK Pengganti Sementara */}
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 whitespace-nowrap">
                          <CalendarClock className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                          <span>
                            Delegasi Sementara ({classDelegations.length}/
                            {MAX_CLASS_DELEGATIONS_PER_USER})
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={
                            !showDelegationBuilder &&
                            classDelegations.length >= MAX_CLASS_DELEGATIONS_PER_USER
                          }
                          onClick={() => {
                            if (showDelegationBuilder) {
                              setShowDelegationBuilder(false);
                              resetDelegationBuilder();
                            } else {
                              resetDelegationBuilder();
                              setShowDelegationBuilder(true);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1E3A5F] bg-white hover:bg-sky-50 border border-slate-300 rounded-md disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                        >
                          {showDelegationBuilder ? (
                            <>
                              <X className="w-3.5 h-3.5" /> Tutup
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" /> Tambah Delegasi
                            </>
                          )}
                        </button>
                      </div>

                      {classDelegations.length === 0 && !showDelegationBuilder && (
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Gunakan saat Guru BK lain cuti/dinas luar agar akun ini dapat mengampu
                          kelas titipan sesuai rentang tanggal tertentu.
                        </p>
                      )}

                      {classDelegations.length > 0 && (
                        <div className="space-y-1.5">
                          {classDelegations.map((del) => {
                            const status = getClassDelegationStatus(del);
                            const statusBadge =
                              status === 'active'
                                ? {
                                    label: 'Aktif',
                                    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                                  }
                                : status === 'scheduled'
                                  ? {
                                      label: 'Terjadwal',
                                      cls: 'bg-amber-50 text-amber-800 border-amber-200',
                                    }
                                  : {
                                      label: 'Berakhir',
                                      cls: 'bg-slate-100 text-slate-600 border-slate-200',
                                    };
                            const classNames = del.classIds
                              .map((cid) => classByIdMap.get(cid)?.name || cid)
                              .join(', ');
                            return (
                              <div
                                key={del.id}
                                className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`inline-flex px-1.5 py-0.5 text-[10px] font-bold rounded border ${statusBadge.cls}`}
                                    >
                                      {statusBadge.label}
                                    </span>
                                    <span className="font-semibold text-slate-900 truncate">
                                      Kelas {classNames}
                                    </span>
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-600">
                                    {formatDelegationDateShort(del.startDate)} s.d.{' '}
                                    {formatDelegationDateShort(del.endDate)}
                                  </div>
                                  {(del.fromUserName || del.reason) && (
                                    <div className="text-[11px] text-slate-500">
                                      {del.fromUserName ? `Pengganti ${del.fromUserName}` : ''}
                                      {del.fromUserName && del.reason ? ' · ' : ''}
                                      {del.reason || ''}
                                    </div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  aria-label={`Hapus delegasi kelas ${classNames}`}
                                  onClick={() => handleRemoveDelegation(del.id)}
                                  className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {showDelegationBuilder && (
                        <div className="p-3 rounded-lg bg-white border border-sky-200 space-y-2.5 text-xs">
                          <div className="font-semibold text-[#1E3A5F]">
                            Atur Penugasan Delegasi Sementara
                          </div>

                          {delError && (
                            <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700 text-[11px]">
                              {delError}
                            </div>
                          )}

                          {otherGuruBkCandidates.length > 0 && (
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Menggantikan Guru BK (Opsional)
                              </label>
                              <select
                                value={delFromUserId}
                                onChange={(e) => handleSelectDelegationSource(e.target.value)}
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md bg-white text-xs"
                              >
                                <option value="">-- Pilih manual kelas di bawah --</option>
                                {otherGuruBkCandidates.map((cand) => {
                                  const permCount = resolvePermanentClassIds(cand).length;
                                  return (
                                    <option key={cand.id} value={cand.id}>
                                      {cand.name} ({permCount} kelas binaan)
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          )}

                          <div>
                            <label className="block font-medium text-slate-700 mb-1">
                              Kelas yang Didelegasikan ({delClassIds.length} dipilih) *
                            </label>
                            {activeGroups.length === 0 ? (
                              <div className="text-[11px] text-slate-500">
                                Belum ada kelas aktif tersedia.
                              </div>
                            ) : (
                              <div className="max-h-36 overflow-y-auto p-2 border border-slate-200 rounded-md bg-slate-50/50 space-y-1.5">
                                {activeGroups.map((group) => (
                                  <div key={`del-grp-${group.level}`} className="space-y-1">
                                    <div className="text-[10px] font-bold uppercase text-slate-500">
                                      Tingkat {group.level}
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                                      {group.classes.map((cls) => {
                                        const checked = delClassIds.includes(cls.id);
                                        return (
                                          <label
                                            key={`del-cls-${cls.id}`}
                                            className={`flex items-center gap-1.5 px-2 py-1 rounded border cursor-pointer ${
                                              checked
                                                ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                                                : 'bg-white border-slate-200 text-slate-700'
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              aria-label={`Delegasi kelas ${cls.name}`}
                                              checked={checked}
                                              onChange={() => toggleDelegationClass(cls.id)}
                                              className="rounded border-slate-300 text-[#1E3A5F]"
                                            />
                                            <span className="truncate">{cls.name}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Tanggal Mulai *
                              </label>
                              <input
                                type="date"
                                aria-label="Tanggal Mulai Delegasi"
                                value={delStartDate}
                                onChange={(e) => {
                                  setDelError('');
                                  setDelStartDate(e.target.value);
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono text-xs"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                Tanggal Berakhir *
                              </label>
                              <input
                                type="date"
                                aria-label="Tanggal Berakhir Delegasi"
                                value={delEndDate}
                                onChange={(e) => {
                                  setDelError('');
                                  setDelEndDate(e.target.value);
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md font-mono text-xs"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-medium text-slate-700 mb-1">
                              Keterangan / Alasan (Opsional)
                            </label>
                            <input
                              type="text"
                              aria-label="Keterangan / Alasan Delegasi"
                              maxLength={200}
                              placeholder="Contoh: Cuti tahunan / Dinas luar"
                              value={delReason}
                              onChange={(e) => setDelReason(e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-xs"
                            />
                          </div>

                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setShowDelegationBuilder(false);
                                resetDelegationBuilder();
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={handleAddDelegation}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md"
                            >
                              <Plus className="w-3.5 h-3.5" /> Terapkan ke Daftar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {role === 'Wali Kelas' && (
                  <div>
                    <label
                      htmlFor="user-modal-homeroom-class"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Kelas Binaan
                    </label>
                    <select
                      id="user-modal-homeroom-class"
                      value={assignedClassId}
                      onChange={(e) => setAssignedClassId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">-- Pilih Kelas --</option>
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name}
                          {c.archived ? ' (Arsip)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeFormModal}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-60 rounded-lg transition-colors"
                >
                  {editingId ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      {saving ? 'Menambahkan...' : 'Tambah Akun Pengguna'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Hapus Akun Pengguna?"
        itemName={
          deleteTarget
            ? `${deleteTarget.name} (@${deleteTarget.username || deleteTarget.email})`
            : undefined
        }
        description="Akun pengguna ini akan dihapus dan tidak dapat lagi digunakan untuk login ke SIBK. Lanjutkan?"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteUserAccount(deleteTarget.id);
          if (editingId === deleteTarget.id) {
            setFormModalOpen(false);
            resetForm();
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
