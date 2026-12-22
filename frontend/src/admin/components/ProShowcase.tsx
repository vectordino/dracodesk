import React from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  Check,
  Chrome,
  EyeOff,
  FileText,
  Gauge,
  Gift,
  Globe,
  Hash,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  MessagesSquare,
  Package,
  Percent,
  Phone,
  Send,
  ShieldBan,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  TrendingUp,
  Type,
  Users,
} from 'lucide-react'
import { t } from '../../shared/i18n'
import { getProUpgradeUrl } from '../../shared/components/LockedField'

export type ProShowcaseFeature = {
  icon: React.ElementType
  title: string
  desc: string
}

export type ProShowcaseArt =
  | 'google'
  | 'loyalty'
  | 'codes'
  | 'stock'
  | 'shield'
  | 'analytics'
  | 'chat'
  | 'password'
  | 'captcha'
  | 'mail'
  | 'notes'
  | 'phone'

interface ProShowcaseProps {
  eyebrow: string
  title: React.ReactNode
  desc: string
  features: ProShowcaseFeature[]
  ctaLabel?: string
  note: string
  art: ProShowcaseArt
  className?: string
  compact?: boolean
}

type ArtConfig = {
  CoreIcon: React.ElementType
  firstIcon: React.ElementType
  firstLabel: string
  secondIcon: React.ElementType
  secondLabel: string
}

/**
 * The single paid-feature showcase used by every locked surface.
 *
 * Deliberately renders no form controls: in the free version a paid feature is
 * presented as a clear product preview plus an upgrade link, never as disabled
 * inputs that look like an inactive free feature. `compact` keeps the same visual
 * language for surfaces that live inside an existing card (customer modal,
 * settings panels) without taking over the screen.
 */
const ART: Record<ProShowcaseArt, ArtConfig> = {
  loyalty: {
    CoreIcon: Star,
    firstIcon: Star,
    firstLabel: t('admin.loyalty.earn', 'Earn'),
    secondIcon: Gift,
    secondLabel: t('admin.loyalty.redeem', 'Redeem'),
  },
  codes: {
    CoreIcon: KeyRound,
    firstIcon: Type,
    firstLabel: t('admin.auth_security.forgot_password.pro_art_letters', 'Letters'),
    secondIcon: Hash,
    secondLabel: t('admin.auth_security.forgot_password.pro_art_length', '4–8 chars'),
  },
  google: {
    CoreIcon: Chrome,
    firstIcon: Check,
    firstLabel: t('admin.auth_security.one_click', 'One click'),
    secondIcon: ShieldCheck,
    secondLabel: t('admin.auth_security.verified_email', 'Verified email'),
  },
  stock: {
    CoreIcon: Package,
    firstIcon: AlertTriangle,
    firstLabel: t('admin.stock_alerts.art_low', 'Low stock'),
    secondIcon: BellRing,
    secondLabel: t('admin.stock_alerts.art_restock', 'Restock'),
  },
  shield: {
    CoreIcon: ShieldCheck,
    firstIcon: ShieldBan,
    firstLabel: t('admin.customers.normal_ip_ban', 'Normal ban'),
    secondIcon: Globe,
    secondLabel: t('admin.customers.comprehensive_ip_ban', 'Site-wide'),
  },
  analytics: {
    CoreIcon: TrendingUp,
    firstIcon: Users,
    firstLabel: t('admin.statistics.new_customers', 'New customers'),
    secondIcon: Percent,
    secondLabel: t('admin.statistics.growth', 'Growth'),
  },
  chat: {
    CoreIcon: MessageCircle,
    firstIcon: MessagesSquare,
    firstLabel: t('admin.support.inbox', 'Inbox'),
    secondIcon: Bell,
    secondLabel: t('admin.support.real_time_chat', 'Real time'),
  },
  password: {
    CoreIcon: Lock,
    firstIcon: ShieldCheck,
    firstLabel: t('admin.auth_security.password.policy.strong_short', 'Strong'),
    secondIcon: SlidersHorizontal,
    secondLabel: t('admin.auth_security.password.policy.custom_short', 'Custom'),
  },
  captcha: {
    CoreIcon: ShieldCheck,
    firstIcon: Gauge,
    firstLabel: t('admin.auth_security.recaptcha.score', 'Score'),
    secondIcon: EyeOff,
    secondLabel: t('admin.auth_security.recaptcha.invisible', 'Invisible'),
  },
  mail: {
    CoreIcon: Mail,
    firstIcon: KeyRound,
    firstLabel: t('admin.notifications.gmail_oauth', 'OAuth'),
    secondIcon: Send,
    secondLabel: t('admin.notifications.gmail_send', 'Send'),
  },
  notes: {
    CoreIcon: FileText,
    firstIcon: Lock,
    firstLabel: t('admin.customers.notes_private', 'Private'),
    secondIcon: Users,
    secondLabel: t('admin.customers.notes_team', 'Team only'),
  },
  phone: {
    CoreIcon: Phone,
    firstIcon: ShieldCheck,
    firstLabel: t('admin.auth_security.phone_verified', 'Verified'),
    secondIcon: MessageCircle,
    secondLabel: t('admin.auth_security.phone_sms', 'SMS'),
  },
}

const ProShowcase: React.FC<ProShowcaseProps> = ({
  eyebrow,
  title,
  desc,
  features,
  ctaLabel,
  note,
  art,
  className = '',
  compact = false,
}) => {
  const artConfig = ART[art] || ART.google

  return (
    <section className={`dd-pro-showcase${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`}>
      <div className="dd-pro-showcase-copy">
        <span className="dd-pro-showcase-eyebrow">
          <Sparkles size={12} aria-hidden="true" />
          {eyebrow}
        </span>
        <h3 className="dd-pro-showcase-title">{title}</h3>
        <p className="dd-pro-showcase-desc">{desc}</p>

        {features.length > 0 ? (
          <div className="dd-pro-showcase-features">
            {features.map(({ icon: Icon, title: featureTitle, desc: featureDesc }, index) => (
              <div className="dd-pro-showcase-feature" key={index}>
                <span className="dd-pro-showcase-feature-ic" aria-hidden="true">
                  <Icon size={15} />
                </span>
                <div>
                  <strong>{featureTitle}</strong>
                  {featureDesc ? <small>{featureDesc}</small> : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="dd-pro-showcase-actions">
          <a
            className="dd-pro-showcase-cta"
            href={getProUpgradeUrl()}
            target="_blank"
            rel="noopener noreferrer"
          >
            {ctaLabel || t('common.unlock_with_pro', 'Unlock with Pro')}
            <ArrowRight size={15} aria-hidden="true" />
          </a>
          <span className="dd-pro-showcase-note">
            <ShieldCheck size={13} aria-hidden="true" />
            {note}
          </span>
        </div>
      </div>

      <div className={`dd-pro-showcase-art is-${art}`} aria-hidden="true">
        <span className="dd-pro-showcase-aura" />
        <span className="dd-pro-showcase-orbit is-lg" />
        <span className="dd-pro-showcase-orbit is-sm" />
        <span className="dd-pro-showcase-core">
          <artConfig.CoreIcon size={48} strokeWidth={1.6} />
        </span>
        <span className="dd-pro-showcase-lock">
          <Lock size={11} strokeWidth={3} />
          PRO
        </span>
        <span className="dd-pro-showcase-float is-a">
          <artConfig.firstIcon size={11} strokeWidth={3} />
          {artConfig.firstLabel}
        </span>
        <span className="dd-pro-showcase-float is-b">
          <artConfig.secondIcon size={11} strokeWidth={3} />
          {artConfig.secondLabel}
        </span>
      </div>
    </section>
  )
}

export default ProShowcase
