import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useSibk } from '../context/SibkContext';
import { formatAssignedClassSummary } from '../utils/classAccessLogic';
import { resolveCurrentUserPassword } from '../utils/profileAndPreviewLogic';
import { useModalDismiss } from '../utils/useModalDismiss';
import { useModalScrollLock } from '../utils/useModalScrollLock';

interface ProfileSecurityModalProps {
  open: boolean;
  onClose: () => void;
}

export const ProfileSecurityModal: React.FC<ProfileSecurityModalProps> = ({
  open,
  onClose,
}) => {
  const { realCurrentUser, classes, updateOwnProfile, isPreviewMode } = useSibk();

  const [name, setName] = useState('');
  const [nip, setNip] = useState('');
  const [email, setEmail] = useState('');
  const [changePassword, setChangePassword] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useModalScrollLock(open);
  const backdropProps = useModalDismiss({
    open,
    onClose,
    disabled: saving,
  });

  const activeUserId = realCurrentUser?.id || '';
  const initialName = realCurrentUser?.name || '';
  const initialNip = realCurrentUser?.nip || '';
  const initialEmail = realCurrentUser?.email || '';

  useEffect(() => {
    if (!open || !activeUserId) return;
    setName(initialName);
    setNip(initialNip);
    setEmail(initialEmail);
    setChangePassword(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowOldPw(false);
    setShowNewPw(false);
    setShowConfirmPw(false);
    setFeedback(null);
    // Intentionally only initialize when modal opens or active user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeUserId]);

  const classScopeSummary = useMemo(
    () => formatAssignedClassSummary(realCurrentUser, classes),
    [realCurrentUser, classes]
  );

  const hasExistingLocalPassword = useMemo(
    () => Boolean(realCurrentUser && resolveCurrentUserPassword(realCurrentUser)),
    [realCurrentUser]
  );

  if (!open || !realCurrentUser) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const res = await updateOwnProfile({
        name,
        nip,
        email,
        changePassword,
        oldPassword,
        newPassword,
        confirmPassword,
      });
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: res.error || 'Gagal menyimpan pembaruan profil.',
        });
        return;
      }
      setFeedback({
        type: 'success',
        text: res.passwordChanged
          ? 'Profil dan password akun Anda berhasil diperbarui.'
          : 'Profil akun Anda berhasil diperbarui.',
      });
      if (res.passwordChanged) {
        setChangePassword(false);
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto no-print"
      {...backdropProps}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-security-modal-title"
        className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1E3A5F]/10 text-[#1E3A5F] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="profile-security-modal-title"
                className="text-lg font-bold text-slate-900 truncate"
              >
                Profil &amp; Keamanan Saya
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Kelola identitas cetak laporan, NIP/NUPTK, email, dan password akun Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup profil saya"
            title="Keluar"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-sm">
          {/* Account Summary Strip */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded bg-[#1E3A5F] text-white">
                <ShieldCheck className="w-3.5 h-3.5" />
                {realCurrentUser.role}
              </span>
              {realCurrentUser.username && (
                <span className="text-xs font-mono font-semibold text-slate-600">
                  @{realCurrentUser.username}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600">
              Cakupan Kelas:{' '}
              <span className="font-semibold text-slate-800">{classScopeSummary}</span>
            </div>
          </div>

          {isPreviewMode && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900"
            >
              Anda sedang berada di Mode Pratinjau. Kembali ke Mode Admin terlebih dahulu untuk
              menyimpan perubahan profil Anda.
            </div>
          )}

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`p-3 rounded-lg border flex items-start gap-2 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {feedback.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div>
            <label htmlFor="self-profile-name" className="block font-medium text-slate-700 mb-1">
              Nama Lengkap &amp; Gelar *
            </label>
            <input
              id="self-profile-name"
              required
              maxLength={120}
              placeholder="Contoh: Dra. Ni Luh Sari, M.Pd."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
            />
            <p className="text-xs text-slate-500 mt-1">
              Digunakan otomatis pada blok tanda tangan cetak laporan, PDF, dan surat panggilan.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="self-profile-nip" className="block font-medium text-slate-700 mb-1">
                NIP / NUPTK
              </label>
              <input
                id="self-profile-nip"
                maxLength={40}
                placeholder="198901012015032001"
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-sky-600"
              />
            </div>

            <div>
              <label htmlFor="self-profile-email" className="block font-medium text-slate-700 mb-1">
                Email
              </label>
              <input
                id="self-profile-email"
                type="email"
                maxLength={150}
                placeholder="nama@sekolah.sch.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          {/* Password Change Disclosure */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-800 font-semibold">
                <KeyRound className="w-4 h-4 text-[#1E3A5F]" />
                <span>Keamanan Password</span>
              </div>
              <button
                type="button"
                aria-expanded={changePassword}
                onClick={() => {
                  setChangePassword((prev) => !prev);
                  setOldPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors"
              >
                {changePassword ? 'Batal Ganti Password' : 'Ganti Password'}
              </button>
            </div>

            {changePassword && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                {hasExistingLocalPassword ? (
                  <div>
                    <label
                      htmlFor="self-profile-old-pw"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Password Saat Ini *
                    </label>
                    <div className="relative">
                      <input
                        id="self-profile-old-pw"
                        type={showOldPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        placeholder="Masukkan password saat ini"
                        value={oldPassword}
                        onChange={(e) => setOldPassword(e.target.value)}
                        className="w-full pl-3 pr-9 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                      />
                      <button
                        type="button"
                        aria-label={showOldPw ? 'Sembunyikan password lama' : 'Tampilkan password lama'}
                        onClick={() => setShowOldPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showOldPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Akun ini belum memiliki password login lokal. Isi password baru di bawah jika
                    ingin mengaktifkan login dengan username/password.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="self-profile-new-pw"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Password Baru *
                    </label>
                    <div className="relative">
                      <input
                        id="self-profile-new-pw"
                        type={showNewPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={4}
                        placeholder="Minimal 4 karakter"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full pl-3 pr-9 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                      />
                      <button
                        type="button"
                        aria-label={showNewPw ? 'Sembunyikan password baru' : 'Tampilkan password baru'}
                        onClick={() => setShowNewPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="self-profile-confirm-pw"
                      className="block font-medium text-slate-700 mb-1"
                    >
                      Konfirmasi Password *
                    </label>
                    <div className="relative">
                      <input
                        id="self-profile-confirm-pw"
                        type={showConfirmPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={4}
                        placeholder="Ulangi password baru"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full pl-3 pr-9 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                      />
                      <button
                        type="button"
                        aria-label={
                          showConfirmPw ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'
                        }
                        onClick={() => setShowConfirmPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showConfirmPw ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving || isPreviewMode}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] hover:bg-[#162C49] rounded-lg disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
