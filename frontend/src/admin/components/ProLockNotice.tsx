import React from 'react'
import { Lock } from 'lucide-react'
import { t } from '../../shared/i18n'
import { getProUpgradeUrl } from '../../shared/components/LockedField'

/** Single source for the purchase link: the plugin's localized `upgradeUrl`. */
export const getUpgradeUrl: () => string = getProUpgradeUrl

/** Small "PRO" pill with a lock glyph, for card headers and list rows. */
export const ProLockBadge: React.FC<{ label?: string }> = ({ label }) => (
  <span className="dd-pro-badge">
    <Lock size={10} strokeWidth={2.8} aria-hidden="true" />
    {label || 'PRO'}
  </span>
)

export const ProLockNotice: React.FC<{
  title: string
  desc?: string
  ctaLabel?: string
  compact?: boolean
}> = ({ title, desc, ctaLabel, compact }) => (
  <div className={`dd-pro-lock${compact ? ' is-compact' : ''}`} role="note">
    <span className="dd-pro-lock-ic" aria-hidden="true">
      <Lock size={compact ? 14 : 17} strokeWidth={2.2} />
    </span>
    <div className="dd-pro-lock-tx">
      <strong>{title}</strong>
      {desc ? <small>{desc}</small> : null}
    </div>
    <a className="dd-pro-lock-cta" href={getUpgradeUrl()} target="_blank" rel="noopener noreferrer">
      {ctaLabel || t('common.unlock_with_pro', 'Unlock with Pro')}
    </a>
  </div>
)

/**
 * Inert, button-sized Pro card for headers and toolbars.
 *
 * Deliberately not a button and not a link: a locked action should not look
 * clickable. It carries the same dark/gold language as the big Pro cards at the
 * size of the control it replaces.
 */
export const ProLockCard: React.FC<{
  title: string
  hint?: string
  className?: string
}> = ({ title, hint, className = '' }) => (
  <div className={`dd-pro-inline${className ? ` ${className}` : ''}`} role="note">
    <span className="dd-pro-inline-ic" aria-hidden="true">
      <Lock size={13} strokeWidth={2.4} />
    </span>
    <span className="dd-pro-inline-tx">
      <b>{title}</b>
      {hint ? <small>{hint}</small> : null}
    </span>
    <span className="dd-pro-inline-badge">PRO</span>
  </div>
)
