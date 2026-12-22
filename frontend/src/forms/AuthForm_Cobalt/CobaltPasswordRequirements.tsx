import React from 'react'
import { Check, Sparkles } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { t } from '../../shared/i18n'
import type { RequirementItem } from '../../shared/passwordPolicy'

type Props = {
  requirements: RequirementItem[]
  hint?: string
  showProgress?: boolean
}

/**
 * Cobalt-specific password checklist.
 * Clean blue-on-white card with a spring pop for each satisfied rule and a
 * distinct "all set" state when every rule is met.
 */
export default function CobaltPasswordRequirements({
  requirements,
  hint,
  showProgress = true,
}: Props) {
  if (!requirements.length) return null

  const metCount = requirements.filter((r) => r.met).length
  const total = requirements.length
  const progressPct = total > 0 ? Math.round((metCount / total) * 100) : 0
  const allMet = progressPct === 100

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`dd-rounded-lg dd-border dd-p-4 dd-transition-colors dd-duration-300 ${
        allMet
          ? 'dd-bg-blue-50/70 dd-border-blue-200'
          : 'dd-bg-gray-50/80 dd-border-gray-200'
      }`}
    >
      <div className="dd-flex dd-items-center dd-justify-between dd-gap-3 dd-mb-3">
        <div className="dd-flex dd-items-center dd-gap-2 dd-min-w-0">
          <span
            className={`dd-flex dd-h-7 dd-w-7 dd-shrink-0 dd-items-center dd-justify-center dd-rounded-md dd-transition-colors ${
              allMet
                ? 'dd-bg-blue-600 dd-text-white'
                : 'dd-bg-white dd-text-blue-600 dd-border dd-border-blue-100'
            }`}
          >
            {allMet ? <Sparkles size={14} /> : <Check size={14} strokeWidth={3} />}
          </span>
          <span className="dd-text-xs dd-font-semibold dd-text-gray-700 dd-truncate">
            {t('auth.password.requirements', 'Password requirements')}
          </span>
        </div>
        <span
          className={`dd-text-xs dd-font-bold dd-tabular-nums dd-transition-colors ${
            allMet ? 'dd-text-blue-700' : 'dd-text-gray-500'
          }`}
        >
          {metCount}/{total}
        </span>
      </div>

      {showProgress ? (
        <div className="dd-h-1.5 dd-rounded-full dd-bg-blue-100/80 dd-overflow-hidden dd-mb-3">
          <motion.div
            className="dd-h-full dd-rounded-full dd-bg-gradient-to-r dd-from-blue-500 dd-to-cyan-500"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ type: 'spring', stiffness: 190, damping: 24 }}
          />
        </div>
      ) : null}

      {hint ? (
        <p
          className={`dd-text-xs dd-font-medium dd-leading-relaxed dd-mb-3 dd-transition-colors ${
            allMet ? 'dd-text-blue-900/70' : 'dd-text-gray-500'
          }`}
        >
          {hint}
        </p>
      ) : null}

      <ul className="dd-space-y-2">
        {requirements.map((item, index) => (
          <motion.li
            key={item.key}
            initial={{ opacity: 0, x: -5 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18, delay: index * 0.035 }}
            className="dd-flex dd-items-center dd-gap-2.5"
          >
            <span
              className={`dd-relative dd-flex dd-h-5 dd-w-5 dd-shrink-0 dd-items-center dd-justify-center dd-rounded-full dd-transition-all dd-duration-300 ${
                item.met
                  ? 'dd-bg-blue-600 dd-text-white dd-shadow-[0_0_0_4px_rgba(37,99,235,0.12)]'
                  : 'dd-bg-white dd-border dd-border-gray-300 dd-text-transparent'
              }`}
            >
              <AnimatePresence mode="wait" initial={false}>
                {item.met ? (
                  <motion.span
                    key="met"
                    initial={{ scale: 0.4, rotate: -25, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                    className="dd-flex"
                  >
                    <Check size={12} strokeWidth={3.6} />
                  </motion.span>
                ) : (
                  <motion.span
                    key="pending"
                    className="dd-block dd-h-1.5 dd-w-1.5 dd-rounded-full dd-bg-gray-300"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  />
                )}
              </AnimatePresence>
            </span>
            <span
              className={`dd-text-sm dd-transition-all dd-duration-300 ${
                item.met ? 'dd-text-blue-900 dd-font-semibold' : 'dd-text-gray-500 dd-font-medium'
              }`}
            >
              {item.label}
            </span>
          </motion.li>
        ))}
      </ul>
    </motion.div>
  )
}
