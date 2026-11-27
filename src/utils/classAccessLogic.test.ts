import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  AttendanceRecord,
  BKSchedule,
  CounselingLog,
  MonitoringNote,
  ParentCall,
  SchoolClass,
  Student,
  StudentCase,
  UserAccount,
} from '../types/sibk';
import {
  canAccessClassId,
  canAccessScheduleRecord,
  canAccessStudentRecord,
  canModifyScheduleRecord,
  filterScopedCollectionData,
  formatAssignedClassSummary,
  getActiveGranularPermissionOptions,
  getClassDelegationStatus,
  GRANULAR_PERMISSION_OPTIONS,
  hasFullClassAccess,
  hasGranularPermission,
  hasNoAssignedClasses,
  isClassDelegationActiveOnDate,
  normalizeUserClassAssignments,
  normalizeUserClassDelegations,
  normalizeUserGranularPermissions,
  resolveAssignedClassIds,
  resolveEffectiveClassAccessSummary,
  resolveLiveUserAccount,
  resolvePermanentClassIds,
  resolveUserGranularPermissions,
  validateAndNormalizeClassDelegation,
  validateClassWriteAccess,
} from './classAccessLogic';

const sampleClasses: SchoolClass[] = [
  { id: 'cls_7a', name: 'VII-A', level: 'VII', homeroomTeacher: 'Ibu A', academicYear: '2026/2027' },
  { id: 'cls_7b', name: 'VII-B', level: 'VII', homeroomTeacher: 'Ibu B', academicYear: '2026/2027' },
  { id: 'cls_8a', name: 'VIII-A', level: 'VIII', homeroomTeacher: 'Pak C', academicYear: '2026/2027' },
];

const sampleStudents: Student[] = [
  {
    id: 'stu_1',
    nis: '2026001',
    nisn: '001',
    fullName: 'Andi Pratama',
    gender: 'Laki-laki',
    birthPlace: 'Denpasar',
    birthDate: '2013-01-01',
    classId: 'cls_7a',
    className: 'VII-A',
    address: 'Jl. Melati',
    studentPhone: '08111',
    fatherName: 'Budi',
    motherName: 'Sari',
    parentPhone: '08122',
    entryYear: '2026',
    status: 'Aktif',
    monitoringStatus: 'Normal',
    caseCount: 1,
    academicYear: '2026/2027',
  },
  {
    id: 'stu_2',
    nis: '2026002',
    nisn: '002',
    fullName: 'Bunga Lestari',
    gender: 'Perempuan',
    birthPlace: 'Denpasar',
    birthDate: '2013-02-02',
    classId: 'cls_7b',
    className: 'VII-B',
    address: 'Jl. Mawar',
    studentPhone: '08133',
    fatherName: 'Darma',
    motherName: 'Wati',
    parentPhone: '08144',
    entryYear: '2026',
    status: 'Aktif',
    monitoringStatus: 'Dalam Pemantauan',
    caseCount: 1,
    academicYear: '2026/2027',
  },
  {
    id: 'stu_3',
    nis: '2025001',
    nisn: '003',
    fullName: 'Candra Wijaya',
    gender: 'Laki-laki',
    birthPlace: 'Badung',
    birthDate: '2012-03-03',
    classId: 'cls_8a',
    className: 'VIII-A',
    address: 'Jl. Kenanga',
    studentPhone: '08155',
    fatherName: 'Made',
    motherName: 'Luh',
    parentPhone: '08166',
    entryYear: '2025',
    status: 'Aktif',
    monitoringStatus: 'Prioritas Tinggi',
    caseCount: 2,
    academicYear: '2026/2027',
  },
];

const sampleAttendance: AttendanceRecord[] = [
  {
    id: '2026-11-27_stu_1',
    date: '2026-11-27',
    studentId: 'stu_1',
    studentName: 'Andi Pratama',
    nis: '2026001',
    classId: 'cls_7a',
    className: 'VII-A',
    status: 'Hadir',
    note: '',
    academicYear: '2026/2027',
    recordedBy: 'Guru A',
  },
  {
    id: '2026-11-27_stu_3',
    date: '2026-11-27',
    studentId: 'stu_3',
    studentName: 'Candra Wijaya',
    nis: '2025001',
    classId: 'cls_8a',
    className: 'VIII-A',
    status: 'Alpa',
    note: 'Tanpa keterangan',
    academicYear: '2026/2027',
    recordedBy: 'Guru B',
  },
];

const sampleCases: StudentCase[] = [
  {
    id: 'case_1',
    studentId: 'stu_1',
    studentName: 'Andi Pratama',
    nis: '2026001',
    classId: 'cls_7a',
    className: 'VII-A',
    caseNumber: 1,
    date: '2026-11-20',
    dayName: 'Jumat',
    category: 'Keterlambatan',
    description: 'Terlambat upacara',
    reporter: 'Guru Piket',
    initialAction: 'Pembinaan',
    counselorName: 'Guru A',
    status: 'Dalam pemantauan',
    academicYear: '2026/2027',
  },
  {
    id: 'case_3',
    studentId: 'stu_3',
    studentName: 'Candra Wijaya',
    nis: '2025001',
    classId: 'cls_8a',
    className: 'VIII-A',
    caseNumber: 1,
    date: '2026-11-21',
    dayName: 'Sabtu',
    category: 'Pelanggaran Tata Tertib',
    description: 'Membolos jam ke-5',
    reporter: 'Wali Kelas',
    initialAction: 'Panggil siswa',
    counselorName: 'Guru B',
    status: 'Belum ditangani',
    academicYear: '2026/2027',
  },
];

const sampleLogs: CounselingLog[] = [
  {
    id: 'clog_1',
    caseId: 'case_1',
    studentId: 'stu_1',
    date: '2026-11-21',
    counselorName: 'Guru A',
    topic: 'Disiplin waktu',
    result: 'Siswa berkomitmen bangun lebih pagi',
    solution: 'Atur alarm',
    studentCommitment: 'Datang sebelum 07.15',
    followUpPlan: 'Cek mingguan',
    nextEvaluationDate: '2026-11-28',
    progressStatus: 'Dalam pemantauan',
  },
  {
    id: 'clog_3',
    caseId: 'case_3',
    studentId: 'stu_3',
    date: '2026-11-22',
    counselorName: 'Guru B',
    topic: 'Kehadiran',
    result: 'Konseling awal',
    solution: 'Pendampingan orang tua',
    studentCommitment: 'Masuk kelas penuh',
    followUpPlan: 'Panggil ortu',
    nextEvaluationDate: '2026-11-29',
    progressStatus: 'Perlu tindak lanjut',
  },
];

const sampleCalls: ParentCall[] = [
  {
    id: 'pcall_2',
    letterNumber: '001/BK/2026',
    studentId: 'stu_2',
    studentName: 'Bunga Lestari',
    className: 'VII-B',
    parentName: 'Bapak Darma',
    parentPhone: '08144',
    callDate: '2026-11-25',
    meetingSchedule: '2026-11-28 09:00',
    reason: 'Pemantauan belajar',
    meetingResult: '',
    agreement: '',
    followUpNote: '',
    status: 'Sudah dijadwalkan',
  },
  {
    id: 'pcall_3',
    letterNumber: '002/BK/2026',
    studentId: 'stu_3',
    studentName: 'Candra Wijaya',
    className: 'VIII-A',
    parentName: 'Bapak Made',
    parentPhone: '08166',
    callDate: '2026-11-26',
    meetingSchedule: '2026-11-29 10:00',
    reason: 'Alpa berulang',
    meetingResult: '',
    agreement: '',
    followUpNote: '',
    status: 'Sudah dijadwalkan',
  },
];

const sampleNotes: MonitoringNote[] = [
  {
    id: 'mnote_1',
    studentId: 'stu_1',
    date: '2026-11-22',
    counselorName: 'Guru A',
    observation: 'Sudah datang tepat waktu',
    progressLevel: 'Membaik',
  },
  {
    id: 'mnote_3',
    studentId: 'stu_3',
    date: '2026-11-23',
    counselorName: 'Guru B',
    observation: 'Masih perlu pantauan ketat',
    progressLevel: 'Menurun',
  },
];

const sampleSchedules: BKSchedule[] = [
  {
    id: 'sch_1',
    title: 'Konseling Andi',
    type: 'Konseling Siswa',
    date: '2026-11-28',
    time: '09:00',
    studentId: 'stu_1',
    studentName: 'Andi Pratama',
    notes: 'Evaluasi',
    completed: false,
  },
  {
    id: 'sch_3',
    title: 'Konseling Candra',
    type: 'Konseling Siswa',
    date: '2026-11-28',
    time: '10:00',
    studentId: 'stu_3',
    studentName: 'Candra Wijaya',
    notes: 'Evaluasi',
    completed: false,
  },
  {
    id: 'sch_gen',
    title: 'Rapat Koordinasi Tim BK',
    type: 'Kegiatan BK',
    date: '2026-11-30',
    time: '13:00',
    notes: 'Agenda umum tanpa studentId',
    completed: false,
  },
];

const adminUser: UserAccount = {
  id: 'sys_admin',
  uid: 'sys_admin',
  email: 'admin@sibk.local',
  username: 'admin123',
  name: 'Admin',
  role: 'Administrator',
  assignedClassIds: ['cls_7a'], // Diabaikan karena Admin selalu akses penuh
  active: true,
  createdAt: '2026-01-01T00:00:00Z',
};

const guruBkA: UserAccount = {
  id: 'usr_bk_a',
  uid: 'usr_bk_a',
  email: 'gka@sekolah.sch.id',
  username: 'guru_a',
  name: 'Guru BK A',
  role: 'Guru BK',
  assignedClassIds: ['cls_7a', 'cls_7b'],
  active: true,
  createdAt: '2026-01-01T00:00:00Z',
};

const guruBkUnassigned: UserAccount = {
  id: 'usr_bk_empty',
  uid: 'usr_bk_empty',
  email: 'gkempty@sekolah.sch.id',
  username: 'guru_empty',
  name: 'Guru BK Baru',
  role: 'Guru BK',
  assignedClassIds: [],
  active: true,
  createdAt: '2026-01-01T00:00:00Z',
};

const waliKelasLegacy: UserAccount = {
  id: 'usr_wk_8a',
  uid: 'usr_wk_8a',
  email: 'wk8a@sekolah.sch.id',
  username: 'wk_8a',
  name: 'Wali Kelas VIII-A',
  role: 'Wali Kelas',
  assignedClassId: 'cls_8a',
  active: true,
  createdAt: '2026-01-01T00:00:00Z',
};

test('Administrator has full class access and resolves empty assigned list', () => {
  assert.equal(hasFullClassAccess(adminUser), true);
  assert.equal(hasFullClassAccess(guruBkA), false);
  assert.deepEqual(resolveAssignedClassIds(adminUser), []);
  assert.equal(canAccessClassId(adminUser, 'cls_8a'), true);
  assert.equal(hasNoAssignedClasses(adminUser), false);
});

test('resolveAssignedClassIds supports multi-class array and legacy single assignedClassId', () => {
  assert.deepEqual(resolveAssignedClassIds(guruBkA), ['cls_7a', 'cls_7b']);
  assert.deepEqual(resolveAssignedClassIds(waliKelasLegacy), ['cls_8a']);
  assert.deepEqual(
    resolveAssignedClassIds({
      role: 'Guru BK',
      assignedClassIds: ['cls_7a', ' cls_7a ', '', 'cls_7b'],
      assignedClassId: 'cls_7b',
    }),
    ['cls_7a', 'cls_7b']
  );
  assert.equal(hasNoAssignedClasses(guruBkUnassigned), true);
});

test('normalizeUserClassAssignments normalizes per role cleanly', () => {
  assert.deepEqual(
    normalizeUserClassAssignments({
      role: 'Administrator',
      assignedClassId: 'cls_7a',
      assignedClassIds: ['cls_7a', 'cls_8a'],
    }),
    { assignedClassId: '', assignedClassIds: [] }
  );

  assert.deepEqual(
    normalizeUserClassAssignments({
      role: 'Wali Kelas',
      assignedClassId: 'cls_8a',
      assignedClassIds: ['cls_7a', 'cls_7b'],
    }),
    { assignedClassId: 'cls_8a', assignedClassIds: ['cls_8a'] }
  );

  assert.deepEqual(
    normalizeUserClassAssignments({
      role: 'Guru BK',
      assignedClassIds: ['cls_7b', 'cls_7a', 'cls_7b'],
    }),
    { assignedClassId: 'cls_7b', assignedClassIds: ['cls_7b', 'cls_7a'] }
  );
});

test('filterScopedCollectionData gives Administrator unrestricted data', () => {
  const res = filterScopedCollectionData({
    user: adminUser,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: sampleSchedules,
  });

  assert.equal(res.hasFullAccess, true);
  assert.equal(res.classes.length, 3);
  assert.equal(res.students.length, 3);
  assert.equal(res.attendance.length, 2);
  assert.equal(res.cases.length, 2);
  assert.equal(res.counselingLogs.length, 2);
  assert.equal(res.parentCalls.length, 2);
  assert.equal(res.monitoringNotes.length, 2);
  assert.equal(res.schedules.length, 3);
});

test('filterScopedCollectionData strictly isolates Guru BK A to VII-A and VII-B', () => {
  const res = filterScopedCollectionData({
    user: guruBkA,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: sampleSchedules,
  });

  assert.equal(res.hasFullAccess, false);
  assert.deepEqual(res.classes.map((c) => c.id), ['cls_7a', 'cls_7b']);
  assert.deepEqual(res.students.map((s) => s.id), ['stu_1', 'stu_2']);
  assert.deepEqual(res.attendance.map((a) => a.id), ['2026-11-27_stu_1']);
  assert.deepEqual(res.cases.map((c) => c.id), ['case_1']);
  assert.deepEqual(res.counselingLogs.map((l) => l.id), ['clog_1']);
  assert.deepEqual(res.parentCalls.map((p) => p.id), ['pcall_2']);
  assert.deepEqual(res.monitoringNotes.map((m) => m.id), ['mnote_1']);
  // Menyertakan jadwal siswa VII-A + agenda umum tanpa studentId, mengecualikan jadwal VIII-A
  assert.deepEqual(res.schedules.map((s) => s.id), ['sch_1', 'sch_gen']);
});

test('filterScopedCollectionData hides all class/student records when Guru BK has 0 assigned classes', () => {
  const res = filterScopedCollectionData({
    user: guruBkUnassigned,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: sampleSchedules,
  });

  assert.equal(res.classes.length, 0);
  assert.equal(res.students.length, 0);
  assert.equal(res.attendance.length, 0);
  assert.equal(res.cases.length, 0);
  assert.equal(res.counselingLogs.length, 0);
  assert.equal(res.parentCalls.length, 0);
  assert.equal(res.monitoringNotes.length, 0);
  assert.deepEqual(res.schedules.map((s) => s.id), ['sch_gen']);
});

test('Wali Kelas legacy assignedClassId scopes cleanly to VIII-A only', () => {
  const res = filterScopedCollectionData({
    user: waliKelasLegacy,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: sampleSchedules,
  });

  assert.deepEqual(res.classes.map((c) => c.id), ['cls_8a']);
  assert.deepEqual(res.students.map((s) => s.id), ['stu_3']);
  assert.deepEqual(res.cases.map((c) => c.id), ['case_3']);
  assert.equal(canAccessStudentRecord(waliKelasLegacy, sampleStudents[2]), true);
  assert.equal(canAccessStudentRecord(waliKelasLegacy, sampleStudents[0]), false);
});

test('validateClassWriteAccess enforces class boundaries with clear errors', () => {
  assert.equal(validateClassWriteAccess(adminUser, 'cls_8a').allowed, true);
  assert.equal(validateClassWriteAccess(guruBkA, 'cls_7a', 'menyimpan absensi').allowed, true);

  const denied = validateClassWriteAccess(guruBkA, 'cls_8a', 'mencatat kasus');
  assert.equal(denied.allowed, false);
  if (!denied.allowed) {
    assert.match(denied.reason, /Akses ditolak/i);
  }

  const unassignedDenied = validateClassWriteAccess(guruBkUnassigned, 'cls_7a', 'menyimpan absensi');
  assert.equal(unassignedDenied.allowed, false);
  if (!unassignedDenied.allowed) {
    assert.match(unassignedDenied.reason, /belum memiliki Kelas Binaan/i);
  }
});

test('formatAssignedClassSummary & resolveLiveUserAccount work consistently', () => {
  assert.equal(formatAssignedClassSummary(adminUser, sampleClasses), 'Akses Penuh Semua Kelas');
  assert.equal(formatAssignedClassSummary(guruBkA, sampleClasses), 'VII-A, VII-B');
  assert.equal(formatAssignedClassSummary(guruBkUnassigned, sampleClasses), 'Belum ada kelas binaan');

  const sessionGuru: UserAccount = {
    id: 'usr_guru',
    uid: 'usr_guru',
    email: 'gurubk@sekolah.sch.id',
    username: 'guru123',
    name: 'Guru BK',
    role: 'Guru BK',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const updatedRemoteGuru: UserAccount = {
    id: 'sys_guru',
    uid: 'sys_guru',
    email: 'guru@sibk.local',
    username: 'guru123',
    name: 'Guru BK (Updated)',
    role: 'Guru BK',
    assignedClassIds: ['cls_7b'],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  const synced = resolveLiveUserAccount(sessionGuru, [updatedRemoteGuru]);
  assert.deepEqual(synced?.assignedClassIds, ['cls_7b']);
  assert.equal(synced?.name, 'Guru BK (Updated)');
});

test('general schedule visibility strictly isolates private agendas while sharing tim_bk agendas with Guru BK & Admin', () => {
  const guruBkB: UserAccount = {
    id: 'usr_bk_b',
    uid: 'usr_bk_b',
    email: 'gkb@sekolah.sch.id',
    username: 'guru_b',
    name: 'Guru BK B',
    role: 'Guru BK',
    assignedClassIds: ['cls_8a'],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };

  const mixedSchedules: BKSchedule[] = [
    ...sampleSchedules,
    {
      id: 'sch_priv_a',
      title: 'Evaluasi Pribadi Guru A',
      type: 'Kegiatan BK',
      date: '2026-11-30',
      time: '14:00',
      notes: 'Catatan pribadi',
      completed: false,
      visibility: 'pribadi',
      createdByUserId: 'usr_bk_a',
    },
    {
      id: 'sch_priv_b',
      title: 'Evaluasi Pribadi Guru B',
      type: 'Kegiatan BK',
      date: '2026-11-30',
      time: '15:00',
      notes: 'Catatan pribadi B',
      completed: false,
      visibility: 'pribadi',
      createdByUserId: 'usr_bk_b',
    },
    {
      id: 'sch_team',
      title: 'Rapat Pleno Tim BK',
      type: 'Kegiatan BK',
      date: '2026-12-01',
      time: '09:00',
      notes: 'Bersama tim',
      completed: false,
      visibility: 'tim_bk',
      createdByUserId: 'usr_bk_a',
    },
  ];

  // Administrator melihat semuanya termasuk agenda pribadi guru lain
  const adminRes = filterScopedCollectionData({
    user: adminUser,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: mixedSchedules,
  });
  assert.equal(adminRes.schedules.length, 6);

  // Guru BK A melihat jadwal siswa VII-A + agenda umum tim + agenda pribadi miliknya sendiri (bukan milik Guru B)
  const resA = filterScopedCollectionData({
    user: guruBkA,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: mixedSchedules,
  });
  assert.deepEqual(
    resA.schedules.map((s) => s.id),
    ['sch_1', 'sch_gen', 'sch_priv_a', 'sch_team']
  );

  // Guru BK B melihat jadwal siswa VIII-A + agenda umum tim + agenda pribadi miliknya sendiri (bukan milik Guru A)
  const resB = filterScopedCollectionData({
    user: guruBkB,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: mixedSchedules,
  });
  assert.deepEqual(
    resB.schedules.map((s) => s.id),
    ['sch_3', 'sch_gen', 'sch_priv_b', 'sch_team']
  );

  // Wali Kelas tidak melihat agenda internal Tim BK maupun agenda pribadi Guru BK
  const resWk = filterScopedCollectionData({
    user: waliKelasLegacy,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: mixedSchedules,
  });
  assert.deepEqual(
    resWk.schedules.map((s) => s.id),
    ['sch_3']
  );

  // Alias matching usr_guru <-> sys_guru
  const sessionBootstrapGuru: UserAccount = {
    ...guruBkA,
    id: 'usr_guru',
    uid: 'usr_guru',
  };
  assert.equal(
    canAccessScheduleRecord(sessionBootstrapGuru, {
      visibility: 'pribadi',
      createdByUserId: 'sys_guru',
    }),
    true
  );

  // Modifikasi agenda pribadi ditolak untuk Guru BK lain, diizinkan untuk pembuat & Admin
  const modOther = canModifyScheduleRecord(guruBkB, mixedSchedules[3]);
  assert.equal(modOther.allowed, false);
  assert.equal(canModifyScheduleRecord(guruBkA, mixedSchedules[3]).allowed, true);
  assert.equal(canModifyScheduleRecord(adminUser, mixedSchedules[3]).allowed, true);
});

test('resolveUserGranularPermissions provides safe backward-compatible defaults per role', () => {
  assert.deepEqual(resolveUserGranularPermissions(adminUser), {
    canManageOwnStudents: true,
    canImportOwnStudents: true,
    canDeleteOwnCases: true,
    canExportAllReports: true,
  });

  // Akun Guru BK lama tanpa field permissions -> semua false secara aman
  assert.deepEqual(resolveUserGranularPermissions(guruBkA), {
    canManageOwnStudents: false,
    canImportOwnStudents: false,
    canDeleteOwnCases: false,
    canExportAllReports: false,
  });

  const guruWithPerms: UserAccount = {
    ...guruBkA,
    permissions: {
      canManageOwnStudents: true,
      canImportOwnStudents: true,
      canDeleteOwnCases: false,
      canExportAllReports: true,
    },
  };
  assert.equal(hasGranularPermission(guruWithPerms, 'canManageOwnStudents'), true);
  assert.equal(hasGranularPermission(guruWithPerms, 'canImportOwnStudents'), true);
  assert.equal(hasGranularPermission(guruWithPerms, 'canDeleteOwnCases'), false);
  assert.equal(hasGranularPermission(guruWithPerms, 'canExportAllReports'), true);

  // Wali Kelas tidak pernah mendapat izin tambahan Guru BK meski properti ada
  assert.deepEqual(
    resolveUserGranularPermissions({
      ...waliKelasLegacy,
      permissions: { canManageOwnStudents: true, canDeleteOwnCases: true },
    }),
    {
      canManageOwnStudents: false,
      canImportOwnStudents: false,
      canDeleteOwnCases: false,
      canExportAllReports: false,
    }
  );

  // Izin kelola/import siswa tidak boleh membypass batas kelas binaan
  assert.equal(validateClassWriteAccess(guruWithPerms, 'cls_7a', 'menambah siswa').allowed, true);
  assert.equal(validateClassWriteAccess(guruWithPerms, 'cls_8a', 'menambah siswa').allowed, false);

  assert.equal(normalizeUserGranularPermissions('Administrator', { canManageOwnStudents: true }), undefined);
  assert.deepEqual(
    normalizeUserGranularPermissions('Guru BK', { canManageOwnStudents: true }),
    {
      canManageOwnStudents: true,
      canImportOwnStudents: false,
      canDeleteOwnCases: false,
      canExportAllReports: false,
    }
  );
});

test('classDelegations resolve dynamically by date range without mutating permanent assignments', () => {
  const guruWithDelegation: UserAccount = {
    ...guruBkA,
    classDelegations: [
      {
        id: 'del_1',
        classIds: ['cls_8a', 'cls_7a'], // cls_7a sudah permanen -> harus dideduplikasi
        startDate: '2026-11-25',
        endDate: '2026-11-30',
        fromUserId: 'usr_bk_b',
        fromUserName: 'Guru BK B',
        reason: 'Cuti tahunan',
      },
    ],
  };

  // Sebelum startDate -> scheduled, belum aktif
  assert.equal(getClassDelegationStatus(guruWithDelegation.classDelegations![0], '2026-11-24'), 'scheduled');
  assert.equal(isClassDelegationActiveOnDate(guruWithDelegation.classDelegations![0], '2026-11-24'), false);
  assert.deepEqual(resolveAssignedClassIds(guruWithDelegation, '2026-11-24'), ['cls_7a', 'cls_7b']);
  assert.equal(validateClassWriteAccess(guruWithDelegation, 'cls_8a', 'mencatat kasus', '2026-11-24').allowed, false);

  // Pada startDate, pertengahan rentang, dan tepat di endDate -> aktif
  for (const activeDate of ['2026-11-25', '2026-11-27', '2026-11-30']) {
    assert.equal(getClassDelegationStatus(guruWithDelegation.classDelegations![0], activeDate), 'active');
    assert.deepEqual(resolveAssignedClassIds(guruWithDelegation, activeDate), ['cls_7a', 'cls_7b', 'cls_8a']);
    assert.deepEqual(resolvePermanentClassIds(guruWithDelegation), ['cls_7a', 'cls_7b']);
    assert.equal(validateClassWriteAccess(guruWithDelegation, 'cls_8a', 'mencatat kasus', activeDate).allowed, true);

    const scopedActive = filterScopedCollectionData({
      user: guruWithDelegation,
      classes: sampleClasses,
      students: sampleStudents,
      attendance: sampleAttendance,
      cases: sampleCases,
      counselingLogs: sampleLogs,
      parentCalls: sampleCalls,
      monitoringNotes: sampleNotes,
      schedules: sampleSchedules,
      referenceDateISO: activeDate,
    });
    assert.deepEqual(scopedActive.students.map((s) => s.id), ['stu_1', 'stu_2', 'stu_3']);
    assert.deepEqual(scopedActive.cases.map((c) => c.id), ['case_1', 'case_3']);
  }

  // Tepat 1 hari setelah endDate -> otomatis berhenti/expired
  assert.equal(getClassDelegationStatus(guruWithDelegation.classDelegations![0], '2026-12-01'), 'expired');
  assert.deepEqual(resolveAssignedClassIds(guruWithDelegation, '2026-12-01'), ['cls_7a', 'cls_7b']);
  assert.equal(validateClassWriteAccess(guruWithDelegation, 'cls_8a', 'mencatat kasus', '2026-12-01').allowed, false);

  const scopedExpired = filterScopedCollectionData({
    user: guruWithDelegation,
    classes: sampleClasses,
    students: sampleStudents,
    attendance: sampleAttendance,
    cases: sampleCases,
    counselingLogs: sampleLogs,
    parentCalls: sampleCalls,
    monitoringNotes: sampleNotes,
    schedules: sampleSchedules,
    referenceDateISO: '2026-12-01',
  });
  assert.deepEqual(scopedExpired.students.map((s) => s.id), ['stu_1', 'stu_2']);
  assert.deepEqual(scopedExpired.cases.map((c) => c.id), ['case_1']);
});

test('effective class summary formats permanent + temporary delegation indicators cleanly', () => {
  const guruWithDelegation: UserAccount = {
    ...guruBkA,
    classDelegations: [
      {
        id: 'del_1',
        classIds: ['cls_8a'],
        startDate: '2026-11-25',
        endDate: '2026-11-30',
        fromUserName: 'Guru BK B',
        reason: 'Dinas luar',
      },
    ],
  };

  const summaryActive = resolveEffectiveClassAccessSummary(guruWithDelegation, sampleClasses, '2026-11-27');
  assert.equal(summaryActive.hasActiveDelegation, true);
  assert.deepEqual(summaryActive.permanentClassIds, ['cls_7a', 'cls_7b']);
  assert.deepEqual(summaryActive.delegatedClassIds, ['cls_8a']);
  assert.equal(
    summaryActive.summaryText,
    'Kelas Binaan: VII-A, VII-B + Delegasi Sementara: VIII-A s.d. 30 Nov 2026'
  );
  assert.equal(
    formatAssignedClassSummary(guruWithDelegation, sampleClasses, '2026-11-27'),
    'Kelas Binaan: VII-A, VII-B + Delegasi Sementara: VIII-A s.d. 30 Nov 2026'
  );

  // Setelah expired kembali normal ke kelas tetap
  assert.equal(formatAssignedClassSummary(guruWithDelegation, sampleClasses, '2026-12-01'), 'VII-A, VII-B');

  // Guru BK baru tanpa kelas tetap tetapi mendapat delegasi sementara
  const guruSubstituteOnly: UserAccount = {
    ...guruBkUnassigned,
    classDelegations: [
      {
        id: 'del_2',
        classIds: ['cls_8a'],
        startDate: '2026-11-25',
        endDate: '2026-11-30',
      },
    ],
  };
  assert.equal(hasNoAssignedClasses(guruSubstituteOnly, '2026-11-27'), false);
  assert.equal(hasNoAssignedClasses(guruSubstituteOnly, '2026-12-01'), true);
  assert.equal(
    formatAssignedClassSummary(guruSubstituteOnly, sampleClasses, '2026-11-27'),
    'Delegasi Sementara: VIII-A s.d. 30 Nov 2026'
  );
});

test('validateAndNormalizeClassDelegation validates date range and live account sync preserves permissions & delegations', () => {
  const invalidEmpty = validateAndNormalizeClassDelegation({
    classIds: [],
    startDate: '2026-11-25',
    endDate: '2026-11-30',
  });
  assert.equal(invalidEmpty.ok, false);

  const invalidRange = validateAndNormalizeClassDelegation({
    classIds: ['cls_8a'],
    startDate: '2026-11-30',
    endDate: '2026-11-25',
  });
  assert.equal(invalidRange.ok, false);

  const valid = validateAndNormalizeClassDelegation({
    classIds: ['cls_8a', ' cls_8a '],
    startDate: '2026-11-25',
    endDate: '2026-11-30',
    reason: '  Pendampingan lomba  ',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.delegation.classIds, ['cls_8a']);
    assert.equal(valid.delegation.reason, 'Pendampingan lomba');
  }

  assert.deepEqual(
    normalizeUserClassDelegations('Administrator', [
      { id: 'd1', classIds: ['cls_8a'], startDate: '2026-11-25', endDate: '2026-11-30' },
    ]),
    []
  );

  const synced = resolveLiveUserAccount(
    { ...guruBkA },
    [
      {
        ...guruBkA,
        permissions: { canManageOwnStudents: true, canExportAllReports: true },
        classDelegations: [
          { id: 'del_sync', classIds: ['cls_8a'], startDate: '2026-11-25', endDate: '2026-11-30' },
        ],
      },
    ]
  );
  assert.equal(synced?.permissions?.canManageOwnStudents, true);
  assert.equal(synced?.permissions?.canExportAllReports, true);
  assert.equal(synced?.classDelegations?.length, 1);

  assert.equal(GRANULAR_PERMISSION_OPTIONS.length, 4);
  assert.deepEqual(
    getActiveGranularPermissionOptions(synced).map((o) => o.key),
    ['canManageOwnStudents', 'canExportAllReports']
  );
  assert.deepEqual(getActiveGranularPermissionOptions(adminUser), []);
  assert.deepEqual(getActiveGranularPermissionOptions(waliKelasLegacy), []);
});
