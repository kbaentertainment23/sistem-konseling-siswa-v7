import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { SchoolClass, Student, UserAccount } from '../types/sibk';
import {
  applyClassAssignmentToUser,
  buildClassCounselorMap,
} from '../utils/classMappingLogic';

interface ClassCounselorMapTabProps {
  classes: SchoolClass[];
  users: UserAccount[];
  students: Student[];
  onSaveUserAccount: (data: Omit<UserAccount, 'id'> & { id?: string }) => Promise<void>;
  onSwitchToAccountsTab: () => void;
}

export const ClassCounselorMapTab: React.FC<ClassCounselorMapTabProps> = ({
  classes,
  users,
  students,
  onSaveUserAccount,
  onSwitchToAccountsTab,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'uncovered' | 'covered'>('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const mapData = useMemo(
    () => buildClassCounselorMap({ classes, users, students }),
    [classes, users, students]
  );

  const availableLevels = useMemo(
    () => Array.from(new Set(mapData.rows.map((r) => r.normalizedLevel))),
    [mapData.rows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mapData.rows.filter((row) => {
      if (statusFilter === 'uncovered' && row.hasCounselor) return false;
      if (statusFilter === 'covered' && !row.hasCounselor) return false;
      if (levelFilter !== 'all' && row.normalizedLevel !== levelFilter) return false;
      if (q) {
        const matchClass = row.cls.name.toLowerCase().includes(q);
        const matchWali = (row.cls.homeroomTeacher || '').toLowerCase().includes(q);
        const matchGuru = row.assignedCounselors.some((c) => c.name.toLowerCase().includes(q));
        if (!matchClass && !matchWali && !matchGuru) return false;
      }
      return true;
    });
  }, [mapData.rows, search, statusFilter, levelFilter]);

  const handleAssignChange = async (user: UserAccount, cls: SchoolClass, assign: boolean) => {
    const opKey = `${cls.id}:${user.id}`;
    setBusyKey(opKey);
    setFeedback(null);
    try {
      const updated = applyClassAssignmentToUser({ user, classId: cls.id, assign });
      await onSaveUserAccount(updated);
      setFeedback({
        type: 'success',
        text: assign
          ? `${user.name} ditugaskan sebagai Guru BK Kelas ${cls.name}.`
          : `Penugasan ${user.name} pada Kelas ${cls.name} dilepas.`,
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'Gagal memperbarui peta kelas binaan. Silakan coba lagi.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Status Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Total Kelas Aktif</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {mapData.summary.totalActiveClasses}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {mapData.summary.totalActiveStudents} siswa aktif tercatat
          </div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-emerald-700">Sudah Punya Guru BK</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-800 font-mono tabular-nums mt-1">
            {mapData.summary.coveredClassesCount}
          </div>
          <div className="text-xs text-emerald-700 mt-0.5">
            {mapData.counselors.length} akun Guru BK aktif
          </div>
        </div>

        <div
          className={`rounded-xl p-4 border ${
            mapData.summary.uncoveredClassesCount > 0
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                mapData.summary.uncoveredClassesCount > 0 ? 'text-amber-900' : 'text-slate-500'
              }`}
            >
              Belum Ada Guru BK
            </span>
            <AlertTriangle
              className={`w-4 h-4 ${
                mapData.summary.uncoveredClassesCount > 0 ? 'text-amber-600' : 'text-slate-400'
              }`}
            />
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              mapData.summary.uncoveredClassesCount > 0 ? 'text-amber-900' : 'text-slate-900'
            }`}
          >
            {mapData.summary.uncoveredClassesCount}
          </div>
          <div
            className={`text-xs mt-0.5 ${
              mapData.summary.uncoveredClassesCount > 0 ? 'text-amber-800' : 'text-slate-500'
            }`}
          >
            {mapData.summary.uncoveredClassesCount > 0
              ? `${mapData.summary.uncoveredStudentsCount} siswa belum memiliki pengampu`
              : 'Seluruh kelas aktif sudah terampu'}
          </div>
        </div>
      </div>

      {/* Counselor Workload Overview */}
      {mapData.counselorWorkloads.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2.5">
            Distribusi Beban Binaan per Guru BK
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {mapData.counselorWorkloads.map((w) => (
              <div
                key={w.user.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{w.user.name}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {w.assignedActiveClasses.length > 0
                      ? w.assignedActiveClasses.map((c) => c.name).join(', ')
                      : 'Belum ada kelas aktif'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold text-[#1E3A5F] font-mono tabular-nums">
                    {w.assignedActiveClassCount} kelas
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {w.assignedActiveStudentCount} siswa
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mapData.counselors.length === 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-amber-900">
          <div>
            <strong>Belum ada akun Guru BK aktif.</strong> Tambahkan atau aktifkan akun dengan peran
            Guru BK terlebih dahulu untuk memetakan kelas binaan.
          </div>
          <button
            type="button"
            onClick={onSwitchToAccountsTab}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Kelola Akun Login
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-2 text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' && (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kelas, wali kelas, atau nama Guru BK..."
            aria-label="Cari kelas pada peta pembagian"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
          />
        </div>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          aria-label="Filter tingkat kelas"
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">Semua Tingkat</option>
          {availableLevels.map((lv) => (
            <option key={lv} value={lv}>
              Tingkat {lv}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'uncovered' | 'covered')}
          aria-label="Filter status pengampu"
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="all">Semua Status ({mapData.rows.length})</option>
          <option value="uncovered">
            Belum Ada Guru BK ({mapData.summary.uncoveredClassesCount})
          </option>
          <option value="covered">
            Sudah Ada Guru BK ({mapData.summary.coveredClassesCount})
          </option>
        </select>
      </div>

      {/* Mapping Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Kelas &amp; Tingkat</th>
                <th className="px-4 py-3 font-semibold">Siswa Aktif</th>
                <th className="px-4 py-3 font-semibold">Guru BK Penanggung Jawab</th>
                <th className="px-4 py-3 font-semibold">Tugaskan Guru BK</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                    {mapData.rows.length === 0
                      ? 'Belum ada kelas aktif. Tambahkan kelas di menu Data Kelas.'
                      : 'Tidak ada kelas yang cocok dengan filter pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const assignedIdSet = new Set(row.assignedCounselors.map((c) => c.id));
                  const unassignedCounselors = mapData.counselors.filter(
                    (c) => !assignedIdSet.has(c.id)
                  );
                  return (
                    <tr
                      key={row.cls.id}
                      className={
                        !row.hasCounselor
                          ? 'bg-amber-50/40 hover:bg-amber-50/70'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900">
                            Kelas {row.cls.name}
                          </span>
                          <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-medium">
                            Tingkat {row.normalizedLevel}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          TA {row.cls.academicYear} · Wali: {row.cls.homeroomTeacher || '-'}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {row.activeStudentCount}
                        </span>{' '}
                        <span className="text-xs text-slate-500">siswa</span>
                      </td>

                      <td className="px-4 py-3">
                        {!row.hasCounselor ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-100 text-amber-900 border border-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                            Belum ada Guru BK
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {row.assignedCounselors.map((counselor) => {
                              const isBusy = busyKey === `${row.cls.id}:${counselor.id}`;
                              return (
                                <span
                                  key={counselor.id}
                                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 text-xs font-semibold rounded-md bg-sky-50 text-sky-900 border border-sky-200"
                                >
                                  <span>{counselor.name}</span>
                                  <button
                                    type="button"
                                    disabled={Boolean(busyKey)}
                                    onClick={() => handleAssignChange(counselor, row.cls, false)}
                                    aria-label={`Lepas ${counselor.name} dari Kelas ${row.cls.name}`}
                                    title={`Lepas penugasan ${counselor.name}`}
                                    className="p-0.5 rounded text-sky-700 hover:text-red-700 hover:bg-red-100 disabled:opacity-50"
                                  >
                                    {isBusy ? (
                                      <span className="text-[10px]">...</span>
                                    ) : (
                                      <X className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 min-w-[210px]">
                        {mapData.counselors.length === 0 ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : unassignedCounselors.length === 0 ? (
                          <span className="text-xs text-emerald-700 font-medium">
                            Semua Guru BK sudah ditugaskan
                          </span>
                        ) : (
                          <select
                            value=""
                            disabled={Boolean(busyKey)}
                            aria-label={`Tugaskan Guru BK untuk Kelas ${row.cls.name}`}
                            onChange={(e) => {
                              const targetId = e.target.value;
                              const picked = unassignedCounselors.find((c) => c.id === targetId);
                              if (picked) {
                                void handleAssignChange(picked, row.cls, true);
                              }
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-sky-600 disabled:opacity-60"
                          >
                            <option value="">
                              {row.hasCounselor
                                ? '+ Tambah Guru BK (Co-Counseling)...'
                                : '+ Tugaskan Guru BK...'}
                            </option>
                            {unassignedCounselors.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} (@{c.username || c.email})
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
