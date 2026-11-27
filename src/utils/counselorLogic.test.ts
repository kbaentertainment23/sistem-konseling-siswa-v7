import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  BKSchedule,
  CounselingLog,
  SchoolClass,
  Student,
  StudentCase,
  UserAccount,
} from '../types/sibk';
import {
  buildMergedCounselorOptions,
  computeGuruBkWorkloadSummaries,
  filterSchedulesForGuruBkSupervision,
  resolveCounselorUserId,
  resolveDisplayCounselorName,
  resolveSupervisionGuruBkFilter,
} from './counselorLogic';

const sampleUsers: UserAccount[] = [
  {
    id: 'sys_admin',
    uid: 'sys_admin',
    email: 'admin@sibk.local',
    username: 'admin123',
    name: 'Drs. Admin Utama',
    role: 'Administrator',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'usr_bk_a',
    uid: 'usr_bk_a',
    email: 'sari@sekolah.sch.id',
    username: 'sari_bk',
    name: 'Sari Dewi, S.Pd.',
    nip: '198801012015012001',
    role: 'Guru BK',
    assignedClassIds: ['cls_7a', 'cls_7b'],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'usr_bk_b',
    uid: 'usr_bk_b',
    email: 'budi@sekolah.sch.id',
    username: 'budi_bk',
    name: 'Budi Hartono, S.Pd.',
    role: 'Guru BK',
    assignedClassIds: ['cls_8a'],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'usr_bk_empty',
    uid: 'usr_bk_empty',
    email: 'rina@sekolah.sch.id',
    username: 'rina_bk',
    name: 'Rina Kusuma, S.Psi.',
    role: 'Guru BK',
    assignedClassIds: [],
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'usr_bk_inactive',
    uid: 'usr_bk_inactive',
    email: 'nonaktif@sekolah.sch.id',
    username: 'nonaktif',
    name: 'Guru Pensiun',
    role: 'Guru BK',
    assignedClassIds: ['cls_7a'],
    active: false,
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'usr_wk_7a',
    uid: 'usr_wk_7a',
    email: 'wk@sekolah.sch.id',
    username: 'wk7a',
    name: 'Wali Kelas VII-A',
    role: 'Wali Kelas',
    assignedClassId: 'cls_7a',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  },
];

const sampleClasses: SchoolClass[] = [
  { id: 'cls_7a', name: 'VII-A', level: 'VII', homeroomTeacher: 'Pak A', academicYear: '2026/2027' },
  { id: 'cls_7b', name: 'VII-B', level: 'VII', homeroomTeacher: 'Ibu B', academicYear: '2026/2027' },
  { id: 'cls_8a', name: 'VIII-A', level: 'VIII', homeroomTeacher: 'Ibu C', academicYear: '2026/2027' },
  { id: 'cls_arch', name: 'IX-A (Arsip)', level: 'IX', homeroomTeacher: 'Pak D', academicYear: '2025/2026', archived: true },
];

const sampleStudents: Student[] = [
  {
    id: 'stu_1',
    nis: '1001',
    nisn: '001',
    fullName: 'Andi',
    gender: 'Laki-laki',
    birthPlace: 'Denpasar',
    birthDate: '2013-01-01',
    classId: 'cls_7a',
    className: 'VII-A',
    address: '',
    studentPhone: '',
    fatherName: '',
    motherName: '',
    parentPhone: '',
    entryYear: '2026',
    status: 'Aktif',
    monitoringStatus: 'Normal',
    caseCount: 2,
    academicYear: '2026/2027',
  },
  {
    id: 'stu_2',
    nis: '1002',
    nisn: '002',
    fullName: 'Bunga',
    gender: 'Perempuan',
    birthPlace: 'Denpasar',
    birthDate: '2013-02-02',
    classId: 'cls_7b',
    className: 'VII-B',
    address: '',
    studentPhone: '',
    fatherName: '',
    motherName: '',
    parentPhone: '',
    entryYear: '2026',
    status: 'Aktif',
    monitoringStatus: 'Dalam Pemantauan',
    caseCount: 1,
    academicYear: '2026/2027',
  },
  {
    id: 'stu_3',
    nis: '1003',
    nisn: '003',
    fullName: 'Candra',
    gender: 'Laki-laki',
    birthPlace: 'Badung',
    birthDate: '2012-03-03',
    classId: 'cls_8a',
    className: 'VIII-A',
    address: '',
    studentPhone: '',
    fatherName: '',
    motherName: '',
    parentPhone: '',
    entryYear: '2025',
    status: 'Pindah',
    monitoringStatus: 'Normal',
    caseCount: 0,
    academicYear: '2026/2027',
  },
  {
    id: 'stu_4',
    nis: '1004',
    nisn: '004',
    fullName: 'Dina',
    gender: 'Perempuan',
    birthPlace: 'Badung',
    birthDate: '2012-04-04',
    classId: 'cls_8a',
    className: 'VIII-A',
    address: '',
    studentPhone: '',
    fatherName: '',
    motherName: '',
    parentPhone: '',
    entryYear: '2025',
    status: 'Aktif',
    monitoringStatus: 'Normal',
    caseCount: 1,
    academicYear: '2026/2027',
  },
];

const sampleCases: StudentCase[] = [
  {
    id: 'c1',
    studentId: 'stu_1',
    studentName: 'Andi',
    nis: '1001',
    classId: 'cls_7a',
    className: 'VII-A',
    caseNumber: 1,
    date: '2026-11-10',
    dayName: 'Selasa',
    category: 'Disiplin',
    description: 'Kasus 1',
    reporter: 'Guru',
    initialAction: 'Tegur',
    counselorName: 'Sari Dewi, S.Pd.',
    counselorUserId: 'usr_bk_a',
    status: 'Sedang ditangani',
    academicYear: '2026/2027',
  },
  {
    id: 'c2',
    studentId: 'stu_2',
    studentName: 'Bunga',
    nis: '1002',
    classId: 'cls_7b',
    className: 'VII-B',
    caseNumber: 1,
    date: '2026-11-12',
    dayName: 'Kamis',
    category: 'Sosial',
    description: 'Kasus 2',
    reporter: 'Guru',
    initialAction: 'Konseling',
    counselorName: 'Sari Dewi, S.Pd.',
    status: 'Selesai',
    academicYear: '2026/2027',
  },
  {
    id: 'c3',
    studentId: 'stu_4',
    studentName: 'Dina',
    nis: '1004',
    classId: 'cls_8a',
    className: 'VIII-A',
    caseNumber: 1,
    date: '2026-11-15',
    dayName: 'Minggu',
    category: 'Akademik',
    description: 'Kasus 3',
    reporter: 'Wali Kelas',
    initialAction: 'Koordinasi',
    counselorName: 'Budi Hartono, S.Pd.',
    status: 'Dalam pemantauan',
    academicYear: '2026/2027',
  },
];

const sampleLogs: CounselingLog[] = [
  {
    id: 'l1',
    caseId: 'c1',
    studentId: 'stu_1',
    date: '2026-11-11',
    counselorName: 'Sari Dewi, S.Pd.',
    counselorUserId: 'usr_bk_a',
    topic: 'T1',
    result: 'R1',
    solution: 'S1',
    studentCommitment: 'K1',
    followUpPlan: 'F1',
    nextEvaluationDate: '2026-11-20',
    progressStatus: 'Sedang ditangani',
  },
  {
    id: 'l2',
    caseId: 'c2',
    studentId: 'stu_2',
    date: '2026-11-13',
    counselorName: 'Sari Dewi, S.Pd.',
    topic: 'T2',
    result: 'R2',
    solution: 'S2',
    studentCommitment: 'K2',
    followUpPlan: 'F2',
    nextEvaluationDate: '',
    progressStatus: 'Selesai',
  },
  {
    id: 'l3',
    caseId: 'c3',
    studentId: 'stu_4',
    date: '2026-11-16',
    counselorName: 'Budi Hartono, S.Pd.',
    topic: 'T3',
    result: 'R3',
    solution: 'S3',
    studentCommitment: 'K3',
    followUpPlan: 'F3',
    nextEvaluationDate: '',
    progressStatus: 'Dalam pemantauan',
  },
];

test('buildMergedCounselorOptions merges active Guru BK & Admin accounts with custom counselors without duplicates', () => {
  const merged = buildMergedCounselorOptions({
    users: sampleUsers,
    customCounselors: [
      '  sari dewi, s.pd. ',
      'Konselor Tamu, M.Psi.',
      'Drs. Admin Utama',
      '',
    ],
  });

  assert.deepEqual(merged, [
    'Sari Dewi, S.Pd.',
    'Budi Hartono, S.Pd.',
    'Rina Kusuma, S.Psi.',
    'Drs. Admin Utama',
    'Konselor Tamu, M.Psi.',
  ]);
  assert.equal(merged.includes('Guru Pensiun'), false);
  assert.equal(merged.includes('Wali Kelas VII-A'), false);
});

test('resolveCounselorUserId and resolveDisplayCounselorName map and resolve linked Guru BK accounts', () => {
  const resolvedA = resolveCounselorUserId({
    counselorName: 'sari dewi, s.pd.',
    users: sampleUsers,
    currentUser: sampleUsers[0],
  });
  assert.equal(resolvedA, 'usr_bk_a');

  const resolvedCustom = resolveCounselorUserId({
    counselorName: 'Konselor Tamu',
    users: sampleUsers,
    currentUser: sampleUsers[0],
  });
  assert.equal(resolvedCustom, undefined);

  const bootstrapGuru: UserAccount = {
    id: 'usr_guru',
    uid: 'usr_guru',
    email: 'gurubk@sekolah.sch.id',
    username: 'guru123',
    name: 'Guru BK',
    role: 'Guru BK',
    active: true,
    createdAt: '2026-01-01T00:00:00Z',
  };
  assert.equal(
    resolveCounselorUserId({
      counselorName: 'Guru BK',
      users: [],
      currentUser: bootstrapGuru,
    }),
    'sys_guru'
  );

  // If Sari updates her profile name, linked counselorUserId still shows updated name
  const renamedUsers = sampleUsers.map((u) =>
    u.id === 'usr_bk_a' ? { ...u, name: 'Sari Dewi, M.Pd.' } : u
  );
  assert.equal(
    resolveDisplayCounselorName({
      counselorName: 'Sari Dewi, S.Pd.',
      counselorUserId: 'usr_bk_a',
      users: renamedUsers,
    }),
    'Sari Dewi, M.Pd.'
  );
});

test('computeGuruBkWorkloadSummaries aggregates active classes, students, active cases, and counseling sessions per Guru BK', () => {
  const summaries = computeGuruBkWorkloadSummaries({
    users: sampleUsers,
    classes: sampleClasses,
    students: sampleStudents,
    cases: sampleCases,
    counselingLogs: sampleLogs,
  });

  // 3 active Guru BK accounts (excludes inactive, Admin, Wali Kelas), sorted alphabetically
  assert.deepEqual(
    summaries.map((s) => s.user.name),
    ['Budi Hartono, S.Pd.', 'Rina Kusuma, S.Psi.', 'Sari Dewi, S.Pd.']
  );

  const budi = summaries[0];
  assert.equal(budi.classCount, 1);
  assert.equal(budi.assignedClassNamesLabel, 'VIII-A');
  assert.equal(budi.activeStudentCount, 1); // stu_3 is Pindah, stu_4 is Aktif
  assert.equal(budi.activeCaseCount, 1);
  assert.equal(budi.counselingSessionCount, 1);
  assert.equal(budi.hasNoClasses, false);

  const rina = summaries[1];
  assert.equal(rina.classCount, 0);
  assert.equal(rina.hasNoClasses, true);
  assert.equal(rina.activeStudentCount, 0);
  assert.equal(rina.activeCaseCount, 0);
  assert.equal(rina.counselingSessionCount, 0);

  const sari = summaries[2];
  assert.equal(sari.classCount, 2);
  assert.equal(sari.assignedClassNamesLabel, 'VII-A, VII-B');
  assert.equal(sari.activeStudentCount, 2);
  assert.equal(sari.activeCaseCount, 1); // c1 open, c2 Selesai
  assert.equal(sari.totalCaseCount, 2);
  assert.equal(sari.counselingSessionCount, 2);
});

test('resolveSupervisionGuruBkFilter and filterSchedulesForGuruBkSupervision scope Admin reports properly', () => {
  const nonAdminRes = resolveSupervisionGuruBkFilter({
    guruBkFilter: 'usr_bk_a',
    users: sampleUsers,
    currentUser: sampleUsers[1],
  });
  assert.equal(nonAdminRes.selectedGuruBk, null);
  assert.equal(nonAdminRes.allowedClassIds, null);

  const adminRes = resolveSupervisionGuruBkFilter({
    guruBkFilter: 'usr_bk_a',
    users: sampleUsers,
    currentUser: sampleUsers[0],
  });
  assert.equal(adminRes.selectedGuruBk?.id, 'usr_bk_a');
  assert.deepEqual(Array.from(adminRes.allowedClassIds || []), ['cls_7a', 'cls_7b']);

  const schedules: BKSchedule[] = [
    {
      id: 'sch_s1',
      title: 'Konseling Andi',
      type: 'Konseling Siswa',
      date: '2026-11-28',
      time: '09:00',
      studentId: 'stu_1',
      studentName: 'Andi',
      notes: '',
      completed: false,
    },
    {
      id: 'sch_s4',
      title: 'Konseling Dina',
      type: 'Konseling Siswa',
      date: '2026-11-28',
      time: '10:00',
      studentId: 'stu_4',
      studentName: 'Dina',
      notes: '',
      completed: false,
    },
    {
      id: 'sch_priv_a',
      title: 'Catatan Pribadi Sari',
      type: 'Kegiatan BK',
      date: '2026-11-29',
      time: '08:00',
      notes: '',
      completed: false,
      visibility: 'pribadi',
      createdByUserId: 'usr_bk_a',
    },
    {
      id: 'sch_priv_b',
      title: 'Catatan Pribadi Budi',
      type: 'Kegiatan BK',
      date: '2026-11-29',
      time: '09:00',
      notes: '',
      completed: false,
      visibility: 'pribadi',
      createdByUserId: 'usr_bk_b',
    },
    {
      id: 'sch_team',
      title: 'Rapat Tim BK',
      type: 'Kegiatan BK',
      date: '2026-11-30',
      time: '13:00',
      notes: '',
      completed: false,
      visibility: 'tim_bk',
      createdByUserId: 'sys_admin',
    },
  ];

  const scopedForSari = filterSchedulesForGuruBkSupervision({
    schedules,
    selectedGuruBk: adminRes.selectedGuruBk,
    students: sampleStudents,
    classFilterMatch: (cid) => Boolean(cid && adminRes.allowedClassIds?.has(cid)),
  });

  assert.deepEqual(
    scopedForSari.map((s) => s.id),
    ['sch_s1', 'sch_priv_a', 'sch_team']
  );
});
