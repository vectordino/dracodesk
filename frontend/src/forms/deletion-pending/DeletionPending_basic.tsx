import { AlertTriangle, RefreshCw } from 'lucide-react'
import { t } from '../../shared/i18n'
import type { DeletionPendingProps } from './types'

/**
 * نافذة "حسابك مجدول للحذف" — قالب Basic (هوية كتان دافئ + حبر)
 */
export default function DeletionPending_basic({ open, scheduledFor, cancelling, error, onConfirm, onNotNow }: DeletionPendingProps) {
  if (!open) return null
  return (
    <div className="dd-fixed dd-inset-0 dd-z-[200] dd-flex dd-items-center dd-justify-center dd-p-4">
      <div className="dd-absolute dd-inset-0 dd-bg-stone-900/50 dd-backdrop-blur-sm" onClick={onNotNow} />
      <div className="dd-relative dd-w-full dd-max-w-md dd-bg-white dd-rounded-[28px] dd-border dd-border-[#e9e1d2] dd-shadow-[0_1px_2px_rgba(28,25,23,0.05),0_32px_64px_-28px_rgba(28,25,23,0.30)] dd-p-8 dd-overflow-hidden">
        <div className="dd-flex dd-flex-col dd-items-center dd-text-center">
          <div className="dd-w-16 dd-h-16 dd-bg-amber-100 dd-text-amber-500 dd-rounded-full dd-flex dd-items-center dd-justify-center dd-mb-4">
            <AlertTriangle className="dd-w-8 dd-h-8" />
          </div>
          <h3 className="dd-text-xl dd-font-bold dd-text-[#1c1917] dd-mb-2">
            {t('auth.deletionPendingTitle', 'Your account is being permanently deleted')}
          </h3>
          <p className="dd-text-sm dd-text-stone-500 dd-mb-6 dd-max-w-sm">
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
              className="dd-w-full dd-px-4 dd-py-3 dd-bg-[#1c1917] dd-text-[#faf7f0] dd-text-sm dd-font-bold dd-rounded-full hover:dd-bg-[#34302c] dd-transition-colors disabled:dd-opacity-70"
            >
              {t('auth.deletionConfirmAndLogin', 'Confirm & Login')}
            </button>
            <button
              onClick={onNotNow}
              disabled={cancelling}
              className="dd-w-full dd-px-4 dd-py-3 dd-bg-transparent dd-text-stone-500 dd-text-sm dd-font-bold dd-rounded-full hover:dd-bg-[#f1eadb] dd-transition-colors disabled:dd-opacity-50"
            >
              {t('auth.deletionNotNow', 'Not now')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}