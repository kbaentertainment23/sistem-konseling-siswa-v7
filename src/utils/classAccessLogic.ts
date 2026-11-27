import type {
  AttendanceRecord,
  BKSchedule,
  ClassDelegation,
  CounselingLog,
  MonitoringNote,
  ParentCall,
  SchoolClass,
  Student,
  StudentCase,
  UserAccount,
  UserGranularPermissions,
} from '../types/sibk';

export const MAX_CLASS_DELEGATIONS_PER_USER = 10;

export type GranularPermissionKey = keyof UserGranularPermissions;

export interface ResolvedUserGranularPermissions {
  canManageOwnStudents: boolean;
  canImportOwnStudents: boolean;
  canDeleteOwnCases: boolean;
  canExportAllReports: boolean;
}

export type DelegationStatus = 'active' | 'scheduled' | 'expired';

export function getLocalTodayDateISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidDateISO(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function formatDelegationDateShort(dateISO: string): string {
  if (!isValidDateISO(dateISO)) return dateISO || '-';
  const [y, m, d] = dateISO.split('-').map(Number);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return `${d} ${months[m - 1] || ''} ${y}`.trim();
}

/**
 * Hanya Administrator yang memiliki akses penuh ke seluruh kelas dan seluruh siswa.
 */
export function hasFullClassAccess(user: Pick<UserAccount, 'role'> | null | undefined): boolean {
  return user?.role === 'Administrator';
}

/**
 * Mengembalikan hak akses granular efektif per akun dengan default aman (kompatibel akun lama):
 * - Administrator: seluruh izin bernilai true.
 * - Guru BK: seluruh izin opsional default false jika belum diatur.
 * - Wali Kelas: seluruh izin bernilai false.
 */
export function resolveUserGranularPermissions(
  user: Pick<UserAccount, 'role' | 'permissions'> | null | undefined
): ResolvedUserGranularPermissions {
  if (!user) {
    return {
      canManageOwnStudents: false,
      canImportOwnStudents: false,
      canDeleteOwnCases: false,
      canExportAllReports: false,
    };
  }
  if (user.role === 'Administrator') {
    return {
      canManageOwnStudents: true,
      canImportOwnStudents: true,
      canDeleteOwnCases: true,
      canExportAllReports: true,
    };
  }
  if (user.role !== 'Guru BK') {
    return {
      canManageOwnStudents: false,
      canImportOwnStudents: false,
      canDeleteOwnCases: false,
      canExportAllReports: false,
    };
  }
  const perms = user.permissions;
  return {
    canManageOwnStudents: Boolean(perms?.canManageOwnStudents),
    canImportOwnStudents: Boolean(perms?.canImportOwnStudents),
    canDeleteOwnCases: Boolean(perms?.canDeleteOwnCases),
    canExportAllReports: Boolean(perms?.canExportAllReports),
  };
}

export function hasGranularPermission(
  user: Pick<UserAccount, 'role' | 'permissions'> | null | undefined,
  key: GranularPermissionKey
): boolean {
  return resolveUserGranularPermissions(user)[key];
}

export interface GranularPermissionOption {
  key: GranularPermissionKey;
  shortLabel: string;
  label: string;
  description: string;
}

export const GRANULAR_PERMISSION_OPTIONS: GranularPermissionOption[] = [
  {
    key: 'canManageOwnStudents',
    shortLabel: 'Kelola Siswa',
    label: 'Kelola Data Siswa (Kelas Binaan)',
    description:
      'Boleh menambah, mengedit, memindahkan, dan menghapus data siswa khusus di kelas binaannya.',
  },
  {
    key: 'canImportOwnStudents',
    shortLabel: 'Import Siswa',
    label: 'Import Excel Siswa (Kelas Binaan)',
    description:
      'Boleh mengunduh template dan mengimpor data siswa via Excel khusus ke kelas binaannya.',
  },
  {
    key: 'canDeleteOwnCases',
    shortLabel: 'Hapus Kasus',
    label: 'Hapus Kasus & Pemantauan (Kelas Binaan)',
    description:
      'Boleh menghapus catatan kasus dan catatan pemantauan siswa khusus di kelas binaannya.',
  },
  {
    key: 'canExportAllReports',
    shortLabel: 'Ekspor Semua',
    label: 'Ekspor Laporan Semua Kelas',
    description:
      'Boleh melihat dan mengekspor rekap laporan seluruh kelas di menu Laporan (menu lain tetap terkunci ke kelas binaan).',
  },
];

export function getActiveGranularPermissionOptions(
  user: Pick<UserAccount, 'role' | 'permissions'> | null | undefined
): GranularPermissionOption[] {
  if (!user || user.role !== 'Guru BK') return [];
  const resolved = resolveUserGranularPermissions(user);
  return GRANULAR_PERMISSION_OPTIONS.filter((opt) => resolved[opt.key]);
}

export function normalizeUserGranularPermissions(
  role: UserAccount['role'],
  permissions?: UserGranularPermissions
): UserGranularPermissions | undefined {
  if (role !== 'Guru BK') return undefined;
  return {
    canManageOwnStudents: Boolean(permissions?.canManageOwnStudents),
    canImportOwnStudents: Boolean(permissions?.canImportOwnStudents),
    canDeleteOwnCases: Boolean(permissions?.canDeleteOwnCases),
    canExportAllReports: Boolean(permissions?.canExportAllReports),
  };
}

export function getClassDelegationStatus(
  delegation: Pick<ClassDelegation, 'classIds' | 'startDate' | 'endDate'>,
  referenceDateISO: string = getLocalTodayDateISO()
): DelegationStatus {
  if (!isValidDateISO(delegation.startDate) || !isValidDateISO(delegation.endDate)) {
    return 'expired';
  }
  if (delegation.startDate > delegation.endDate) {
    return 'expired';
  }
  if (referenceDateISO < delegation.startDate) {
    return 'scheduled';
  }
  if (referenceDateISO > delegation.endDate) {
    return 'expired';
  }
  return 'active';
}

export function isClassDelegationActiveOnDate(
  delegation: Pick<ClassDelegation, 'classIds' | 'startDate' | 'endDate'>,
  referenceDateISO: string = getLocalTodayDateISO()
): boolean {
  if (!Array.isArray(delegation.classIds)) return false;
  const hasValidClass = delegation.classIds.some((id) => typeof id === 'string' && id.trim().length > 0);
  if (!hasValidClass) return false;
  return getClassDelegationStatus(delegation, referenceDateISO) === 'active';
}

export function validateAndNormalizeClassDelegation(input: {
  id?: string;
  classIds: string[];
  startDate: string;
  endDate: string;
  fromUserId?: string;
  fromUserName?: string;
  reason?: string;
  createdAt?: string;
}): { ok: true; delegation: ClassDelegation } | { ok: false; error: string } {
  const dedupedClassIds = Array.from(
    new Set(
      (input.classIds || [])
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );
  if (dedupedClassIds.length === 0) {
    return { ok: false, error: 'Pilih minimal 1 kelas untuk didelegasikan.' };
  }
  const startDate = (input.startDate || '').trim();
  const endDate = (input.endDate || '').trim();
  if (!isValidDateISO(startDate) || !isValidDateISO(endDate)) {
    return { ok: false, error: 'Tanggal mulai dan tanggal berakhir delegasi wajib valid.' };
  }
  if (startDate > endDate) {
    return { ok: false, error: 'Tanggal berakhir delegasi tidak boleh lebih awal dari tanggal mulai.' };
  }

  const delegation: ClassDelegation = {
    id: (input.id || '').trim() || `del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    classIds: dedupedClassIds,
    startDate,
    endDate,
    ...(input.fromUserId?.trim() ? { fromUserId: input.fromUserId.trim() } : {}),
    ...(input.fromUserName?.trim() ? { fromUserName: input.fromUserName.trim() } : {}),
    ...(input.reason?.trim() ? { reason: input.reason.trim().slice(0, 200) } : {}),
    createdAt: input.createdAt || new Date().toISOString(),
  };

  return { ok: true, delegation };
}

export function normalizeUserClassDelegations(
  role: UserAccount['role'],
  delegations?: ClassDelegation[]
): ClassDelegation[] {
  if (role !== 'Guru BK' || !Array.isArray(delegations)) {
    return [];
  }
  const normalized: ClassDelegation[] = [];
  for (const raw of delegations) {
    if (!raw || typeof raw !== 'object') continue;
    const res = validateAndNormalizeClassDelegation({
      id: raw.id,
      classIds: Array.isArray(raw.classIds) ? raw.classIds : [],
      startDate: raw.startDate,
      endDate: raw.endDate,
      fromUserId: raw.fromUserId,
      fromUserName: raw.fromUserName,
      reason: raw.reason,
      createdAt: raw.createdAt,
    });
    if (res.ok) {
      normalized.push(res.delegation);
      if (normalized.length >= MAX_CLASS_DELEGATIONS_PER_USER) break;
    }
  }
  return normalized;
}

/**
 * Mengembalikan daftar ID kelas binaan TETAP (tanpa delegasi sementara).
 * Digunakan untuk form pengaturan akun, peta kelas binaan permanen, dan kenaikan kelas.
 */
export function resolvePermanentClassIds(
  user: Pick<UserAccount, 'role' | 'assignedClassId' | 'assignedClassIds'> | null | undefined
): string[] {
  if (!user || hasFullClassAccess(user)) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  if (Array.isArray(user.assignedClassIds)) {
    for (const raw of user.assignedClassIds) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }

  if (typeof user.assignedClassId === 'string') {
    const legacy = user.assignedClassId.trim();
    if (legacy && !seen.has(legacy)) {
      seen.add(legacy);
      result.push(legacy);
    }
  }

  return result;
}

/**
 * Mengembalikan daftar delegasi sementara yang aktif pada `referenceDateISO`.
 */
export function resolveActiveClassDelegations(
  user: Pick<UserAccount, 'role' | 'classDelegations'> | null | undefined,
  referenceDateISO: string = getLocalTodayDateISO()
): ClassDelegation[] {
  if (!user || user.role !== 'Guru BK' || !Array.isArray(user.classDelegations)) {
    return [];
  }
  return user.classDelegations.filter((d) => isClassDelegationActiveOnDate(d, referenceDateISO));
}

/**
 * Mengembalikan daftar ID kelas dari delegasi sementara yang aktif pada `referenceDateISO`.
 */
export function resolveDelegatedClassIds(
  user: Pick<UserAccount, 'role' | 'classDelegations'> | null | undefined,
  referenceDateISO: string = getLocalTodayDateISO()
): string[] {
  const active = resolveActiveClassDelegations(user, referenceDateISO);
  if (active.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const d of active) {
    for (const raw of d.classIds) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        result.push(clean);
      }
    }
  }
  return result;
}

export type ClassAccessUserRef = Pick<UserAccount, 'role' | 'assignedClassId' | 'assignedClassIds'> &
  Partial<Pick<UserAccount, 'classDelegations'>>;

/**
 * Mengembalikan daftar ID kelas binaan efektif (kelas tetap + delegasi sementara yang aktif hari ini).
 * Menggabungkan `assignedClassIds`, `assignedClassId`, serta `classDelegations` aktif.
 * Administrator selalu mengembalikan array kosong karena memiliki akses penuh tanpa batas kelas.
 */
export function resolveAssignedClassIds(
  user: ClassAccessUserRef | null | undefined,
  referenceDateISO: string = getLocalTodayDateISO()
): string[] {
  if (!user || hasFullClassAccess(user)) {
    return [];
  }

  const seen = new Set<string>();
  const result: string[] = [];

  for (const id of resolvePermanentClassIds(user)) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  for (const id of resolveDelegatedClassIds(user, referenceDateISO)) {
    if (!seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }

  return result;
}

/**
 * Menormalkan field kelas binaan saat menyimpan akun user di Menu Pengguna.
 */
export function normalizeUserClassAssignments(params: {
  role: UserAccount['role'];
  assignedClassId?: string;
  assignedClassIds?: string[];
}): {
  assignedClassId: string;
  assignedClassIds: string[];
} {
  if (params.role === 'Administrator') {
    return { assignedClassId: '', assignedClassIds: [] };
  }

  if (params.role === 'Wali Kelas') {
    const cleanSingle = (params.assignedClassId || params.assignedClassIds?.[0] || '').trim();
    return {
      assignedClassId: cleanSingle,
      assignedClassIds: cleanSingle ? [cleanSingle] : [],
    };
  }

  // Guru BK: multi-pilih kelas binaan tetap
  const deduped = resolvePermanentClassIds({
    role: 'Guru BK',
    assignedClassId: '',
    assignedClassIds: params.assignedClassIds || [],
  });
  return {
    assignedClassId: deduped[0] || '',
    assignedClassIds: deduped,
  };
}

/**
 * Mengecek apakah user memiliki kelas binaan yang valid (selain Administrator).
 */
export function hasNoAssignedClasses(
  user: ClassAccessUserRef | null | undefined,
  referenceDateISO: string = getLocalTodayDateISO()
): boolean {
  if (!user || hasFullClassAccess(user)) return false;
  return resolveAssignedClassIds(user, referenceDateISO).length === 0;
}

/**
 * Mengecek apakah user boleh mengakses kelas tertentu.
 */
export function canAccessClassId(
  user: ClassAccessUserRef | null | undefined,
  classId: string | null | undefined,
  referenceDateISO: string = getLocalTodayDateISO()
): boolean {
  if (!user) return false;
  if (hasFullClassAccess(user)) return true;
  if (!classId || typeof classId !== 'string') return false;
  const clean = classId.trim();
  if (!clean) return false;
  return resolveAssignedClassIds(user, referenceDateISO).includes(clean);
}

/**
 * Mengecek apakah user boleh mengakses siswa tertentu berdasarkan classId-nya.
 */
export function canAccessStudentRecord(
  user: ClassAccessUserRef | null | undefined,
  student: Pick<Student, 'classId'> | null | undefined,
  referenceDateISO: string = getLocalTodayDateISO()
): boolean {
  if (!user) return false;
  if (hasFullClassAccess(user)) return true;
  if (!student?.classId) return false;
  return canAccessClassId(user, student.classId, referenceDateISO);
}

/**
 * Memvalidasi izin tulis berdasarkan classId target dan mengembalikan pesan error yang jelas jika ditolak.
 */
export function validateClassWriteAccess(
  user: ClassAccessUserRef | null | undefined,
  targetClassId: string | null | undefined,
  actionLabel = 'mengubah data pada kelas ini',
  referenceDateISO: string = getLocalTodayDateISO()
): { allowed: true } | { allowed: false; reason: string } {
  if (!user) {
    return { allowed: false, reason: 'Sesi pengguna tidak ditemukan. Silakan login kembali.' };
  }
  if (hasFullClassAccess(user)) {
    return { allowed: true };
  }
  const assigned = resolveAssignedClassIds(user, referenceDateISO);
  if (assigned.length === 0) {
    return {
      allowed: false,
      reason: `Akun ${user.role} Anda belum memiliki Kelas Binaan. Hubungi Administrator untuk menetapkan kelas binaan sebelum ${actionLabel}.`,
    };
  }
  if (!targetClassId || !assigned.includes(targetClassId.trim())) {
    return {
      allowed: false,
      reason: `Akses ditolak: Anda hanya diperbolehkan ${actionLabel} untuk siswa di kelas binaan Anda.`,
    };
  }
  return { allowed: true };
}

export type UserAccessRef = ClassAccessUserRef &
  Partial<Pick<UserAccount, 'id' | 'uid' | 'permissions'>>;

/**
 * Mengumpulkan semua variasi ID akun yang valid untuk mencocokkan kepemilikan agenda pribadi
 * (termasuk alias akun bawaan usr_admin/sys_admin dan usr_guru/sys_guru).
 */
export function resolveUserIdentityAliases(
  user: Partial<Pick<UserAccount, 'id' | 'uid'>> | null | undefined
): string[] {
  if (!user) return [];
  const aliases = new Set<string>();
  const add = (val?: string) => {
    if (!val || typeof val !== 'string') return;
    const clean = val.trim();
    if (!clean) return;
    aliases.add(clean);
    if (clean === 'usr_admin') aliases.add('sys_admin');
    if (clean === 'sys_admin') aliases.add('usr_admin');
    if (clean === 'usr_guru') aliases.add('sys_guru');
    if (clean === 'sys_guru') aliases.add('usr_guru');
  };
  add(user.id);
  add(user.uid);
  return Array.from(aliases);
}

/**
 * Mengecek apakah user merupakan pembuat agenda Jadwal BK tertentu.
 */
export function matchesScheduleCreator(
  user: Partial<Pick<UserAccount, 'id' | 'uid'>> | null | undefined,
  createdByUserId?: string
): boolean {
  if (!user || !createdByUserId || typeof createdByUserId !== 'string') return false;
  const cleanCreator = createdByUserId.trim();
  if (!cleanCreator) return false;
  return resolveUserIdentityAliases(user).includes(cleanCreator);
}

/**
 * Mengecek apakah user berhak melihat agenda Jadwal BK:
 * - Administrator: melihat seluruh jadwal (termasuk agenda pribadi & tim).
 * - Jadwal terkait siswa (`studentId` terisi): hanya jika siswa ada di kelas binaan.
 * - Agenda umum (`!studentId`):
 *   * `visibility === 'pribadi'`: hanya terlihat oleh pembuatnya (dan Administrator).
 *   * `visibility === 'tim_bk'` atau unset (legacy): terlihat oleh seluruh Guru BK & Administrator.
 */
export function canAccessScheduleRecord(
  user: UserAccessRef | null | undefined,
  schedule: Pick<BKSchedule, 'studentId' | 'visibility' | 'createdByUserId'>,
  allowedStudentIdSet?: Set<string>
): boolean {
  if (!user) return false;
  if (hasFullClassAccess(user)) return true;

  if (schedule.studentId) {
    if (allowedStudentIdSet) {
      return allowedStudentIdSet.has(schedule.studentId);
    }
    return false;
  }

  if (schedule.visibility === 'pribadi') {
    return matchesScheduleCreator(user, schedule.createdByUserId);
  }

  // Agenda umum tim_bk / legacy terlihat oleh Guru BK (atau pembuatnya jika role lain)
  return user.role === 'Guru BK' || matchesScheduleCreator(user, schedule.createdByUserId);
}

/**
 * Memvalidasi izin ubah/hapus agenda Jadwal BK umum yang bersifat pribadi.
 */
export function canModifyScheduleRecord(
  user: UserAccessRef | null | undefined,
  schedule: Pick<BKSchedule, 'studentId' | 'visibility' | 'createdByUserId'> | null | undefined
): { allowed: true } | { allowed: false; reason: string } {
  if (!user) {
    return { allowed: false, reason: 'Sesi pengguna tidak ditemukan. Silakan login kembali.' };
  }
  if (!schedule || hasFullClassAccess(user)) {
    return { allowed: true };
  }
  if (!schedule.studentId && schedule.visibility === 'pribadi') {
    if (schedule.createdByUserId && !matchesScheduleCreator(user, schedule.createdByUserId)) {
      return {
        allowed: false,
        reason: 'Akses ditolak: Agenda pribadi ini hanya dapat diubah atau dihapus oleh pembuatnya.',
      };
    }
  }
  return { allowed: true };
}

export interface ScopedCollectionInput {
  user: UserAccessRef | null | undefined;
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  cases: StudentCase[];
  counselingLogs: CounselingLog[];
  parentCalls: ParentCall[];
  monitoringNotes: MonitoringNote[];
  schedules: BKSchedule[];
  referenceDateISO?: string;
}

export interface ScopedCollectionResult {
  hasFullAccess: boolean;
  assignedClassIds: string[];
  allowedClassIdSet: Set<string>;
  allowedStudentIdSet: Set<string>;
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  cases: StudentCase[];
  counselingLogs: CounselingLog[];
  parentCalls: ParentCall[];
  monitoringNotes: MonitoringNote[];
  schedules: BKSchedule[];
}

/**
 * Menyaring seluruh koleksi data SIBK agar akun Guru BK / Wali Kelas
 * hanya melihat dan memproses data dari kelas binaannya (tetap + delegasi aktif).
 */
export function filterScopedCollectionData(input: ScopedCollectionInput): ScopedCollectionResult {
  const fullAccess = hasFullClassAccess(input.user);

  if (fullAccess) {
    return {
      hasFullAccess: true,
      assignedClassIds: [],
      allowedClassIdSet: new Set(input.classes.map((c) => c.id)),
      allowedStudentIdSet: new Set(input.students.map((s) => s.id)),
      classes: input.classes,
      students: input.students,
      attendance: input.attendance,
      cases: input.cases,
      counselingLogs: input.counselingLogs,
      parentCalls: input.parentCalls,
      monitoringNotes: input.monitoringNotes,
      schedules: input.schedules,
    };
  }

  const assignedClassIds = resolveAssignedClassIds(input.user, input.referenceDateISO);
  const allowedClassIdSet = new Set(assignedClassIds);

  const studentClassById = new Map<string, string>();
  for (const stu of input.students) {
    studentClassById.set(stu.id, stu.classId);
  }

  const scopedClasses = input.classes.filter((c) => allowedClassIdSet.has(c.id));
  const scopedStudents = input.students.filter((s) => allowedClassIdSet.has(s.classId));
  const allowedStudentIdSet = new Set(scopedStudents.map((s) => s.id));

  const matchesStudentOrClass = (studentId?: string, classId?: string): boolean => {
    if (studentId && allowedStudentIdSet.has(studentId)) return true;
    // Jika siswa sudah terdaftar di kelas lain (bukan kelas binaan), jangan bocorkan datanya
    if (studentId && studentClassById.has(studentId)) return false;
    // Fallback bila data historis tidak memiliki entri siswa di list aktif
    return Boolean(classId && allowedClassIdSet.has(classId));
  };

  const scopedAttendance = input.attendance.filter((a) =>
    matchesStudentOrClass(a.studentId, a.classId)
  );
  const scopedCases = input.cases.filter((c) => matchesStudentOrClass(c.studentId, c.classId));
  const scopedCounselingLogs = input.counselingLogs.filter((l) =>
    allowedStudentIdSet.has(l.studentId)
  );
  const scopedParentCalls = input.parentCalls.filter((p) =>
    allowedStudentIdSet.has(p.studentId)
  );
  const scopedMonitoringNotes = input.monitoringNotes.filter((m) =>
    allowedStudentIdSet.has(m.studentId)
  );
  // Jadwal yang terkait siswa disaring ke kelas binaan; agenda umum disaring berdasarkan visibilitas pribadi vs tim_bk
  const scopedSchedules = input.schedules.filter((sch) =>
    canAccessScheduleRecord(input.user, sch, allowedStudentIdSet)
  );

  return {
    hasFullAccess: false,
    assignedClassIds,
    allowedClassIdSet,
    allowedStudentIdSet,
    classes: scopedClasses,
    students: scopedStudents,
    attendance: scopedAttendance,
    cases: scopedCases,
    counselingLogs: scopedCounselingLogs,
    parentCalls: scopedParentCalls,
    monitoringNotes: scopedMonitoringNotes,
    schedules: scopedSchedules,
  };
}

function sortSchoolClassesByLevel(list: SchoolClass[]): SchoolClass[] {
  const levelOrder: Record<string, number> = {
    VII: 1,
    '7': 1,
    VIII: 2,
    '8': 2,
    IX: 3,
    '9': 3,
    X: 4,
    '10': 4,
    XI: 5,
    '11': 5,
    XII: 6,
    '12': 6,
  };
  return [...list].sort((a, b) => {
    const la = levelOrder[a.level.trim().toUpperCase()] ?? 99;
    const lb = levelOrder[b.level.trim().toUpperCase()] ?? 99;
    if (la !== lb) return la - lb;
    return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
  });
}

/**
 * Mengambil kelas binaan (tetap + delegasi aktif) yang sudah diurutkan dan dipetakan ke objek SchoolClass.
 */
export function resolveAssignedClassesMeta(
  user: ClassAccessUserRef | null | undefined,
  allClasses: SchoolClass[],
  referenceDateISO: string = getLocalTodayDateISO()
): SchoolClass[] {
  const ids = new Set(resolveAssignedClassIds(user, referenceDateISO));
  if (ids.size === 0) return [];
  return sortSchoolClassesByLevel(allClasses.filter((c) => ids.has(c.id)));
}

export interface ActiveDelegationSummaryEntry {
  delegation: ClassDelegation;
  classes: SchoolClass[];
  classNamesLabel: string;
  endDateLabel: string;
}

export interface EffectiveClassAccessSummary {
  hasFullAccess: boolean;
  permanentClassIds: string[];
  delegatedClassIds: string[];
  effectiveClassIds: string[];
  permanentClasses: SchoolClass[];
  delegatedClasses: SchoolClass[];
  activeDelegations: ActiveDelegationSummaryEntry[];
  hasActiveDelegation: boolean;
  summaryText: string;
}

/**
 * Menghasilkan ringkasan terstruktur kelas binaan tetap & delegasi sementara yang sedang aktif
 * untuk banner dashboard, sidebar, dan pratinjau Admin.
 */
export function resolveEffectiveClassAccessSummary(
  user: ClassAccessUserRef | null | undefined,
  allClasses: SchoolClass[],
  referenceDateISO: string = getLocalTodayDateISO()
): EffectiveClassAccessSummary {
  if (!user) {
    return {
      hasFullAccess: false,
      permanentClassIds: [],
      delegatedClassIds: [],
      effectiveClassIds: [],
      permanentClasses: [],
      delegatedClasses: [],
      activeDelegations: [],
      hasActiveDelegation: false,
      summaryText: '-',
    };
  }
  if (hasFullClassAccess(user)) {
    return {
      hasFullAccess: true,
      permanentClassIds: [],
      delegatedClassIds: [],
      effectiveClassIds: [],
      permanentClasses: [],
      delegatedClasses: [],
      activeDelegations: [],
      hasActiveDelegation: false,
      summaryText: 'Akses Penuh Semua Kelas',
    };
  }

  const classById = new Map(allClasses.map((c) => [c.id, c]));
  const permanentClassIds = resolvePermanentClassIds(user);
  const permanentSet = new Set(permanentClassIds);
  const permanentClasses = sortSchoolClassesByLevel(
    permanentClassIds.map((id) => classById.get(id)).filter((c): c is SchoolClass => Boolean(c))
  );

  const rawActiveDelegations = resolveActiveClassDelegations(user, referenceDateISO);
  const delegatedIdSet = new Set<string>();
  const activeDelegations: ActiveDelegationSummaryEntry[] = rawActiveDelegations.map((d) => {
    const uniqueClassIds = Array.from(
      new Set(d.classIds.map((id) => id.trim()).filter(Boolean))
    );
    for (const cid of uniqueClassIds) {
      if (!permanentSet.has(cid)) {
        delegatedIdSet.add(cid);
      }
    }
    const matchedClasses = sortSchoolClassesByLevel(
      uniqueClassIds.map((id) => classById.get(id)).filter((c): c is SchoolClass => Boolean(c))
    );
    const classNamesLabel =
      matchedClasses.length > 0
        ? matchedClasses.map((c) => c.name).join(', ')
        : `${uniqueClassIds.length} kelas`;
    return {
      delegation: d,
      classes: matchedClasses,
      classNamesLabel,
      endDateLabel: formatDelegationDateShort(d.endDate),
    };
  });

  const delegatedClassIds = Array.from(delegatedIdSet);
  const delegatedClasses = sortSchoolClassesByLevel(
    delegatedClassIds.map((id) => classById.get(id)).filter((c): c is SchoolClass => Boolean(c))
  );
  const effectiveClassIds = resolveAssignedClassIds(user, referenceDateISO);

  const permLabel =
    permanentClasses.length > 0
      ? permanentClasses.map((c) => c.name).join(', ')
      : permanentClassIds.length > 0
        ? `${permanentClassIds.length} kelas binaan`
        : '';

  let summaryText = 'Belum ada kelas binaan';
  if (activeDelegations.length > 0) {
    const delSegments = activeDelegations
      .map((entry) => `${entry.classNamesLabel} s.d. ${entry.endDateLabel}`)
      .join('; ');
    summaryText = permLabel
      ? `Kelas Binaan: ${permLabel} + Delegasi Sementara: ${delSegments}`
      : `Delegasi Sementara: ${delSegments}`;
  } else if (permLabel) {
    summaryText = permLabel;
  }

  return {
    hasFullAccess: false,
    permanentClassIds,
    delegatedClassIds,
    effectiveClassIds,
    permanentClasses,
    delegatedClasses,
    activeDelegations,
    hasActiveDelegation: activeDelegations.length > 0,
    summaryText,
  };
}

/**
 * Ringkasan teks kelas binaan untuk ditampilkan di sidebar atau tabel akun.
 */
export function formatAssignedClassSummary(
  user: ClassAccessUserRef | null | undefined,
  allClasses: SchoolClass[],
  referenceDateISO: string = getLocalTodayDateISO()
): string {
  return resolveEffectiveClassAccessSummary(user, allClasses, referenceDateISO).summaryText;
}

/**
 * Menyinkronkan sesi user aktif dengan daftar akun terbaru dari Firestore `users`
 * agar perubahan `assignedClassIds`, `permissions`, maupun `classDelegations` oleh Admin
 * berlaku secara real-time tanpa login ulang.
 */
export function resolveLiveUserAccount(
  sessionUser: UserAccount | null,
  remoteUsers: UserAccount[]
): UserAccount | null {
  if (!sessionUser) return null;
  if (remoteUsers.length === 0) return sessionUser;

  const sessionUsername = (sessionUser.username || '').trim().toLowerCase();
  const sessionEmail = (sessionUser.email || '').trim().toLowerCase();

  const matched =
    remoteUsers.find((u) => u.id === sessionUser.id) ||
    remoteUsers.find((u) => Boolean(sessionUser.uid) && u.uid === sessionUser.uid) ||
    (sessionUsername
      ? remoteUsers.find((u) => (u.username || '').trim().toLowerCase() === sessionUsername)
      : undefined) ||
    (sessionUser.id === 'usr_admin'
      ? remoteUsers.find((u) => u.id === 'sys_admin')
      : sessionUser.id === 'usr_guru'
        ? remoteUsers.find((u) => u.id === 'sys_guru')
        : undefined) ||
    (sessionEmail && !sessionEmail.endsWith('@sibk.local') && !sessionEmail.endsWith('@sekolah.sch.id')
      ? remoteUsers.find((u) => (u.email || '').trim().toLowerCase() === sessionEmail)
      : undefined);

  if (!matched) return sessionUser;

  return {
    ...sessionUser,
    ...matched,
    assignedClassId: matched.assignedClassId ?? '',
    assignedClassIds: Array.isArray(matched.assignedClassIds)
      ? matched.assignedClassIds
      : matched.assignedClassId
        ? [matched.assignedClassId]
        : [],
    permissions: matched.permissions,
    classDelegations: Array.isArray(matched.classDelegations) ? matched.classDelegations : [],
  };
}
