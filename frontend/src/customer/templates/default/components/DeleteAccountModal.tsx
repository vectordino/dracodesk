import { useState } from 'react';
import { AlertTriangle, RefreshCw, Trash2, ShieldAlert } from 'lucide-react';
import { t } from '../../../../shared/i18n';
import { Modal } from '../components/Modal';

type DeleteAccountModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (password: string) => Promise<{ ok: boolean; error?: string }>;
};

/**
 * نافذة تأكيد حذف الحساب — قالب Default (فاتح، عصري وأنيق)
 */
export default function DeleteAccountModal({ isOpen, onClose, onConfirm }: DeleteAccountModalProps) {
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setPassword('');
    setError(null);
  };

  const mapDeleteError = (code?: string) => {
    if (code === 'invalid_old_password') return t('auth.error.invalidOldPassword', 'The current password you entered is incorrect.');
    if (code === 'protected_account') return t('profile.deleteProtected', 'This account is linked to a store administrator and cannot be deleted from the customer portal.');
    return t('profile.deleteError', 'Unable to schedule deletion');
  };

  const close = () => {
    if (deleting) return;
    reset();
    onClose();
  };

  const submit = async () => {
    if (deleting || !password) return;
    setDeleting(true);
    setError(null);
    const res = await onConfirm(password);
    setDeleting(false);
    if (!res.ok) {
      setError(mapDeleteError(res.error));
      return;
    }
    reset();
  };

  return (
    <Modal isOpen={isOpen} onClose={close} title={t('profile.deleteAccount', 'Delete Account')}>
      <div className="dd-flex dd-flex-col dd-items-center dd-text-center">
        <div className="dd-w-14 dd-h-14 dd-bg-rose-50 dd-text-rose-600 dd-border dd-border-rose-100 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mb-4 dd-shadow-sm">
          <Trash2 className="dd-w-7 dd-h-7" />
        </div>

        <h3 className="dd-text-lg dd-font-bold dd-text-slate-900 dd-mb-2 dd-tracking-tight">
          {t('profile.deleteAccountTitle', "We're sorry to see you go")}
        </h3>
        <p className="dd-text-sm dd-text-slate-600 dd-mb-4 dd-max-w-sm dd-leading-relaxed">
          {t('profile.deleteAccountDesc', "If you're having any issues, please contact us and we'll help you resolve them.")}
        </p>

        <div className="dd-bg-amber-50/80 dd-border dd-border-amber-200/80 dd-rounded-xl dd-p-3.5 dd-text-start dd-mb-5 dd-w-full">
          <div className="dd-flex dd-items-start dd-gap-2.5">
            <ShieldAlert className="dd-w-4 dd-h-4 dd-text-amber-600 dd-shrink-0 dd-mt-0.5" />
            <p className="dd-text-xs dd-text-amber-900 dd-leading-relaxed dd-font-medium">
              {t('profile.deleteAccountNotice', 'After confirming, your account will be scheduled for permanent deletion within 14 days, your incomplete orders will be cancelled, and you will be logged out. You can cancel the deletion by logging in again during this period.')}
            </p>
          </div>
        </div>

        {error && (
          <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-xl dd-p-3 dd-text-rose-700 dd-text-sm dd-font-bold dd-w-full dd-mb-4 dd-text-start">
            {error}
          </div>
        )}

        <div className="dd-w-full dd-mb-5 dd-text-start">
          <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5">
            {t('profile.currentPassword', 'Current Password')}
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(null); }}
            placeholder="••••••••"
            className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-3.5 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-rose-500 focus:dd-bg-white dd-transition-colors"
          />
        </div>

        <div className="dd-flex dd-items-center dd-justify-center dd-gap-3 dd-w-full">
          <button
            type="button"
            onClick={close}
            disabled={deleting}
            className="dd-flex-1 dd-px-4 dd-py-2.5 dd-bg-slate-100 hover:dd-bg-slate-200 dd-text-slate-700 dd-text-sm dd-font-bold dd-rounded-xl dd-transition-colors disabled:dd-opacity-50"
          >
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={deleting || !password}
            className="dd-flex-1 dd-px-4 dd-py-2.5 dd-bg-rose-600 hover:dd-bg-rose-700 dd-text-white dd-text-sm dd-font-bold dd-rounded-xl dd-transition-colors disabled:dd-opacity-60 disabled:dd-cursor-not-allowed dd-flex dd-items-center dd-justify-center dd-gap-2 dd-shadow-sm active:dd-scale-[0.98]"
          >
            {deleting && <RefreshCw size={14} className="dd-animate-spin" />}
            {deleting ? t('profile.deleting', 'Scheduling...') : t('profile.confirmDelete', 'Yes, Schedule Deletion')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
