import React from 'react'
import { Save, Loader2 } from 'lucide-react'
import { getUiDir, t } from '../../../shared/i18n'

export interface SaveButtonProps {
  onClick: () => void
  loading?: boolean
  disabled?: boolean
  label?: string
  loadingLabel?: string
  variant?: 'primary' | 'gradient' | 'dark'
  position?: 'fixed' | 'inline'
  className?: string
}

/**
 * Unified Save Button for all settings tabs.
 *
 * Design decision:
 * - Position: fixed and centered horizontally at the bottom of the viewport.
 *   This avoids any collision with the WordPress admin sidebar (left in LTR,
 *   right in RTL) and keeps the button visible and reachable in every language.
 * - Style: premium gradient treatment that matches GeneralSettings, with a
 *   consistent hover lift and active scale feedback.
 * - Responsive: full width on small screens, auto width on md+.
 */
export const SaveButton: React.FC<SaveButtonProps> = ({
  onClick,
  loading = false,
  disabled = false,
  label,
  loadingLabel,
  variant = 'gradient',
  position = 'fixed',
  className = '',
}) => {
  const uiDir = getUiDir()

  const variantClasses = {
    primary:
      'dd-bg-indigo-600 hover:dd-bg-indigo-700 dd-shadow-[0_8px_24px_-4px_rgba(99,102,241,0.4)] hover:dd-shadow-[0_12px_32px_-4px_rgba(99,102,241,0.5)] dd-border dd-border-indigo-400/20',
    gradient:
      'dd-bg-gradient-to-r dd-from-indigo-600 dd-to-violet-600 dd-shadow-[0_8px_24px_-4px_rgba(99,102,241,0.4)] hover:dd-shadow-[0_12px_32px_-4px_rgba(99,102,241,0.5)] dd-border dd-border-indigo-400/20',
    dark:
      'dd-bg-slate-900 hover:dd-bg-slate-800 dd-shadow-[0_8px_24px_-4px_rgba(15,23,42,0.35)] hover:dd-shadow-[0_12px_32px_-4px_rgba(15,23,42,0.45)] dd-border dd-border-slate-700/30',
  }

  const positionClasses =
    position === 'fixed'
      ? 'dd-fixed dd-bottom-6 dd-left-1/2 dd--translate-x-1/2 dd-z-40'
      : ''

  return (
    <div
      className={`${positionClasses} dd-flex dd-justify-center ${className}`}
      dir={uiDir}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || loading}
        className={`dd-group dd-w-full md:dd-w-auto dd-px-8 dd-py-4 dd-text-white dd-rounded-2xl dd-font-bold dd-transition-all dd-duration-300 dd-flex dd-items-center dd-justify-center dd-gap-3 disabled:dd-opacity-70 disabled:hover:-dd-translate-y-0 disabled:dd-cursor-not-allowed active:dd-scale-[0.98] hover:-dd-translate-y-0.5 ${variantClasses[variant]}`}
      >
        {loading ? (
          <Loader2 className="dd-animate-spin" size={20} />
        ) : (
          <Save
            size={20}
            className="dd-group-hover:dd-scale-110 dd-transition-transform"
          />
        )}
        {loading
          ? loadingLabel || t('common.saving', 'Saving...')
          : label || t('common.save_changes', 'Save Changes')}
      </button>
    </div>
  )
}

export default SaveButton
