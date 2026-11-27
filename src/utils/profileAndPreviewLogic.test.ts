import test from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolClass, UserAccount } from '../types/sibk';
import {
  canPreviewUserAccount,
  resolveCanonicalUserDocId,
  resolveCurrentUserPassword,
  resolveEffectiveSessionState,
  validateSelfProfileUpdate,
} from './profileAndPreviewLogic';

const ADMIN_USER: UserAccount = {
  id: 'usr_admin',
  uid: 'usr_admin',
  email: 'admin@sekolah.sch.id',
  username: 'admin123',
  name: 'Administrator SIBK',
  role: 'Administrator',
  assignedClassId: '',
  assignedClassIds: [],
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const GURU_USER: UserAccount = {
  id: 'usr_guru_1',
  uid: 'usr_guru_1',
  email: 'sari@sekolah.sch.id',
  username: 'guru_sari',
  password: 'secret123',
  name: 'Ni Luh Sari, S.Pd.',
  nip: '198901012015032001',
  role: 'Guru BK',
  assignedClassId: 'c7a',
  assignedClassIds: ['c7a', 'c7b'],
  active: true,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const SAMPLE_CLASSES: SchoolClass[] = [
  { id: 'c7a', name: 'VII-A', level: 'VII', homeroomTeacher: 'Wali A', academicYear: '2026/2027' },
  { id: 'c7b', name: 'VII-B', level: 'VII', homeroomTeacher: 'Wali B', academicYear: '2026/2027' },
  { id: 'c8a', name: 'VIII-A', level: 'VIII', homeroomTeacher: 'Wali C', academicYear: '2026/2027' },
];

test('resolveCanonicalUserDocId maps bootstrap session IDs to persistent Firestore doc IDs', () => {
  assert.equal(resolveCanonicalUserDocId(ADMIN_USER), 'sys_admin');
  assert.equal(
    resolveCanonicalUserDocId({ id: 'usr_guru', uid: 'usr_guru' }),
    'sys_guru'
  );
  assert.equal(resolveCanonicalUserDocId(GURU_USER), 'usr_guru_1');
});

test('resolveCurrentUserPassword resolves bootstrap defaults when password property is omitted', () => {
  assert.equal(resolveCurrentUserPassword(ADMIN_USER), 'admin123');
  assert.equal(
    resolveCurrentUserPassword({ id: 'usr_guru', username: 'guru123' }),
    'guru123'
  );
  assert.equal(resolveCurrentUserPassword(GURU_USER), 'secret123');
});

test('validateSelfProfileUpdate updates name, NIP, email while preserving role & assigned classes', () => {
  const res = validateSelfProfileUpdate({
    currentUser: GURU_USER,
    name: '  Dra. Ni Luh Sari, M.Pd.  ',
    nip: ' 198901012015032001 ',
    email: ' SARI.NEW@SEKOLAH.SCH.ID ',
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.passwordChanged, false);
  assert.equal(res.updatedUser.name, 'Dra. Ni Luh Sari, M.Pd.');
  assert.equal(res.updatedUser.nip, '198901012015032001');
  assert.equal(res.updatedUser.email, 'sari.new@sekolah.sch.id');
  assert.equal(res.updatedUser.role, 'Guru BK');
  assert.deepEqual(res.updatedUser.assignedClassIds, ['c7a', 'c7b']);
});

test('validateSelfProfileUpdate verifies old password before allowing password change', () => {
  const wrongOld = validateSelfProfileUpdate({
    currentUser: GURU_USER,
    name: GURU_USER.name,
    nip: GURU_USER.nip || '',
    email: GURU_USER.email,
    changePassword: true,
    oldPassword: 'wrong',
    newPassword: 'newpass123',
    confirmPassword: 'newpass123',
  });
  assert.equal(wrongOld.ok, false);
  if (!wrongOld.ok) assert.match(wrongOld.error, /Password saat ini tidak sesuai/i);

  const mismatch = validateSelfProfileUpdate({
    currentUser: GURU_USER,
    name: GURU_USER.name,
    nip: GURU_USER.nip || '',
    email: GURU_USER.email,
    changePassword: true,
    oldPassword: 'secret123',
    newPassword: 'newpass123',
    confirmPassword: 'other',
  });
  assert.equal(mismatch.ok, false);

  const success = validateSelfProfileUpdate({
    currentUser: GURU_USER,
    name: GURU_USER.name,
    nip: '198901012015032099',
    email: GURU_USER.email,
    changePassword: true,
    oldPassword: 'secret123',
    newPassword: 'newpass123',
    confirmPassword: 'newpass123',
  });
  assert.equal(success.ok, true);
  if (success.ok) {
    assert.equal(success.passwordChanged, true);
    assert.equal(success.updatedUser.password, 'newpass123');
    assert.equal(success.updatedUser.nip, '198901012015032099');
  }
});

test('canPreviewUserAccount permits only active non-Admin targets viewed by an Administrator', () => {
  assert.equal(canPreviewUserAccount(ADMIN_USER, GURU_USER), true);
  assert.equal(canPreviewUserAccount(GURU_USER, { ...GURU_USER, id: 'other' }), false);
  assert.equal(canPreviewUserAccount(ADMIN_USER, ADMIN_USER), false);
  assert.equal(canPreviewUserAccount(ADMIN_USER, { ...GURU_USER, active: false }), false);
  assert.equal(canPreviewUserAccount(ADMIN_USER, { ...GURU_USER, role: 'Wali Kelas' }), true);
});

test('resolveEffectiveSessionState preserves real Admin session while scoping activeUser & banner label', () => {
  const res = resolveEffectiveSessionState({
    sessionUser: ADMIN_USER,
    previewTarget: GURU_USER,
    remoteUsers: [GURU_USER],
    classes: SAMPLE_CLASSES,
  });

  assert.equal(res.isPreviewMode, true);
  assert.equal(res.realUser?.role, 'Administrator');
  assert.equal(res.activeUser?.id, GURU_USER.id);
  assert.equal(res.activeUser?.role, 'Guru BK');
  assert.equal(res.previewClassSummary, 'VII-A, VII-B');
  assert.equal(res.previewBannerLabel, 'Ni Luh Sari, S.Pd. (VII-A, VII-B)');
});

test('resolveEffectiveSessionState refuses preview if non-admin or previewTarget is cleared', () => {
  const nonAdminRes = resolveEffectiveSessionState({
    sessionUser: GURU_USER,
    previewTarget: { ...GURU_USER, id: 'other' },
    remoteUsers: [GURU_USER],
    classes: SAMPLE_CLASSES,
  });
  assert.equal(nonAdminRes.isPreviewMode, false);
  assert.equal(nonAdminRes.activeUser?.id, GURU_USER.id);
});

test('filterUserAccounts filters by name, username, role, or email case-insensitively', async () => {
  const { filterUserAccounts } = await import('./profileAndPreviewLogic');
  const list: UserAccount[] = [
    ADMIN_USER,
    GURU_USER,
    {
      ...GURU_USER,
      id: 'usr_wali_1',
      name: 'Wali Kelas 7A',
      username: 'wali7a',
      email: 'wali7a@sekolah.sch.id',
      role: 'Wali Kelas',
    },
  ];
  assert.equal(filterUserAccounts(list, '').length, 3);
  assert.deepEqual(
    filterUserAccounts(list, 'guru_sari').map((u) => u.id),
    ['usr_guru_1']
  );
  assert.deepEqual(
    filterUserAccounts(list, 'wali kelas').map((u) => u.id),
    ['usr_wali_1']
  );
  assert.deepEqual(
    filterUserAccounts(list, 'SARI').map((u) => u.id),
    ['usr_guru_1']
  );
});
