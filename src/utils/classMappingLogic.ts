import type { SchoolClass, Student, UserAccount } from '../types/sibk';
import {
  normalizeUserClassAssignments,
  resolvePermanentClassIds,
} from './classAccessLogic';

export const DEFAULT_BOOTSTRAP_ACCOUNTS: UserAccount[] = [
  {
    id: 'sys_admin',
    uid: 'sys_admin',
    name: 'Administrator SIBK',
    username: 'admin123',
    password: 'admin123',
    email: 'admin@sibk.local',
    role: 'Administrator',
    assignedClassId: '',
    assignedClassIds: [],
    active: true,
    createdAt: '2025-07-01T00:00:00.000Z',
  },
  {
    id: 'sys_guru',
    uid: 'sys_guru',
    name: 'Guru BK',
    username: 'guru123',
    password: 'guru123',
    email: 'guru@sibk.local',
    role: 'Guru BK',
    assignedClassId: '',
    assignedClassIds: [],
    active: true,
    createdAt: '2025-07-01T00:00:00.000Z',
  },
];

export type CounselorTransferMode = 'none' | 'copy' | 'move';

const LEVEL_ORDER: Record<string, number> = {
  VII: 1,
  VIII: 2,
  IX: 3,
  X: 4,
  XI: 5,
  XII: 6,
};

export function normalizeClassLevelLabel(level: string): string {
  const clean = (level || '').trim().toUpperCase();
  if (clean === '7') return 'VII';
  if (clean === '8') return 'VIII';
  if (clean === '9') return 'IX';
  if (clean === '10') return 'X';
  if (clean === '11') return 'XI';
  if (clean === '12') return 'XII';
  return clean || 'LAINNYA';
}

export function compareSchoolClasses(a: SchoolClass, b: SchoolClass): number {
  const la = normalizeClassLevelLabel(a.level);
  const lb = normalizeClassLevelLabel(b.level);
  const oa = LEVEL_ORDER[la] ?? 99;
  const ob = LEVEL_ORDER[lb] ?? 99;
  if (oa !== ob) return oa - ob;
  if (la !== lb) return la.localeCompare(lb, 'id');
  return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
}

/**
 * Menggabungkan daftar akun dari Firestore dengan akun bootstrap default (jika belum dikustomisasi)
 * lalu mengurutkan berdasarkan peran dan nama.
 */
export function mergeUserAccountsWithDefaults(users: UserAccount[]): UserAccount[] {
  const map = new Map<string, UserAccount>();
  for (const def of DEFAULT_BOOTSTRAP_ACCOUNTS) {
    map.set(def.id, def);
  }
  for (const u of users) {
    map.set(u.id, u);
  }
  const roleOrder: Record<UserAccount['role'], number> = {
    Administrator: 0,
    'Guru BK': 1,
    'Wali Kelas': 2,
  };
  return Array.from(map.values()).sort((a, b) => {
    const rDiff = (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9);
    if (rDiff !== 0) return rDiff;
    return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
  });
}

export interface ClassLevelGroup {
  level: string;
  classes: SchoolClass[];
}

/**
 * Memisahkan daftar kelas menjadi grup kelas aktif per tingkat dan daftar kelas arsip.
 */
export function groupClassesByLevel(classes: SchoolClass[]): {
  activeGroups: ClassLevelGroup[];
  archivedClasses: SchoolClass[];
} {
  const active = classes.filter((c) => !c.archived).sort(compareSchoolClasses);
  const archived = classes.filter((c) => Boolean(c.archived)).sort(compareSchoolClasses);

  const byLevel = new Map<string, SchoolClass[]>();
  for (const cls of active) {
    const lv = normalizeClassLevelLabel(cls.level);
    const bucket = byLevel.get(lv);
    if (bucket) {
      bucket.push(cls);
    } else {
      byLevel.set(lv, [cls]);
    }
  }

  const activeGroups: ClassLevelGroup[] = Array.from(byLevel.entries())
    .sort(([a], [b]) => {
      const oa = LEVEL_ORDER[a] ?? 99;
      const ob = LEVEL_ORDER[b] ?? 99;
      if (oa !== ob) return oa - ob;
      return a.localeCompare(b, 'id');
    })
    .map(([level, list]) => ({ level, classes: list }));

  return { activeGroups, archivedClasses: archived };
}

/**
 * Menghitung jumlah siswa aktif per classId.
 */
export function countActiveStudentsByClass(students: Student[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of students) {
    if (s.status !== 'Aktif' || !s.classId) continue;
    map.set(s.classId, (map.get(s.classId) || 0) + 1);
  }
  return map;
}

/**
 * Menghitung estimasi beban siswa yang diampu berdasarkan daftar `assignedClassIds`.
 */
export function computeAssignedStudentWorkload(
  assignedClassIds: string[],
  students: Student[]
): {
  selectedClassCount: number;
  activeStudentCount: number;
  totalStudentCount: number;
} {
  const idSet = new Set(assignedClassIds.filter(Boolean));
  if (idSet.size === 0) {
    return { selectedClassCount: 0, activeStudentCount: 0, totalStudentCount: 0 };
  }
  let activeStudentCount = 0;
  let totalStudentCount = 0;
  for (const s of students) {
    if (!idSet.has(s.classId)) continue;
    totalStudentCount += 1;
    if (s.status === 'Aktif') {
      activeStudentCount += 1;
    }
  }
  return {
    selectedClassCount: idSet.size,
    activeStudentCount,
    totalStudentCount,
  };
}

/**
 * Toggle pilih semua kelas pada satu tingkat tertentu tanpa mengganggu kelas tingkat lain.
 */
export function toggleLevelClassSelection(
  currentSelectedIds: string[],
  levelClasses: SchoolClass[]
): string[] {
  const levelIds = levelClasses.map((c) => c.id);
  if (levelIds.length === 0) return currentSelectedIds;

  const currentSet = new Set(currentSelectedIds);
  const allSelected = levelIds.every((id) => currentSet.has(id));

  if (allSelected) {
    const levelSet = new Set(levelIds);
    return currentSelectedIds.filter((id) => !levelSet.has(id));
  }

  const next = [...currentSelectedIds];
  for (const id of levelIds) {
    if (!currentSet.has(id)) {
      currentSet.add(id);
      next.push(id);
    }
  }
  return next;
}

export interface ClassCounselorRow {
  cls: SchoolClass;
  normalizedLevel: string;
  activeStudentCount: number;
  assignedCounselors: UserAccount[];
  hasCounselor: boolean;
}

export interface CounselorWorkloadItem {
  user: UserAccount;
  assignedActiveClasses: SchoolClass[];
  assignedActiveClassCount: number;
  assignedActiveStudentCount: number;
}

export interface ClassCounselorMapSummary {
  totalActiveClasses: number;
  coveredClassesCount: number;
  uncoveredClassesCount: number;
  totalActiveStudents: number;
  uncoveredStudentsCount: number;
}

export interface ClassCounselorMapResult {
  rows: ClassCounselorRow[];
  counselors: UserAccount[];
  counselorWorkloads: CounselorWorkloadItem[];
  summary: ClassCounselorMapSummary;
}

/**
 * Membangun peta pembagian kelas aktif <-> Guru BK, mendeteksi kelas tanpa pengampu,
 * serta menghitung beban siswa aktif per Guru BK.
 */
export function buildClassCounselorMap(params: {
  classes: SchoolClass[];
  users: UserAccount[];
  students: Student[];
}): ClassCounselorMapResult {
  const activeClasses = params.classes.filter((c) => !c.archived).sort(compareSchoolClasses);
  const activeClassIdSet = new Set(activeClasses.map((c) => c.id));
  const studentCounts = countActiveStudentsByClass(params.students);

  // Semua akun Guru BK aktif (plus akun Guru BK nonaktif yang masih memegang kelas agar terlihat admin)
  const mergedUsers = mergeUserAccountsWithDefaults(params.users);
  const activeCounselors = mergedUsers.filter(
    (u) => u.role === 'Guru BK' && u.active !== false
  );

  const counselorAssignedSets = new Map<string, Set<string>>();
  for (const u of mergedUsers) {
    if (u.role !== 'Guru BK') continue;
    counselorAssignedSets.set(u.id, new Set(resolvePermanentClassIds(u)));
  }

  const rows: ClassCounselorRow[] = [];
  let coveredClassesCount = 0;
  let uncoveredClassesCount = 0;
  let totalActiveStudents = 0;
  let uncoveredStudentsCount = 0;

  for (const cls of activeClasses) {
    const activeStudentCount = studentCounts.get(cls.id) || 0;
    totalActiveStudents += activeStudentCount;

    // Hanya akun Guru BK aktif yang dihitung mengampu kelas secara efektif
    const assignedCounselors = activeCounselors.filter((u) =>
      counselorAssignedSets.get(u.id)?.has(cls.id)
    );
    const hasCounselor = assignedCounselors.length > 0;
    if (hasCounselor) {
      coveredClassesCount += 1;
    } else {
      uncoveredClassesCount += 1;
      uncoveredStudentsCount += activeStudentCount;
    }

    rows.push({
      cls,
      normalizedLevel: normalizeClassLevelLabel(cls.level),
      activeStudentCount,
      assignedCounselors,
      hasCounselor,
    });
  }

  const counselorWorkloads: CounselorWorkloadItem[] = activeCounselors.map((u) => {
    const assignedSet = counselorAssignedSets.get(u.id) || new Set<string>();
    const assignedActiveClasses = activeClasses.filter(
      (c) => activeClassIdSet.has(c.id) && assignedSet.has(c.id)
    );
    const assignedActiveStudentCount = assignedActiveClasses.reduce(
      (sum, c) => sum + (studentCounts.get(c.id) || 0),
      0
    );
    return {
      user: u,
      assignedActiveClasses,
      assignedActiveClassCount: assignedActiveClasses.length,
      assignedActiveStudentCount,
    };
  });

  return {
    rows,
    counselors: activeCounselors,
    counselorWorkloads,
    summary: {
      totalActiveClasses: activeClasses.length,
      coveredClassesCount,
      uncoveredClassesCount,
      totalActiveStudents,
      uncoveredStudentsCount,
    },
  };
}

/**
 * Menghasilkan objek UserAccount baru setelah menambah/menghapus 1 classId dari `assignedClassIds`.
 */
export function applyClassAssignmentToUser(params: {
  user: UserAccount;
  classId: string;
  assign: boolean;
}): UserAccount {
  const currentIds = resolvePermanentClassIds(params.user);
  const nextIds = params.assign
    ? currentIds.includes(params.classId)
      ? currentIds
      : [...currentIds, params.classId]
    : currentIds.filter((id) => id !== params.classId);

  const normalized = normalizeUserClassAssignments({
    role: params.user.role,
    assignedClassId: nextIds[0] || '',
    assignedClassIds: nextIds,
  });

  return {
    ...params.user,
    assignedClassId: normalized.assignedClassId,
    assignedClassIds: normalized.assignedClassIds,
  };
}

/**
 * Menghitung daftar akun Guru BK yang perlu diperbarui penugasan kelasnya saat kenaikan kelas
 * dan pengarsipan kelas asal.
 */
export function planCounselorTransferOnPromotion(params: {
  users: UserAccount[];
  sourceClassId: string;
  targetClassId: string;
  mode: CounselorTransferMode;
}): UserAccount[] {
  if (params.mode === 'none' || !params.sourceClassId || !params.targetClassId) {
    return [];
  }
  if (params.sourceClassId === params.targetClassId) {
    return [];
  }

  const updates: UserAccount[] = [];
  for (const user of params.users) {
    if (user.role !== 'Guru BK') continue;
    const currentIds = resolvePermanentClassIds(user);
    if (!currentIds.includes(params.sourceClassId)) continue;

    let nextIds: string[];
    if (params.mode === 'copy') {
      nextIds = currentIds.includes(params.targetClassId)
        ? currentIds
        : [...currentIds, params.targetClassId];
    } else {
      // move: ganti/hapus sourceClassId dan pastikan targetClassId masuk
      nextIds = currentIds.filter((id) => id !== params.sourceClassId);
      if (!nextIds.includes(params.targetClassId)) {
        nextIds.push(params.targetClassId);
      }
    }

    const normalized = normalizeUserClassAssignments({
      role: 'Guru BK',
      assignedClassId: nextIds[0] || '',
      assignedClassIds: nextIds,
    });

    const changed =
      normalized.assignedClassIds.length !== currentIds.length ||
      normalized.assignedClassIds.some((id, idx) => id !== currentIds[idx]);

    if (changed) {
      updates.push({
        ...user,
        assignedClassId: normalized.assignedClassId,
        assignedClassIds: normalized.assignedClassIds,
      });
    }
  }

  return updates;
}
