import React, { type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { t } from '../i18n'
import { useRegisteredAdminTab } from '../tabRegistry'
import { ProBadge } from './LockedField'

/**
 * حاوية تبويب محقون — المرحلة 1.1 (Extension API في المجانية)
 *
 * تضع «مقبساً» لتبويبة: لو سجّلت المدفوعة مكوّناً لهذا الـ tabId عبر
 * window.DracoDeskPro.registerAdminTab → تُرسم هي؛ وإلا تُرسم fallback
 * (تصميم المجانية) أو عند غيابها بطاقة «ميزة مدفوعة» الافتراضية.
 * لا تُستبدل صفحة المجانية أبداً — التبويبة موضع واحد يتغيّر رسمه.
 */

export interface AdminTabContainerProps {
  tabId: string
  /** تصميم المجانية لهذا الموضع (يُستخدم بدل البطاقة عند غياب المكوّن). */
  fallback?: ReactNode
  /** عنوان البطاقة الافتراضية عند غياب fallback (اختياري). */
  title?: string
  description?: string
  /**
   * Props passed to the injected paid component. The free side owns the form
   * state and the save path; the paid panel is a controlled view over it.
   */
  renderProps?: Record<string, unknown>
}

export function AdminTabContainer({ tabId, fallback = null, title = '', description = '', renderProps }: AdminTabContainerProps) {
  const Component = useRegisteredAdminTab(tabId) as React.ComponentType<Record<string, unknown>> | null
  if (Component) return <Component {...(renderProps || {})} />
  if (fallback !== null) return <>{fallback}</>
  return <LockedFeatureCard title={title} description={description} />
}

export interface LockedFeatureCardProps {
  title?: string
  description?: string
  className?: string
}

/**
 * بطاقة «ميزة مدفوعة» الافتراضية في المجانية — تُعرض لأي تبويبة مسجّلة من
 * المدفوعة قبل ربط مكوّنها (مثال: توظيف الترخيص أو تبويبات الوحدات).
 */
export function LockedFeatureCard({ title = '', description = '', className = '' }: LockedFeatureCardProps) {
  return (
    <div className={`dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200 dd-shadow-sm dd-p-10 dd-text-center ${className}`}>
      <div className="dd-w-16 dd-h-16 dd-mx-auto dd-rounded-2xl dd-bg-gradient-to-br dd-from-indigo-50 dd-to-slate-100 dd-flex dd-items-center dd-justify-center dd-mb-4">
        <Lock className="dd-w-7 dd-h-7 dd-text-indigo-500" />
      </div>
      <h3 className="dd-text-lg dd-font-black dd-text-slate-800 dd-mb-2">
        {title || t('common.feature_locked', 'ميزة مدفوعة')}
      </h3>
      <p className="dd-text-sm dd-font-medium dd-text-slate-500 dd-max-w-md dd-mx-auto dd-mb-4">
        {description || t('common.feature_locked_desc', 'هذه ميزة مدفوعة. قم بتفعيل الترخيص للاستفادة منها.')}
      </p>
      <ProBadge size="md" />
    </div>
  )
}

export default AdminTabContainer