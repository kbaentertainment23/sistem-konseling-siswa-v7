import test from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolClass, Student, UserAccount } from '../types/sibk';
import {
  applyClassAssignmentToUser,
  buildClassCounselorMap,
  computeAssignedStudentWorkload,
  groupClassesByLevel,
  mergeUserAccountsWithDefaults,
  planCounselorTransferOnPromotion,
  toggleLevelClassSelection,
} from './classMappingLogic';

const SAMPLE_CLASSES: SchoolClass[] = [
  { id: 'c_9a', name: 'IX-A', level: 'IX', homeroomTeacher: 'Wali 9A', academicYear: '2026/2027' },
  { id: 'c_7b', name: 'VII-B', level: '7', homeroomTeacher: 'Wali 7B', academicYear: '2026/2027' },
  { id: 'c_7a', name: 'VII-A', level: 'VII', homeroomTeacher: 'Wali 7A', academicYear: '2026/2027' },
  { id: 'c_8a', name: 'VIII-A', level: 'VIII', homeroomTeacher: 'Wali 8A', academicYear: '2026/2027' },
  {
    id: 'c_old',
    name: 'VII-A (Arsip)',
    level: 'VII',
    homeroomTeacher: 'Wali Lama',
    academicYear: '2025/2026',
    archived: true,
  },
];

const mkStudent = (id: string, classId: string, status: Student['status'] = 'Aktif'): Student => ({
  id,
  nis: id,
  nisn: id,
  fullName: `Siswa ${id}`,
  gender: 'Laki-laki',
  birthPlace: 'Denpasar',
  birthDate: '2012-01-01',
  classId,
  className: classId,
  address: '-',
  studentPhone: '-',
  fatherName: 'Ayah',
  motherName: 'Ibu',
  parentPhone: '081',
  entryYear: '2026',
  status,
  monitoringStatus: 'Normal',
  caseCount: 0,
  academicYear: '2026/2027',
});

const SAMPLE_STUDENTS: Student[] = [
  mkStudent('s1', 'c_7a', 'Aktif'),
  mkStudent('s2', 'c_7a', 'Aktif'),
  mkStudent('s3', 'c_7a', 'Pindah'),
  mkStudent('s4', 'c_7b', 'Aktif'),
  mkStudent('s5', 'c_8a', 'Aktif'),
  mkStudent('s6', 'c_9a', 'Aktif'),
  mkStudent('s7', 'c_9a', 'Aktif'),
  mkStudent('s8', 'c_old', 'Lulus'),
];

const mkUser = (
  id: string,
  role: UserAccount['role'],
  assignedClassIds: string[] = [],
  active = true
): UserAccount => ({
  id,
  uid: id,
  email: `${id}@sibk.local`,
  username: id,
  name: `User ${id}`,
  role,
  assignedClassId: assignedClassIds[0] || '',
  assignedClassIds,
  active,
  createdAt: '2026-01-01T00:00:00.000Z',
});

test('groupClassesByLevel separates active level groups cleanly and isolates archived classes', () => {
  const { activeGroups, archivedClasses } = groupClassesByLevel(SAMPLE_CLASSES);

  assert.deepEqual(
    activeGroups.map((g) => g.level),
    ['VII', 'VIII', 'IX']
  );
  assert.deepEqual(
    activeGroups[0].classes.map((c) => c.id),
    ['c_7a', 'c_7b']
  );
  assert.deepEqual(
    archivedClasses.map((c) => c.id),
    ['c_old']
  );
});

test('toggleLevelClassSelection toggles an entire level without touching other levels', () => {
  const viiClasses = SAMPLE_CLASSES.filter((c) => c.id === 'c_7a' || c.id === 'c_7b');

  // Adds all VII while preserving VIII-A
  const added = toggleLevelClassSelection(['c_8a', 'c_7a'], viiClasses);
  assert.deepEqual(added.sort(), ['c_7a', 'c_7b', 'c_8a']);

  // Second click removes all VII while keeping VIII-A
  const removed = toggleLevelClassSelection(added, viiClasses);
  assert.deepEqual(removed, ['c_8a']);
});

test('computeAssignedStudentWorkload counts active and total students for selected classes', () => {
  const workload = computeAssignedStudentWorkload(['c_7a', 'c_7b'], SAMPLE_STUDENTS);
  assert.equal(workload.selectedClassCount, 2);
  assert.equal(workload.activeStudentCount, 3); // s1, s2, s4 (s3 Pindah)
  assert.equal(workload.totalStudentCount, 4);

  const empty = computeAssignedStudentWorkload([], SAMPLE_STUDENTS);
  assert.equal(empty.activeStudentCount, 0);
});

test('buildClassCounselorMap detects uncovered classes, co-counseling, and calculates per-counselor workload', () => {
  const bk1 = mkUser('bk1', 'Guru BK', ['c_7a', 'c_7b']);
  const bk2 = mkUser('bk2', 'Guru BK', ['c_7a', 'c_8a']); // co-counseling on c_7a
  const bkInactive = mkUser('bk_off', 'Guru BK', ['c_9a'], false);
  const admin = mkUser('adm', 'Administrator', []);

  const map = buildClassCounselorMap({
    classes: SAMPLE_CLASSES,
    users: [admin, bk1, bk2, bkInactive],
    students: SAMPLE_STUDENTS,
  });

  // Active classes: c_7a, c_7b, c_8a, c_9a (c_old is archived so excluded)
  assert.equal(map.summary.totalActiveClasses, 4);
  assert.equal(map.summary.coveredClassesCount, 3);
  assert.equal(map.summary.uncoveredClassesCount, 1); // c_9a has only inactive BK
  assert.equal(map.summary.uncoveredStudentsCount, 2); // s6, s7

  const row7a = map.rows.find((r) => r.cls.id === 'c_7a');
  assert.deepEqual(
    row7a?.assignedCounselors.map((u) => u.id),
    ['bk1', 'bk2']
  );

  const row9a = map.rows.find((r) => r.cls.id === 'c_9a');
  assert.equal(row9a?.hasCounselor, false);

  const w1 = map.counselorWorkloads.find((w) => w.user.id === 'bk1');
  assert.equal(w1?.assignedActiveClassCount, 2);
  assert.equal(w1?.assignedActiveStudentCount, 3);

  const w2 = map.counselorWorkloads.find((w) => w.user.id === 'bk2');
  assert.equal(w2?.assignedActiveClassCount, 2);
  assert.equal(w2?.assignedActiveStudentCount, 3); // 2 in c_7a + 1 in c_8a
});

test('applyClassAssignmentToUser adds and removes class assignments cleanly', () => {
  const bk = mkUser('bk1', 'Guru BK', ['c_7a']);
  const added = applyClassAssignmentToUser({ user: bk, classId: 'c_7b', assign: true });
  assert.deepEqual(added.assignedClassIds, ['c_7a', 'c_7b']);
  assert.equal(added.assignedClassId, 'c_7a');

  const removed = applyClassAssignmentToUser({ user: added, classId: 'c_7a', assign: false });
  assert.deepEqual(removed.assignedClassIds, ['c_7b']);
  assert.equal(removed.assignedClassId, 'c_7b');
});

test('planCounselorTransferOnPromotion supports none, copy, and move modes', () => {
  const bk1 = mkUser('bk1', 'Guru BK', ['c_7a', 'c_7b']);
  const bk2 = mkUser('bk2', 'Guru BK', ['c_9a']);
  const admin = mkUser('adm', 'Administrator', ['c_7a']);

  assert.equal(
    planCounselorTransferOnPromotion({
      users: [bk1, bk2, admin],
      sourceClassId: 'c_7a',
      targetClassId: 'c_8a',
      mode: 'none',
    }).length,
    0
  );

  const copied = planCounselorTransferOnPromotion({
    users: [bk1, bk2, admin],
    sourceClassId: 'c_7a',
    targetClassId: 'c_8a',
    mode: 'copy',
  });
  assert.equal(copied.length, 1);
  assert.deepEqual(copied[0].assignedClassIds, ['c_7a', 'c_7b', 'c_8a']);

  const moved = planCounselorTransferOnPromotion({
    users: [bk1, bk2, admin],
    sourceClassId: 'c_7a',
    targetClassId: 'c_8a',
    mode: 'move',
  });
  assert.equal(moved.length, 1);
  assert.deepEqual(moved[0].assignedClassIds, ['c_7b', 'c_8a']);
  assert.equal(moved[0].assignedClassId, 'c_7b');
});

test('mergeUserAccountsWithDefaults includes default accounts and overrides customized ones', () => {
  const customGuru = mkUser('sys_guru', 'Guru BK', ['c_7a']);
  const merged = mergeUserAccountsWithDefaults([customGuru]);
  assert.ok(merged.some((u) => u.id === 'sys_admin'));
  const guru = merged.find((u) => u.id === 'sys_guru');
  assert.deepEqual(guru?.assignedClassIds, ['c_7a']);
});
