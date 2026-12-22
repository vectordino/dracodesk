import { AlertTriangle, RefreshCw } from 'lucide-react'
import { t } from '../../shared/i18n'
import type { DeletionPendingProps } from './types'

/**
 * نافذة "حسابك مجدول للحذف" — قالب Prime Gateway (تدرج indigo، فاتح)
 */
export default function DeletionPending_Prime_Gateway({ open, scheduledFor, cancelling, error, onConfirm, onNotNow }: DeletionPendingProps) {
  if (!open) return null
  return (
    <div className="dd-fixed dd-inset-0 dd-z-[200] dd-flex dd-items-center dd-justify-center dd-p-4">
      <div className="dd-absolute dd-inset-0 dd-bg-slate-900/50 dd-backdrop-blur-sm" onClick={onNotNow} />
      <div className="dd-relative dd-w-full dd-max-w-md dd-bg-white dd-rounded-2xl dd-shadow-2xl dd-p-8 dd-overflow-hidden dd-border dd-border-indigo-100">
        <div className="dd-flex dd-flex-col dd-items-center dd-text-center">
          <div className="dd-w-16 dd-h-16 dd-bg-amber-100 dd-text-amber-500 dd-rounded-full dd-flex dd-items-center dd-justify-center dd-mb-4">
            <AlertTriangle className="dd-w-8 dd-h-8" />
          </div>
          <h3 className="dd-text-xl dd-font-black dd-text-slate-900 dd-mb-2">
            {t('auth.deletionPendingTitle', 'Your account is being permanently deleted')}
          </h3>
          <p className="dd-text-sm dd-text-slate-500 dd-mb-6 dd-max-w-sm">
            {t('auth.deletionPendingDesc', 'You previously requested account deletion, scheduled for {date}. Logging in now means you want to cancel the deletion and fully restore your account and licenses. Do you want to cancel the deletion and access your account?').replace('{date}', scheduledFor || '-')}
          </p>

          {cancelling && <RefreshCw className="dd-w-6 dd-h-6 dd-animate-spin dd-text-amber-500 dd-mb-4" />}
          {error && (
            <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-lg dd-p-3 dd-text-rose-700 dd-text-sm dd-mb-4 dd-w-full">
              {error}
            </div>
          )}

          <div className="dd-flex dd-flex-col dd-gap-3 dd-w-full">
            <button
              onClick={onConfirm}
              disabled={cancelling}
              className="dd-w-full dd-px-4 dd-py-3 dd-bg-gradient-to-r dd-from-indigo-600 dd-to-purple-600 dd-text-white dd-text-sm dd-font-bold dd-rounded-xl hover:dd-opacity-95 dd-transition-opacity disabled:dd-opacity-70"
            >
              {t('auth.deletionConfirmAndLogin', 'Confirm & Login')}
            </button>
            <button
              onClick={onNotNow}
              disabled={cancelling}
              className="dd-w-full dd-px-4 dd-py-3 dd-bg-transparent dd-text-slate-500 dd-text-sm dd-font-bold dd-rounded-xl hover:dd-bg-slate-100 dd-transition-colors disabled:dd-opacity-50"
            >
              {t('auth.deletionNotNow', 'Not now')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}