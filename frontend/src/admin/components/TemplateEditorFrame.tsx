import React from 'react'
import { ArrowLeft, ArrowRight, Eye, Loader2, RotateCcw, Save } from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'

type TemplateEditorFrameProps = {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  loading?: boolean
  saving?: boolean
  resetting?: boolean
  previewing?: boolean
  onBack: () => void
  onPreview: () => void
  onSave: () => void
  onReset: () => void
  sidebar?: React.ReactNode
  children: React.ReactNode
}

export function TemplateNavButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`dd-tpl-nav dd-border dd-w-full dd-cursor-pointer ${
        active ? 'on' : ''
      }`}
    >
      <span className="dd-shrink-0 dd-flex">{icon}</span>
      <span className="dd-font-extrabold">{label}</span>
    </button>
  )
}

export default function TemplateEditorFrame({
  title,
  subtitle,
  icon,
  loading,
  saving,
  resetting,
  previewing,
  onBack,
  onPreview,
  onSave,
  onReset,
  sidebar,
  children,
}: TemplateEditorFrameProps) {
  const uiDir = getUiDir()
  const BackIcon = uiDir === 'rtl' ? ArrowRight : ArrowLeft

  if (loading) {
    return (
      <div
        className="dd-tpl-loading"
        style={{ direction: uiDir }}
      >
        <div className="dd-tpl-loading-in">
          <span className="dd-tpl-loader" />
          <span className="dd-text-base dd-font-bold">{t('common.loading', 'Loading...')}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="dd-tpl-root" style={{ direction: uiDir }}>
      {/* ===== Sticky Header ===== */}
      <div className="dd-tpl-header">
        <div className="dd-tpl-header-in">
          <div className="dd-tpl-titlebox dd-min-w-0">
            <button
              type="button"
              onClick={onBack}
              title={t('common.back', 'Back to dashboard')}
              className="dd-tpl-btn is-icon dd-border dd-shrink-0"
            >
              <BackIcon className="dd-w-5 dd-h-5" />
            </button>
            <div className="dd-min-w-0 dd-flex dd-items-center dd-gap-3">
              {icon ? <span className="dd-tpl-ic">{icon}</span> : null}
              <div className="dd-min-w-0">
                <h1 className="dd-tpl-h1">{title}</h1>
                {subtitle ? <p className="dd-tpl-sub">{subtitle}</p> : null}
              </div>
            </div>
          </div>

          <div className="dd-tpl-actions">
            <button
              type="button"
              onClick={onReset}
              disabled={resetting}
              className="dd-tpl-btn dd-border dd-cursor-pointer"
            >
              {resetting ? <Loader2 className="dd-w-4 dd-h-4 dd-tpl-spin" /> : <RotateCcw className="dd-w-4 dd-h-4" />}
              <span className="dd-tpl-hide-md">{t('admin.templateEditor.reset', 'Reset')}</span>
            </button>

            <button
              type="button"
              onClick={onPreview}
              disabled={previewing}
              className="dd-tpl-btn is-coral dd-border dd-cursor-pointer"
            >
              {previewing ? <Loader2 className="dd-w-4 dd-h-4 dd-tpl-spin" /> : <Eye className="dd-w-4 dd-h-4" />}
              <span className="dd-tpl-hide-sm">
                {previewing ? t('admin.templateEditor.preparingPreview', 'Preparing preview...') : t('admin.general.templates.preview', 'Preview')}
              </span>
            </button>

            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="dd-tpl-btn is-ink dd-border dd-cursor-pointer"
            >
              {saving ? <Loader2 className="dd-w-4 dd-h-4 dd-tpl-spin" /> : <Save className="dd-w-4 dd-h-4" />}
              <span className="dd-tpl-hide-sm">{t('common.save_changes', 'Save Changes')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===== Body ===== */}
      <div className="dd-tpl-body">
        {sidebar ? (
          <div className="dd-tpl-grid">
            <aside className="dd-tpl-side sticky">{sidebar}</aside>
            <div className="dd-tpl-main">{children}</div>
          </div>
        ) : (
          <div className="dd-tpl-main">{children}</div>
        )}
      </div>
    </div>
  )
}
