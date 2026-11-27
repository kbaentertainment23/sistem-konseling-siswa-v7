import type { SchoolClass, UserAccount } from '../types/sibk';
import {
  formatAssignedClassSummary,
  hasFullClassAccess,
  resolveLiveUserAccount,
} from './classAccessLogic';

export function resolveCanonicalUserDocId(
  user: Pick<UserAccount, 'id' | 'uid'>
): string {
  if (user.id === 'usr_admin') return 'sys_admin';
  if (user.id === 'usr_guru') return 'sys_guru';
  return user.id || user.uid;
}

export function resolveCurrentUserPassword(
  user: Pick<UserAccount, 'id' | 'username' | 'password'>
): string {
  if (typeof user.password === 'string' && user.password.length > 0) {
    return user.password;
  }
  const uname = (user.username || '').trim().toLowerCase();
  if (user.id === 'usr_admin' || user.id === 'sys_admin' || uname === 'admin123') {
    return 'admin123';
  }
  if (user.id === 'usr_guru' || user.id === 'sys_guru' || uname === 'guru123') {
    return 'guru123';
  }
  return '';
}

export interface ValidateSelfProfileInput {
  currentUser: UserAccount;
  name: string;
  nip: string;
  email: string;
  changePassword?: boolean;
  oldPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}

export type ValidateSelfProfileResult =
  | {
      ok: true;
      targetId: string;
      updatedUser: UserAccount;
      passwordChanged: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export function validateSelfProfileUpdate(
  input: ValidateSelfProfileInput
): ValidateSelfProfileResult {
  const cleanName = input.name.trim();
  const cleanNip = input.nip.trim();
  const cleanEmail = input.email.trim().toLowerCase();

  if (!cleanName) {
    return { ok: false, error: 'Nama lengkap wajib diisi.' };
  }
  if (cleanName.length > 120) {
    return { ok: false, error: 'Nama lengkap maksimal 120 karakter.' };
  }
  if (cleanNip.length > 40) {
    return { ok: false, error: 'NIP / NUPTK maksimal 40 karakter.' };
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Format email tidak valid.' };
  }

  const existingPassword = resolveCurrentUserPassword(input.currentUser);
  const newPass = (input.newPassword || '').trim();
  const confirmPass = (input.confirmPassword || '').trim();
  const oldPass = input.oldPassword || '';
  const wantsPasswordChange = Boolean(input.changePassword || newPass || confirmPass);

  let finalPassword = input.currentUser.password ?? existingPassword;
  let passwordChanged = false;

  if (wantsPasswordChange) {
    if (existingPassword) {
      if (!oldPass) {
        return { ok: false, error: 'Masukkan password saat ini untuk verifikasi.' };
      }
      if (oldPass !== existingPassword) {
        return { ok: false, error: 'Password saat ini tidak sesuai.' };
      }
    }
    if (newPass.length < 4) {
      return { ok: false, error: 'Password baru minimal 4 karakter.' };
    }
    if (newPass !== confirmPass) {
      return { ok: false, error: 'Konfirmasi password baru tidak cocok.' };
    }
    finalPassword = newPass;
    passwordChanged = true;
  }

  const targetId = resolveCanonicalUserDocId(input.currentUser);
  const updatedUser: UserAccount = {
    ...input.currentUser,
    id: targetId,
    uid: input.currentUser.uid === 'usr_admin'
      ? 'sys_admin'
      : input.currentUser.uid === 'usr_guru'
        ? 'sys_guru'
        : input.currentUser.uid || targetId,
    name: cleanName,
    nip: cleanNip,
    email: cleanEmail || input.currentUser.email || '',
    ...(finalPassword ? { password: finalPassword } : {}),
  };

  return {
    ok: true,
    targetId,
    updatedUser,
    passwordChanged,
  };
}

export function canPreviewUserAccount(
  viewer: Pick<UserAccount, 'id' | 'role'> | null | undefined,
  target: Pick<UserAccount, 'id' | 'role' | 'active'> | null | undefined
): boolean {
  if (!viewer || !hasFullClassAccess(viewer)) return false;
  if (!target) return false;
  if (target.active === false) return false;
  if (target.role === 'Administrator') return false;
  if (target.id === viewer.id) return false;
  return true;
}

export interface EffectiveSessionResolution {
  realUser: UserAccount | null;
  activeUser: UserAccount | null;
  previewUser: UserAccount | null;
  isPreviewMode: boolean;
  previewClassSummary: string;
  previewBannerLabel: string;
}

export function resolveEffectiveSessionState(params: {
  sessionUser: UserAccount | null;
  previewTarget: UserAccount | null;
  remoteUsers: UserAccount[];
  classes: SchoolClass[];
}): EffectiveSessionResolution {
  const realUser = resolveLiveUserAccount(params.sessionUser, params.remoteUsers);

  if (!realUser || !hasFullClassAccess(realUser) || !params.previewTarget) {
    return {
      realUser,
      activeUser: realUser,
      previewUser: null,
      isPreviewMode: false,
      previewClassSummary: '',
      previewBannerLabel: '',
    };
  }

  const livePreview = resolveLiveUserAccount(params.previewTarget, params.remoteUsers);
  if (!canPreviewUserAccount(realUser, livePreview) || !livePreview) {
    return {
      realUser,
      activeUser: realUser,
      previewUser: null,
      isPreviewMode: false,
      previewClassSummary: '',
      previewBannerLabel: '',
    };
  }

  const previewClassSummary = formatAssignedClassSummary(livePreview, params.classes);
  return {
    realUser,
    activeUser: livePreview,
    previewUser: livePreview,
    isPreviewMode: true,
    previewClassSummary,
    previewBannerLabel: `${livePreview.name} (${previewClassSummary})`,
  };
}

export function filterUserAccounts(
  users: UserAccount[],
  query: string
): UserAccount[] {
  const q = query.trim().toLowerCase();
  if (!q) return users;
  return users.filter((u) => {
    const haystacks = [u.name, u.username, u.email, u.role, u.nip];
    return haystacks.some((val) => (val || '').toLowerCase().includes(q));
  });
}
