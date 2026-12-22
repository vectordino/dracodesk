import React, { useMemo, useState } from 'react';
import { t } from '../../../../shared/i18n';
import PasswordRequirements from '../../../../shared/PasswordRequirements';
import { buildPasswordPolicyHint, buildPasswordRequirements, isPasswordValid } from '../../../../shared/passwordPolicy';
import type { ProfileHookResult, AddressForm } from '../../../hooks';
import { useLocations, usePasswordPolicy } from '../../../hooks';
import { Edit2, Lock, KeyRound, LogOut, AlertTriangle, CheckCircle2, RefreshCw, Trash2, User, Mail, Phone, Shield } from 'lucide-react';
import { Modal } from '../components/Modal';
import DeleteAccountModal from '../components/DeleteAccountModal';

type ProfileTabProps = {
  token: string;
  base: string;
  profile: ProfileHookResult;
};

class PasswordRequirementsBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    // Gracefully catch rendering errors to prevent white-screen crashes
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export default function ProfileTab({ token, base, profile }: ProfileTabProps) {
  const { profileData, setProfileData, updateProfile, addressForm, saveShipping, changePassword, logout, loading, requestDeletion } = profile;
  const locations = useLocations(base, token);

  const profileLoading = loading && !profileData.name && !profileData.email && !profileData.phone;

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profileData.name);
  const [savingName, setSavingName] = useState(false);
  const [nameNotice, setNameNotice] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const passwordPolicy = usePasswordPolicy(base);
  const passwordRequirements = useMemo(
    () => buildPasswordRequirements(newPassword, confirmPassword, passwordPolicy, { includeMatch: true }),
    [newPassword, confirmPassword, passwordPolicy],
  );
  const passwordPolicyHint = useMemo(() => buildPasswordPolicyHint(passwordPolicy), [passwordPolicy]);

  const mapPasswordError = (code?: string) => {
    if (code === 'weak_password') return passwordPolicyHint;
    if (code === 'invalid_old_password') return t('auth.error.invalidOldPassword', 'The current password you entered is incorrect.');
    return t('profile.passwordError', 'Unable to change password');
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      setLoggingOut(false);
    }
  };

  const handleRequestDeletion = async (password: string) => {
    const res = await requestDeletion(password);
    if (res.ok) {
      setIsDeleteModalOpen(false);
      localStorage.removeItem('dracodesk_token');
      localStorage.removeItem('dracodesk_google_auth');
      window.location.reload();
    }
    return res;
  };

  const handleSaveName = async () => {
    setSavingName(true);
    setNameError(null);
    setNameNotice(null);
    const res = await updateProfile({ name: nameDraft.trim() });
    setSavingName(false);
    if (res.ok) {
      setProfileData((prev) => ({ ...prev, name: nameDraft.trim() }));
      setIsEditingName(false);
      setNameNotice(t('profile.nameSaved', 'Name saved successfully'));
      setTimeout(() => setNameNotice(null), 3000);
    } else {
      setNameError(res.error || t('profile.saveError', 'Unable to save'));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError(t('profile.allFieldsRequired', 'Please fill in all password fields'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t('profile.passwordMismatch', 'Passwords do not match'));
      return;
    }
    if (!isPasswordValid(newPassword, passwordPolicy)) {
      setPasswordError(passwordPolicyHint);
      return;
    }
    setSavingPassword(true);
    const res = await changePassword(currentPassword, newPassword);
    setSavingPassword(false);
    if (res.ok) {
      setPasswordSuccess(true);
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordSuccess(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }, 1500);
    } else {
      setPasswordError(mapPasswordError(res.error));
    }
  };

  if (profileLoading) {
    return (
      <div className="dd-max-w-4xl dd-mx-auto dd-flex dd-flex-col dd-items-center dd-justify-center dd-py-24 dd-gap-4">
        <RefreshCw className="dd-w-8 dd-h-8 dd-animate-spin dd-text-slate-400" />
        <p className="dd-text-sm dd-font-bold dd-text-slate-500">{t('profile.loading', 'Loading profile...')}</p>
      </div>
    );
  }

  return (
    <div className="dd-w-full dd-flex-1 dd-min-h-0 dd-max-w-4xl dd-mx-auto dd-flex dd-flex-col dd-gap-6 dd-overflow-y-auto dd-overscroll-contain dd-pb-10">
      {/* Clean Page Header */}
      <div className="dd-flex dd-items-center dd-justify-between dd-shrink-0 dd-border-b dd-border-slate-200/80 dd-pb-5">
        <div className="dd-flex dd-items-center dd-gap-3.5">
          <div className="dd-w-11 dd-h-11 dd-rounded-2xl dd-bg-slate-900 dd-text-white dd-flex dd-items-center dd-justify-center dd-shadow-sm dd-shrink-0">
            <User className="dd-w-5 dd-h-5" />
          </div>
          <div>
            <h1 className="dd-text-2xl dd-font-black dd-text-slate-900 dd-tracking-tight">
              {t('common.profile', 'My Profile')}
            </h1>
            <p className="dd-text-xs dd-font-medium dd-text-slate-500 dd-mt-0.5">
              {t('profile.securityDesc', 'Manage your personal details and contact information.')}
            </p>
          </div>
        </div>
      </div>

      {nameNotice && (
        <div className="dd-bg-emerald-50 dd-border dd-border-emerald-200 dd-rounded-xl dd-p-3.5 dd-text-emerald-800 dd-font-semibold dd-text-sm dd-shrink-0 dd-flex dd-items-center dd-gap-2.5 dd-shadow-xs">
          <CheckCircle2 className="dd-w-4 dd-h-4 dd-text-emerald-600 dd-shrink-0" />
          <span>{nameNotice}</span>
        </div>
      )}
      {nameError && (
        <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-xl dd-p-3.5 dd-text-rose-800 dd-font-semibold dd-text-sm dd-shrink-0 dd-flex dd-items-center dd-gap-2.5 dd-shadow-xs">
          <AlertTriangle className="dd-w-4 dd-h-4 dd-text-rose-600 dd-shrink-0" />
          <span>{nameError}</span>
        </div>
      )}

      {/* Unified Personal Information Panel */}
      <div className="dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-overflow-hidden dd-shrink-0">
        <div className="dd-px-6 dd-py-4 dd-border-b dd-border-slate-100 dd-flex dd-items-center dd-gap-2.5 dd-bg-slate-50/60">
          <div className="dd-w-7 dd-h-7 dd-rounded-lg dd-bg-white dd-border dd-border-slate-200/80 dd-flex dd-items-center dd-justify-center dd-text-slate-600 dd-shadow-xs">
            <User className="dd-w-3.5 dd-h-3.5" />
          </div>
          <h2 className="dd-text-xs dd-font-bold dd-text-slate-800 dd-uppercase dd-tracking-wider">
            {t('common.personal_information', 'Personal Information')}
          </h2>
        </div>

        <div className="dd-divide-y dd-divide-slate-100">
          {/* Row 1: Full Name */}
          <div className="dd-px-6 dd-py-4.5 sm:dd-py-5 dd-flex dd-flex-col sm:dd-flex-row sm:dd-items-center sm:dd-justify-between dd-gap-4">
            <div className="dd-flex dd-items-center dd-gap-3.5 sm:dd-w-1/3 dd-min-w-0">
              <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-slate-100/90 dd-border dd-border-slate-200/70 dd-flex dd-items-center dd-justify-center dd-text-slate-600 dd-shrink-0">
                <User className="dd-w-4 dd-h-4" />
              </div>
              <label className="dd-text-xs dd-font-bold dd-text-slate-600 dd-block dd-truncate">
                {t('common.full_name', 'Full Name')}
              </label>
            </div>

            <div className="dd-flex-1 dd-min-w-0">
              {isEditingName ? (
                <div className="dd-flex dd-flex-col sm:dd-flex-row dd-items-start sm:dd-items-center dd-gap-2.5 dd-w-full">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    autoFocus
                    className="dd-w-full sm:dd-max-w-md dd-bg-slate-50 dd-border dd-border-slate-300 dd-px-3.5 dd-py-2 dd-text-sm dd-text-slate-900 dd-font-bold focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-rounded-xl dd-transition-colors"
                  />
                  <div className="dd-flex dd-items-center dd-gap-2 dd-shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsEditingName(false)}
                      className="dd-px-3.5 dd-py-2 dd-rounded-xl dd-text-xs dd-font-bold dd-text-slate-600 hover:dd-bg-slate-100 dd-transition-colors"
                    >
                      {t('common.cancel', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={savingName}
                      className="dd-px-4 dd-py-2 dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-text-xs dd-font-bold dd-rounded-xl dd-transition-colors disabled:dd-opacity-50 dd-flex dd-items-center dd-gap-1.5 dd-shadow-xs active:dd-scale-95"
                    >
                      {savingName && <RefreshCw size={12} className="dd-animate-spin" />}
                      <span>{t('common.save', 'Save')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="dd-flex dd-items-center dd-justify-between dd-gap-4">
                  <p className="dd-text-sm sm:dd-text-base dd-font-bold dd-text-slate-900 dd-break-words">
                    {profileData.name || '-'}
                  </p>
                  <button
                    type="button"
                    onClick={() => { setNameDraft(profileData.name); setIsEditingName(true); }}
                    className="dd-px-3 dd-py-1.5 dd-text-xs dd-font-bold dd-text-slate-700 hover:dd-text-slate-950 dd-bg-slate-100 hover:dd-bg-slate-200 dd-rounded-lg dd-transition-colors dd-flex dd-items-center dd-gap-1.5 dd-shrink-0"
                  >
                    <Edit2 className="dd-w-3.5 dd-h-3.5" />
                    <span>{t('profile.editName', 'Edit Name')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Row 2: Email Address */}
          <div className="dd-px-6 dd-py-4.5 sm:dd-py-5 dd-flex dd-flex-col sm:dd-flex-row sm:dd-items-center sm:dd-justify-between dd-gap-4">
            <div className="dd-flex dd-items-center dd-gap-3.5 sm:dd-w-1/3 dd-min-w-0">
              <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-slate-100/90 dd-border dd-border-slate-200/70 dd-flex dd-items-center dd-justify-center dd-text-slate-600 dd-shrink-0">
                <Mail className="dd-w-4 dd-h-4" />
              </div>
              <label className="dd-text-xs dd-font-bold dd-text-slate-600 dd-block dd-truncate">
                {t('common.email', 'Email Address')}
              </label>
            </div>
            <div className="dd-flex-1 dd-flex dd-items-center dd-justify-between dd-gap-4">
              <p className="dd-text-sm sm:dd-text-base dd-font-bold dd-text-slate-800 dd-break-all">
                {profileData.email || '-'}
              </p>
              <span className="dd-inline-flex dd-items-center dd-gap-1.5 dd-px-2.5 dd-py-1 dd-rounded-lg dd-bg-slate-100/90 dd-border dd-border-slate-200/60 dd-text-slate-500 dd-text-[11px] dd-font-semibold dd-shrink-0">
                <Lock className="dd-w-3 dd-h-3 text-slate-400" />
                <span>{t('profile.readOnly', 'Read Only')}</span>
              </span>
            </div>
          </div>

          {/* Row 3: Phone Number (if present) */}
          {profileData.phone && (
            <div className="dd-px-6 dd-py-4.5 sm:dd-py-5 dd-flex dd-flex-col sm:dd-flex-row sm:dd-items-center sm:dd-justify-between dd-gap-4">
              <div className="dd-flex dd-items-center dd-gap-3.5 sm:dd-w-1/3 dd-min-w-0">
                <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-slate-100/90 dd-border dd-border-slate-200/70 dd-flex dd-items-center dd-justify-center dd-text-slate-600 dd-shrink-0">
                  <Phone className="dd-w-4 dd-h-4" />
                </div>
                <label className="dd-text-xs dd-font-bold dd-text-slate-600 dd-block dd-truncate">
                  {t('common.phone', 'Phone Number')}
                </label>
              </div>
              <div className="dd-flex-1 dd-flex dd-items-center dd-justify-between dd-gap-4">
                <p className="dd-text-sm sm:dd-text-base dd-font-bold dd-text-slate-800 tabular-nums" dir="ltr">
                  {profileData.phone}
                </p>
                <span className="dd-inline-flex dd-items-center dd-gap-1.5 dd-px-2.5 dd-py-1 dd-rounded-lg dd-bg-slate-100/90 dd-border dd-border-slate-200/60 dd-text-slate-500 dd-text-[11px] dd-font-semibold dd-shrink-0">
                  <Lock className="dd-w-3 dd-h-3 text-slate-400" />
                  <span>{t('profile.readOnly', 'Read Only')}</span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unified Security & Actions Panel */}
      <div className="dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-overflow-hidden dd-shrink-0">
        <div className="dd-px-6 dd-py-4 dd-border-b dd-border-slate-100 dd-flex dd-items-center dd-gap-2.5 dd-bg-slate-50/60">
          <div className="dd-w-7 dd-h-7 dd-rounded-lg dd-bg-white dd-border dd-border-slate-200/80 dd-flex dd-items-center dd-justify-center dd-text-slate-600 dd-shadow-xs">
            <Shield className="dd-w-3.5 dd-h-3.5" />
          </div>
          <h2 className="dd-text-xs dd-font-bold dd-text-slate-800 dd-uppercase dd-tracking-wider">
            {t('profile.securityActions', 'Security & Account Management')}
          </h2>
        </div>

        <div className="dd-divide-y dd-divide-slate-100">
          {/* Action 1: Password */}
          <div className="dd-px-6 dd-py-4 sm:dd-py-5 dd-flex dd-items-center dd-justify-between dd-gap-4">
            <div className="dd-flex dd-items-center dd-gap-3.5">
              <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-slate-100/90 dd-border dd-border-slate-200/70 dd-text-slate-700 dd-flex dd-items-center dd-justify-center dd-shrink-0">
                <KeyRound className="dd-w-4 dd-h-4" />
              </div>
              <div>
                <h3 className="dd-text-sm dd-font-bold dd-text-slate-900">
                  {t('common.change_password', 'Change Password')}
                </h3>
                <p className="dd-text-xs dd-text-slate-400 dd-mt-0.5">
                  {t('profile.changePasswordHint', 'Use at least 8 characters')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              className="dd-px-4 dd-py-2 dd-bg-slate-100 hover:dd-bg-slate-200 dd-text-slate-800 dd-text-xs dd-font-bold dd-rounded-xl dd-transition-colors active:dd-scale-95"
            >
              {t('common.change_password', 'Change Password')}
            </button>
          </div>

          {/* Action 2: Log Out */}
          <div className="dd-px-6 dd-py-4 sm:dd-py-5 dd-flex dd-items-center dd-justify-between dd-gap-4">
            <div className="dd-flex dd-items-center dd-gap-3.5">
              <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-slate-100/90 dd-border dd-border-slate-200/70 dd-text-slate-700 dd-flex dd-items-center dd-justify-center dd-shrink-0">
                <LogOut className="dd-w-4 dd-h-4" />
              </div>
              <div>
                <h3 className="dd-text-sm dd-font-bold dd-text-slate-900">
                  {t('common.sign_out', 'Log Out')}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(true)}
              className="dd-px-4 dd-py-2 dd-bg-slate-100 hover:dd-bg-rose-50 hover:dd-text-rose-600 dd-text-slate-800 dd-text-xs dd-font-bold dd-rounded-xl dd-transition-colors active:dd-scale-95"
            >
              {t('common.sign_out', 'Log Out')}
            </button>
          </div>

          {/* Action 3: Delete Account (Danger Zone) */}
          <div className="dd-px-6 dd-py-4 sm:dd-py-5 dd-flex dd-items-center dd-justify-between dd-gap-4">
            <div className="dd-flex dd-items-center dd-gap-3.5">
              <div className="dd-w-9 dd-h-9 dd-rounded-xl dd-bg-rose-50 dd-border dd-border-rose-100 dd-text-rose-600 dd-flex dd-items-center dd-justify-center dd-shrink-0">
                <Trash2 className="dd-w-4 dd-h-4" />
              </div>
              <div>
                <h3 className="dd-text-sm dd-font-bold dd-text-rose-900">
                  {t('profile.deleteAccount', 'Delete Account')}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(true)}
              className="dd-px-4 dd-py-2 dd-bg-rose-50 hover:dd-bg-rose-100 dd-text-rose-600 dd-text-xs dd-font-bold dd-rounded-xl dd-transition-colors dd-border dd-border-rose-200/60 active:dd-scale-95"
            >
              {t('profile.deleteAccount', 'Delete Account')}
            </button>
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      <Modal
        isOpen={isPasswordModalOpen}
        onClose={() => !savingPassword && setIsPasswordModalOpen(false)}
        title={t('common.change_password', 'Change Password')}
      >
        {passwordSuccess ? (
          <div className="dd-py-8 dd-flex dd-flex-col dd-items-center dd-justify-center dd-text-center">
            <div className="dd-w-14 dd-h-14 dd-bg-emerald-50 dd-border dd-border-emerald-200 dd-text-emerald-600 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mb-4 dd-shadow-xs">
              <CheckCircle2 className="dd-w-7 dd-h-7" />
            </div>
            <h3 className="dd-text-lg dd-font-black dd-text-slate-900 dd-mb-1.5">
              {t('profile.passwordChanged', 'Password Changed')}
            </h3>
            <p className="dd-text-sm dd-text-slate-500">
              {t('profile.passwordChangedDesc', 'Your password has been successfully updated.')}
            </p>
          </div>
        ) : (
          <form onSubmit={handleChangePassword} className="dd-space-y-4">
            {passwordError && (
              <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-xl dd-p-3.5 dd-text-rose-800 dd-text-sm dd-font-semibold">
                {passwordError}
              </div>
            )}
            <div>
              <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5">
                {t('profile.currentPassword', 'Current Password')}
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-3.5 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-transition-colors"
              />
            </div>
            <div>
              <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5">
                {t('common.new_password', 'New Password')}
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-3.5 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-transition-colors"
              />
            </div>
            <div>
              <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5">
                {t('common.confirm_new_password', 'Confirm New Password')}
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className={`dd-w-full dd-bg-slate-50 dd-border dd-rounded-xl dd-px-3.5 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-bg-white dd-transition-colors ${
                  confirmPassword && newPassword !== confirmPassword
                    ? 'dd-border-rose-400 focus:dd-border-rose-500'
                    : 'dd-border-slate-200 focus:dd-border-slate-900'
                }`}
              />
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="dd-text-xs dd-text-rose-600 dd-font-semibold dd-mt-1.5">
                  {t('profile.passwordMismatch', 'Passwords do not match')}
                </p>
              )}
            </div>

            <PasswordRequirementsBoundary
              fallback={
                <div className="dd-space-y-1.5 dd-bg-slate-50 dd-rounded-xl dd-p-3.5 dd-border dd-border-slate-200/80">
                  {passwordPolicyHint && (
                    <p className="dd-text-xs dd-text-slate-500 dd-font-medium dd-mb-1.5">{passwordPolicyHint}</p>
                  )}
                  {Array.isArray(passwordRequirements) && passwordRequirements.map((req: any, i: number) => (
                    <div key={req.key || req.id || i} className="dd-flex dd-items-center dd-gap-2 dd-text-xs">
                      <span className={`dd-w-3.5 dd-h-3.5 dd-rounded-full dd-flex dd-items-center dd-justify-center dd-text-[9px] dd-font-bold ${
                        req.met ? 'dd-bg-emerald-100 dd-text-emerald-700' : 'dd-bg-slate-200 dd-text-slate-400'
                      }`}>
                        {req.met ? '✓' : '•'}
                      </span>
                      <span className={req.met ? 'dd-text-emerald-700 dd-font-bold' : 'dd-text-slate-500 dd-font-medium'}>
                        {req.label || req.text || req.key || req.message}
                      </span>
                    </div>
                  ))}
                </div>
              }
            >
              <PasswordRequirements
                requirements={passwordRequirements}
                hint={passwordPolicyHint}
                variant="basic"
              />
            </PasswordRequirementsBoundary>

            <div className="dd-pt-4 dd-mt-6 dd-border-t dd-border-slate-100 dd-flex dd-justify-end dd-gap-3">
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                disabled={savingPassword}
                className="dd-px-4 dd-py-2.5 dd-text-sm dd-font-bold dd-text-slate-600 hover:dd-bg-slate-100 dd-rounded-xl dd-transition-colors disabled:dd-opacity-50"
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword || newPassword !== confirmPassword}
                className="dd-px-5 dd-py-2.5 dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-text-sm dd-font-bold dd-rounded-xl dd-transition-colors disabled:dd-opacity-50 disabled:dd-cursor-not-allowed dd-flex dd-items-center dd-gap-2 dd-shadow-xs active:dd-scale-[0.98]"
              >
                {savingPassword && <RefreshCw size={13} className="dd-animate-spin" />}
                <span>{t('common.update_password', 'Update Password')}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal
        isOpen={isLogoutModalOpen}
        onClose={() => !loggingOut && setIsLogoutModalOpen(false)}
        title={t('profile.logoutTitle', 'Log Out')}
      >
        <div className="dd-flex dd-flex-col dd-items-center dd-justify-center dd-text-center">
          <div className="dd-w-14 dd-h-14 dd-bg-slate-100 dd-border dd-border-slate-200 dd-text-slate-700 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mb-4 dd-shadow-xs">
            <LogOut className="dd-w-7 dd-h-7" />
          </div>
          <h3 className="dd-text-lg dd-font-black dd-text-slate-900 dd-mb-2 dd-tracking-tight">
            {t('profile.logoutConfirm', 'Are you sure you want to log out?')}
          </h3>
          <p className="dd-text-sm dd-text-slate-500 dd-mb-6 dd-max-w-xs dd-leading-relaxed">
            {t('profile.logoutDesc', 'You will need to sign in again to access your account and order history.')}
          </p>

          <div className="dd-flex dd-items-center dd-justify-center dd-gap-3 dd-w-full">
            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(false)}
              disabled={loggingOut}
              className="dd-flex-1 dd-px-4 dd-py-2.5 dd-bg-slate-100 hover:dd-bg-slate-200 dd-text-slate-700 dd-text-sm dd-font-bold dd-rounded-xl dd-transition-colors disabled:dd-opacity-50"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="dd-flex-1 dd-px-4 dd-py-2.5 dd-bg-rose-600 hover:dd-bg-rose-700 dd-text-white dd-text-sm dd-font-bold dd-rounded-xl dd-transition-colors disabled:dd-opacity-70 dd-flex dd-items-center dd-justify-center dd-gap-2 dd-shadow-xs active:dd-scale-[0.98]"
            >
              {loggingOut && <RefreshCw size={14} className="dd-animate-spin" />}
              <span>{loggingOut ? t('profile.loggingOut', 'Logging out...') : t('common.sign_out', 'Log Out')}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Account Confirmation Modal */}
      <DeleteAccountModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleRequestDeletion}
      />
    </div>
  );
}
