import React from 'react'
import { Check, ShieldCheck, Sparkles, Star, Zap, BadgeCheck, Shield } from 'lucide-react'
import type { RequirementItem } from './passwordPolicy'

type Props = {
  requirements: RequirementItem[]
  hint?: string
  variant?:
    | 'basic'
    | 'prime'
    | 'midnight'
    | 'aura'
    | 'vitrine'
    | 'ecom'
    | 'flow'
  showHint?: boolean
  showProgress?: boolean
}

type VariantStyle = {
  container: string
  hint: string
  itemMet: string
  itemPending: string
  iconWrapMet: string
  iconWrapPending: string
  iconMet: string
  iconPending: string
  progressTrack: string
  progressFill: string
}

const VARIANT_STYLES: Record<NonNullable<Props['variant']>, VariantStyle> = {
  basic: {
    container: 'dd-bg-slate-50/80 dd-border dd-border-slate-200 dd-rounded-xl dd-p-4',
    hint: 'dd-text-slate-600',
    itemMet: 'dd-text-emerald-700',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-emerald-500/15 dd-text-emerald-600 dd-border dd-border-emerald-500/20',
    iconWrapPending: 'dd-bg-transparent dd-border dd-border-slate-300 dd-text-transparent',
    iconMet: 'dd-text-emerald-600',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-slate-200',
    progressFill: 'dd-bg-emerald-500',
  },
  prime: {
    container: 'dd-bg-gradient-to-br dd-from-amber-50 dd-via-white dd-to-yellow-50 dd-border dd-border-amber-200/60 dd-rounded-2xl dd-p-5 dd-shadow-[0_4px_24px_-8px_rgba(217,119,6,0.18)]',
    hint: 'dd-text-amber-900/70',
    itemMet: 'dd-text-amber-900 dd-font-semibold',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-gradient-to-br dd-from-amber-400 dd-to-yellow-600 dd-text-white dd-border dd-border-amber-300/60 dd-shadow-[0_0_12px_rgba(245,158,11,0.45)]',
    iconWrapPending: 'dd-bg-white dd-border dd-border-amber-200/80 dd-text-transparent',
    iconMet: 'dd-text-white',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-amber-100',
    progressFill: 'dd-bg-gradient-to-r dd-from-amber-400 dd-via-yellow-500 dd-to-amber-500',
  },
  midnight: {
    container: 'dd-bg-slate-900/80 dd-border dd-border-slate-700/60 dd-rounded-2xl dd-p-5 dd-shadow-[0_0_32px_-12px_rgba(139,92,246,0.35)] backdrop-blur-sm',
    hint: 'dd-text-slate-400',
    itemMet: 'dd-text-violet-100',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-gradient-to-br dd-from-violet-500 dd-to-fuchsia-500 dd-text-white dd-border dd-border-violet-400/50 dd-shadow-[0_0_14px_rgba(168,85,247,0.6)]',
    iconWrapPending: 'dd-bg-slate-800/50 dd-border dd-border-slate-700 dd-text-transparent',
    iconMet: 'dd-text-white',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-slate-800',
    progressFill: 'dd-bg-gradient-to-r dd-from-violet-500 dd-to-fuchsia-500',
  },
  aura: {
    container: 'dd-bg-white/40 dd-border dd-border-white/60 dd-rounded-2xl dd-p-5 dd-shadow-[0_8px_32px_-12px_rgba(99,102,241,0.25)] backdrop-blur-md',
    hint: 'dd-text-slate-700/80',
    itemMet: 'dd-text-indigo-900 dd-font-semibold',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-gradient-to-br dd-from-indigo-400 dd-to-purple-500 dd-text-white dd-border dd-border-white/60 dd-shadow-[0_4px_18px_rgba(99,102,241,0.45)] backdrop-blur-sm',
    iconWrapPending: 'dd-bg-white/30 dd-border dd-border-white/70 dd-text-transparent backdrop-blur-sm',
    iconMet: 'dd-text-white',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-white/40',
    progressFill: 'dd-bg-gradient-to-r dd-from-indigo-400 dd-to-purple-500',
  },
  vitrine: {
    container: 'dd-bg-gradient-to-br dd-from-blue-50/80 dd-via-white dd-to-cyan-50/60 dd-border dd-border-blue-200/50 dd-rounded-2xl dd-p-5 dd-shadow-sm',
    hint: 'dd-text-blue-900/70',
    itemMet: 'dd-text-blue-900 dd-font-semibold',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-gradient-to-br dd-from-blue-500 dd-to-cyan-500 dd-text-white dd-border dd-border-blue-400/40 dd-shadow-[0_4px_14px_rgba(59,130,246,0.35)]',
    iconWrapPending: 'dd-bg-white dd-border dd-border-blue-200 dd-text-transparent',
    iconMet: 'dd-text-white',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-blue-100',
    progressFill: 'dd-bg-gradient-to-r dd-from-blue-500 dd-to-cyan-500',
  },
  ecom: {
    container: 'dd-bg-gradient-to-br dd-from-rose-50 dd-via-white dd-to-orange-50 dd-border dd-border-rose-200/50 dd-rounded-2xl dd-p-5 dd-shadow-sm',
    hint: 'dd-text-rose-900/70',
    itemMet: 'dd-text-rose-900 dd-font-semibold',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-gradient-to-br dd-from-rose-500 dd-to-orange-500 dd-text-white dd-border dd-border-rose-300/50 dd-shadow-[0_4px_14px_rgba(244,63,94,0.35)]',
    iconWrapPending: 'dd-bg-white dd-border dd-border-rose-200 dd-text-transparent',
    iconMet: 'dd-text-white',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-rose-100',
    progressFill: 'dd-bg-gradient-to-r dd-from-rose-500 dd-to-orange-500',
  },
  flow: {
    container: 'dd-bg-gradient-to-br dd-from-emerald-50 dd-via-white dd-to-teal-50 dd-border dd-border-emerald-200/50 dd-rounded-2xl dd-p-5 dd-shadow-sm',
    hint: 'dd-text-emerald-900/70',
    itemMet: 'dd-text-emerald-900 dd-font-semibold',
    itemPending: 'dd-text-slate-500',
    iconWrapMet: 'dd-bg-gradient-to-br dd-from-emerald-500 dd-to-teal-500 dd-text-white dd-border dd-border-emerald-300/50 dd-shadow-[0_4px_14px_rgba(16,185,129,0.35)]',
    iconWrapPending: 'dd-bg-white dd-border dd-border-emerald-200 dd-text-transparent',
    iconMet: 'dd-text-white',
    iconPending: 'dd-text-transparent',
    progressTrack: 'dd-bg-emerald-100',
    progressFill: 'dd-bg-gradient-to-r dd-from-emerald-500 dd-to-teal-500',
  },
}

const VARIANT_ICONS: Record<NonNullable<Props['variant']>, React.FC<{ className?: string; strokeWidth?: number }>> = {
  basic: (props) => <Check {...props} />,
  prime: (props) => <Sparkles {...props} />,
  midnight: (props) => <ShieldCheck {...props} />,
  aura: (props) => <Star {...props} />,
  vitrine: (props) => <Zap {...props} />,
  ecom: (props) => <BadgeCheck {...props} />,
  flow: (props) => <Shield {...props} />,
}

export default function PasswordRequirements({
  requirements,
  hint,
  variant = 'basic',
  showHint = true,
  showProgress = false,
}: Props) {
  if (!requirements.length) return null

  const style = VARIANT_STYLES[variant]
  const Icon = VARIANT_ICONS[variant]
  const metCount = requirements.filter((r) => r.met).length
  const total = requirements.length
  const progressPct = total > 0 ? Math.round((metCount / total) * 100) : 0

  return (
    <div className={style.container}>
      {showProgress ? (
        <div className="dd-mb-3 dd-flex dd-items-center dd-gap-3">
          <div className={`dd-flex-1 dd-h-1.5 dd-rounded-full dd-overflow-hidden ${style.progressTrack}`}>
            <div
              className={`dd-h-full dd-rounded-full dd-transition-all dd-duration-500 dd-ease-out ${style.progressFill}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className={`dd-text-xs dd-font-bold dd-tabular-nums ${progressPct === 100 ? style.itemMet : style.itemPending}`}>
            {metCount}/{total}
          </span>
        </div>
      ) : null}

      {showHint && hint ? (
        <p className={`dd-text-xs dd-font-medium dd-leading-relaxed dd-mb-3 ${style.hint}`}>
          {hint}
        </p>
      ) : null}

      <ul className="dd-space-y-2">
        {requirements.map((item) => {
          const met = item.met
          const labelCls = met ? style.itemMet : style.itemPending
          const wrapCls = met ? style.iconWrapMet : style.iconWrapPending
          const iconCls = met ? style.iconMet : style.iconPending
          return (
            <li key={item.key} className="dd-flex dd-items-center dd-gap-2.5">
              <span
                className={`dd-flex dd-h-4 dd-w-4 dd-shrink-0 dd-items-center dd-justify-center dd-rounded-full dd-transition-all dd-duration-300 ${wrapCls}`}
              >
                <Icon
                  className={`dd-h-3 dd-w-3 dd-transition-all dd-duration-300 ${iconCls} ${
                    met
                      ? variant === 'prime' || variant === 'ecom' || variant === 'vitrine' || variant === 'flow' || variant === 'midnight'
                        ? 'dd-scale-100 dd-rotate-0'
                        : 'dd-scale-100'
                      : 'dd-scale-0'
                  }`}
                  strokeWidth={3}
                />
              </span>
              <span
                className={`dd-text-sm dd-font-medium dd-transition-all dd-duration-300 ${labelCls} ${
                  met ? 'dd-translate-x-0' : ''
                }`}
              >
                {item.label}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
