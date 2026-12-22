import React, { type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { t } from '../i18n'

/**
 * مكوّنات UX gating المشتركة (المرحلة 9 — Frontend gating)
 *
 * هذه المكوّنات للـ UX فقط. الحماية الفعلية في الـ API (المرحلة 8/8b).
 * الهدف: إظهار الميزات المدفوعة المقفولة بشكل احترافي يحثّ على الترقية،
 * بدلاً من إخفائها أو إظهار رسالة فشل.
 */

/** Single source for the purchase link: the plugin's localized `upgradeUrl`. */
export function getProUpgradeUrl(): string {
  try {
    const cfg = (window as any).DracoDeskPro || {}
    return String(cfg.upgradeUrl || '') || 'https://dracodesk.com/pricing'
  } catch {
    return 'https://dracodesk.com/pricing'
  }
}

export interface ProBadgeProps {
  className?: string
  size?: 'sm' | 'md'
}

/**
 * شارة "Pro" صغيرة تُوضع على العناصر المدفوعة المقفولة.
 */
export const ProBadge: React.FC<ProBadgeProps> = ({ className = '', size = 'sm' }) => (
  <span className={`dd-pro-badge${size === 'md' ? ' is-md' : ''} ${className}`}>
    <Lock size={size === 'sm' ? 9 : 11} />
    {t('common.pro_badge', 'Pro')}
  </span>
)

/**
 * Banner that sits above a locked block. Always visible at the top of the
 * element, so tall pages never bury the "this is paid" message below the fold.
 * Uses the same refined surface as ProLockNotice so every lock in the plugin
 * speaks the same visual language.
 */
const LockBanner: React.FC<{
  title?: string
  message?: string
  size?: 'sm' | 'md'
}> = ({ title, message, size = 'sm' }) => (
  <div className={`dd-pro-lock${size === 'sm' ? ' is-compact dd-mb-2' : ' dd-mb-3'}`} role="note">
    <span className="dd-pro-lock-ic" aria-hidden="true">
      <Lock size={size === 'sm' ? 14 : 17} strokeWidth={2.2} />
    </span>
    <div className="dd-pro-lock-tx">
      {title ? <strong>{title}</strong> : null}
      <small>{message || t('common.feature_locked', 'Premium feature')}</small>
    </div>
    <a className="dd-pro-lock-cta" href={getProUpgradeUrl()} target="_blank" rel="noopener noreferrer">
      {t('common.unlock_with_pro', 'Unlock with Pro')}
    </a>
  </div>
)

export interface LockedFieldProps {
  /** هل الميزة مقفولة؟ لو true → يُعرض باهتاً مع قفل. لو false → يُعرض الأطفال طبيعياً. */
  locked: boolean
  children: ReactNode
  /** رسالة مخصصة بدل "ميزة مدفوعة". */
  message?: string
  /** فئات إضافية للحاوية. */
  className?: string
}

/**
 * يُغلف حقلاً/مجموعة حقول. لو locked=true:
 * - يعرض شريط قفل واضح أعلى الحقل (مع زر الترقية).
 * - يجعل المحتوى باهتاً وغير قابل للتفاعل.
 */
export const LockedField: React.FC<LockedFieldProps> = ({ locked, children, message, className = '' }) => {
  if (!locked) {
    return <>{children}</>
  }
  return (
    <div className={className}>
      <LockBanner message={message} />
      <div className="dd-opacity-80 dd-pointer-events-none dd-select-none" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

export interface LockedSectionProps {
  locked: boolean
  title?: string
  children: ReactNode
  message?: string
  className?: string
}

/**
 * يُغلف قسماً كاملاً (بطاقة/تبويب). لو locked=true:
 * - يعرض شريط قفل أكبر أعلى القسم (مع زر الترقية).
 * - يجعل القسم باهتاً وغير قابل للتفاعل.
 */
export const LockedSection: React.FC<LockedSectionProps> = ({ locked, title, children, message, className = '' }) => {
  if (!locked) {
    return <>{children}</>
  }
  return (
    <div className={className}>
      <LockBanner size="md" title={title} message={message} />
      <div className="dd-opacity-75 dd-pointer-events-none dd-select-none" aria-hidden="true">
        {children}
      </div>
    </div>
  )
}

/**
 * هيكل صفوف محايد لميزة مقفلة (5.3).
 *
 * لماذا لا نعرض حالة "لا تنبيهات" وهي مقفلة: تلك الحالة تعني "فحصنا متجرك
 * فلم نجد ما يستدعي التنبيه". أما المقفلة فلم نحسب شيئاً أصلاً، فإظهار
 * "كل المنتجات فوق الحد" أو "المخزون سليم" خلف طبقة القفل مطالبةٌ بتطمئن
 * كاذب — أسوأ من القفل نفسه في تنبيه مخزون. لذلك نعرض شكلاً محايداً بلا
 * أي ادّعاء عن البيانات، وبلا نصّ حتى لا نحتاج مفتاح ترجمة جديداً.
 */
export const LockedRowsSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="dd-space-y-3" aria-hidden="true">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="dd-flex dd-items-center dd-gap-3 dd-p-3 dd-rounded-2xl dd-border dd-border-slate-100 dd-bg-slate-50/60"
      >
        <div className="dd-w-12 dd-h-12 dd-rounded-xl dd-bg-slate-100 dd-shrink-0" />
        <div className="dd-flex-1 dd-min-w-0 dd-space-y-2">
          <div className="dd-h-3 dd-w-2/5 dd-rounded dd-bg-slate-200" />
          <div className="dd-h-2.5 dd-w-1/4 dd-rounded dd-bg-slate-200/70" />
        </div>
        <div className="dd-h-7 dd-w-14 dd-rounded-xl dd-bg-slate-100 dd-shrink-0" />
      </div>
    ))}
  </div>
)
