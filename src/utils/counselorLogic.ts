import type {
  BKSchedule,
  CounselingLog,
  SchoolClass,
  Student,
  StudentCase,
  UserAccount,
} from '../types/sibk';
import {
  hasFullClassAccess,
  resolveAssignedClassIds,
  resolvePermanentClassIds,
} from './classAccessLogic';
import { resolveCanonicalUserDocId } from './profileAndPreviewLogic';

/**
 * Mengembalikan daftar opsi nama Guru BK / Konselor dengan menggabungkan:
 * 1. Akun pengguna aktif berperan `Guru BK` atau `Administrator` (prioritas Guru BK dahulu)
 * 2. Daftar nama kustom dari Pengaturan (`settings.counselors`)
 * Tanpa duplikasi (case-insensitive & trimmed).
 */
export function buildMergedCounselorOptions(params: {
  users: UserAccount[];
  customCounselors?: string[];
  currentUser?: Pick<UserAccount, 'name' | 'role' | 'active'> | null;
  fallbackDefaults?: string[];
}): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (rawName?: string) => {
    if (!rawName || typeof rawName !== 'string') return;
    const clean = rawName.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(clean);
  };

  // 1. Akun Guru BK aktif terlebih dahulu
  const activeUsers = (params.users || []).filter((u) => u.active !== false);
  for (const u of activeUsers) {
    if (u.role === 'Guru BK') {
      pushUnique(u.name);
    }
  }
  // 2. Akun Administrator aktif
  for (const u of activeUsers) {
    if (u.role === 'Administrator') {
      pushUnique(u.name);
    }
  }
  // 3. Jika currentUser sedang login dan belum ada di list (mis. akun bootstrap)
  if (
    params.currentUser &&
    params.currentUser.active !== false &&
    (params.currentUser.role === 'Guru BK' || params.currentUser.role === 'Administrator')
  ) {
    pushUnique(params.currentUser.name);
  }
  // 4. Daftar kustom dari Pengaturan (Guru BK Pendamping)
  for (const name of params.customCounselors || []) {
    pushUnique(name);
  }
  // 5. Fallback hanya bila masih kosong sama sekali
  if (result.length === 0 && params.fallbackDefaults) {
    for (const name of params.fallbackDefaults) {
      pushUnique(name);
    }
  }

  return result;
}

/**
 * Mencocokkan nama konselor terpilih ke ID akun pengguna kanonis jika tersedia.
 * Jika akun aktif berperan `Guru BK` dan namanya cocok dengan currentUser, selalu terhubung ke ID akunnya.
 */
export function resolveCounselorUserId(params: {
  counselorName?: string;
  users: UserAccount[];
  currentUser?: Pick<UserAccount, 'id' | 'uid' | 'name' | 'role'> | null;
}): string | undefined {
  const targetName = (params.counselorName || '').trim().toLowerCase();
  if (!targetName) {
    return params.currentUser?.role === 'Guru BK'
      ? resolveCanonicalUserDocId(params.currentUser)
      : undefined;
  }

  if (
    params.currentUser &&
    params.currentUser.name.trim().toLowerCase() === targetName
  ) {
    return resolveCanonicalUserDocId(params.currentUser);
  }

  const matched = (params.users || []).find(
    (u) =>
      u.active !== false &&
      (u.role === 'Guru BK' || u.role === 'Administrator') &&
      u.name.trim().toLowerCase() === targetName
  );
  if (matched) {
    return resolveCanonicalUserDocId(matched);
  }

  return params.currentUser?.role === 'Guru BK'
    ? resolveCanonicalUserDocId(params.currentUser)
    : undefined;
}

/**
 * Mengembalikan nama konselor terbaru jika record terhubung ke `counselorUserId` yang ada di `users`.
 */
export function resolveDisplayCounselorName(params: {
  counselorName?: string;
  counselorUserId?: string;
  users: UserAccount[];
}): string {
  if (params.counselorUserId) {
    const cleanId = params.counselorUserId.trim();
    const matched = (params.users || []).find(
      (u) =>
        u.id === cleanId ||
        u.uid === cleanId ||
        resolveCanonicalUserDocId(u) === cleanId
    );
    if (matched?.name?.trim()) {
      return matched.name.trim();
    }
  }
  return (params.counselorName || '').trim() || 'Guru BK';
}

export interface GuruBkWorkloadSummary {
  user: UserAccount;
  canonicalUserId: string;
  assignedClassIds: string[];
  assignedClasses: SchoolClass[];
  assignedClassNamesLabel: string;
  classCount: number;
  activeStudentCount: number;
  activeCaseCount: number;
  totalCaseCount: number;
  counselingSessionCount: number;
  hasNoClasses: boolean;
}

/**
 * Menghitung ringkasan beban kelas binaan per akun `Guru BK` aktif untuk supervisi Administrator.
 * Siswa aktif, kasus aktif, dan sesi konseling dihitung berdasarkan cakupan kelas binaan akun Guru BK tersebut.
 */
export function computeGuruBkWorkloadSummaries(params: {
  users: UserAccount[];
  classes: SchoolClass[];
  students: Student[];
  cases: StudentCase[];
  counselingLogs: CounselingLog[];
}): GuruBkWorkloadSummary[] {
  const activeGuruBkUsers = (params.users || []).filter(
    (u) => u.active !== false && u.role === 'Guru BK'
  );

  const summaries = activeGuruBkUsers.map((user) => {
    const assignedClassIds = resolvePermanentClassIds(user);
    const assignedClassIdSet = new Set(assignedClassIds);
    const assignedClasses = (params.classes || []).filter(
      (c) => !c.archived && assignedClassIdSet.has(c.id)
    );
    const activeAssignedClassIds = assignedClasses.map((c) => c.id);
    const effectiveClassIdSet = new Set(
      activeAssignedClassIds.length > 0 ? activeAssignedClassIds : assignedClassIds
    );

    const activeStudents = (params.students || []).filter(
      (s) => s.status === 'Aktif' && effectiveClassIdSet.has(s.classId)
    );
    const scopedStudentIds = new Set(
      (params.students || [])
        .filter((s) => assignedClassIdSet.has(s.classId))
        .map((s) => s.id)
    );

    const scopedCases = (params.cases || []).filter(
      (c) => scopedStudentIds.has(c.studentId) || assignedClassIdSet.has(c.classId)
    );
    const activeCaseCount = scopedCases.filter((c) => c.status !== 'Selesai').length;
    const counselingSessionCount = (params.counselingLogs || []).filter((l) =>
      scopedStudentIds.has(l.studentId)
    ).length;

    const assignedClassNamesLabel =
      assignedClasses.length > 0
        ? assignedClasses.map((c) => c.name).join(', ')
        : assignedClassIds.length > 0
          ? `${assignedClassIds.length} kelas`
          : 'Belum ada kelas binaan';

    return {
      user,
      canonicalUserId: resolveCanonicalUserDocId(user),
      assignedClassIds,
      assignedClasses,
      assignedClassNamesLabel,
      classCount: assignedClasses.length > 0 ? assignedClasses.length : assignedClassIds.length,
      activeStudentCount: activeStudents.length,
      activeCaseCount,
      totalCaseCount: scopedCases.length,
      counselingSessionCount,
      hasNoClasses: assignedClassIds.length === 0,
    };
  });

  return summaries.sort((a, b) =>
    a.user.name.localeCompare(b.user.name, 'id', { sensitivity: 'base' })
  );
}

/**
 * Mengambil akun Guru BK yang dipilih pada filter supervisi Laporan Admin.
 */
export function resolveSupervisionGuruBkFilter(params: {
  guruBkFilter: string;
  users: UserAccount[];
  currentUser?: Pick<UserAccount, 'role'> | null;
  allowAllReports?: boolean;
}): {
  selectedGuruBk: UserAccount | null;
  allowedClassIds: Set<string> | null;
} {
  if (
    (!hasFullClassAccess(params.currentUser) && !params.allowAllReports) ||
    !params.guruBkFilter ||
    params.guruBkFilter === 'all'
  ) {
    return { selectedGuruBk: null, allowedClassIds: null };
  }
  const target = (params.users || []).find(
    (u) =>
      u.role === 'Guru BK' &&
      (u.id === params.guruBkFilter ||
        u.uid === params.guruBkFilter ||
        resolveCanonicalUserDocId(u) === params.guruBkFilter)
  );
  if (!target) {
    return { selectedGuruBk: null, allowedClassIds: null };
  }
  return {
    selectedGuruBk: target,
    allowedClassIds: new Set(resolveAssignedClassIds(target)),
  };
}

/**
 * Menyaring daftar jadwal kegiatan BK ketika Administrator memfilter laporan berdasarkan Guru BK tertentu.
 */
export function filterSchedulesForGuruBkSupervision(params: {
  schedules: BKSchedule[];
  selectedGuruBk: UserAccount | null;
  students: Student[];
  classFilterMatch: (classId?: string) => boolean;
}): BKSchedule[] {
  const studentMap = new Map<string, Student>();
  for (const s of params.students || []) {
    studentMap.set(s.id, s);
  }

  const targetIds = params.selectedGuruBk
    ? new Set(
        [
          params.selectedGuruBk.id,
          params.selectedGuruBk.uid,
          resolveCanonicalUserDocId(params.selectedGuruBk),
        ].filter((v): v is string => Boolean(v))
      )
    : null;

  return (params.schedules || []).filter((sch) => {
    if (sch.studentId) {
      const stu = studentMap.get(sch.studentId);
      return params.classFilterMatch(stu?.classId);
    }
    if (!params.selectedGuruBk || !targetIds) {
      return true;
    }
    if (sch.createdByUserId && targetIds.has(sch.createdByUserId)) {
      return true;
    }
    // Jika memfilter Guru BK spesifik namun tanpa filter kelas spesifik, sertakan agenda tim_bk
    return sch.visibility !== 'pribadi';
  });
}
