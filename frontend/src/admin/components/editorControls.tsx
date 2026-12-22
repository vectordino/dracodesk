import React from 'react'
import { ArrowLeft, ArrowRight, Check, Palette, RotateCcw, Save, X, AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'

/* ============================================================
   Shared UI controls for the template editors.
   Design language: Editorial Swiss × Joyful Magazine (Warm Light).
   Scoped under .dd-tpl-root (admin.css) with --clr-* tokens.
   Each control keeps its original props/behavior; only the
   presentation layer changed.
   Buttons needing a border carry a class containing "dd-border".
   ============================================================ */

type TooltipProps = {
  text: string
  children?: React.ReactNode
}

export function EditorTooltip({ text }: TooltipProps) {
  return (
    <span className="dd-relative dd-inline-flex dd-items-center dd-group">
      <span
        className="dd-tpl-tip"
        aria-label={text}
        title={text}
      >
        ?
      </span>
    </span>
  )
}

/** accent → CSS color used for the card rail; legacy accent names kept for API compat. */
function accentToCardColor(accent?: string): string {
  return accent === 'orange' ? 'var(--clr-honey)' : 'var(--clr-coral)'
}

type SectionCardProps = {
  title: string
  icon?: React.ReactNode
  description?: string
  accent?: 'indigo' | 'orange'
  children: React.ReactNode
}

export function SectionCard({ title, icon, description, accent = 'indigo', children }: SectionCardProps) {
  return (
    <div className="dd-tpl-card dd-border" style={{ ['--c' as any]: accentToCardColor(accent) }}>
      <div className="dd-tpl-card-hd">
        {icon ? <span className="dd-tpl-card-ic">{icon}</span> : null}
        <div className="dd-min-w-0">
          <h2 className="dd-tpl-card-ti">{title}</h2>
          {description ? <p className="dd-tpl-card-ds">{description}</p> : null}
        </div>
      </div>
      {children}
    </div>
  )
}

type SubSectionProps = {
  title: string
  dotColor?: 'indigo' | 'violet' | 'orange' | 'slate'
  children: React.ReactNode
}

export function SubSection({ title, dotColor = 'indigo', children }: SubSectionProps) {
  const dot = {
    indigo: 'var(--clr-coral)',
    violet: 'var(--clr-berry)',
    orange: 'var(--clr-honey)',
    slate: 'var(--clr-muted)',
  }[dotColor]
  return (
    <div className="dd-tpl-subwrap">
      <h3 className="dd-tpl-sub">
        <i style={{ ['--sc' as any]: dot }} />
        {title}
      </h3>
      {children}
    </div>
  )
}

type TextFieldProps = {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  help?: string
  accent?: 'indigo' | 'orange'
  icon?: React.ReactNode
}

export function TextField({ label, value, onChange, placeholder, help, accent = 'indigo', icon }: TextFieldProps) {
  return (
    <div className="dd-tpl-field">
      <label className="dd-tpl-lbl">
        {icon ? <span className="dd-inline-flex">{icon}</span> : null}
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="dd-tpl-input"
      />
      {help ? <p className="dd-tpl-help">{help}</p> : null}
    </div>
  )
}

type TextAreaProps = {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  accent?: 'indigo' | 'orange'
  help?: string
}

export function TextArea({ label, value, onChange, placeholder, rows = 3, accent = 'indigo', help }: TextAreaProps) {
  return (
    <div className="dd-tpl-field">
      <label className="dd-tpl-lbl">{label}</label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="dd-tpl-input dd-resize-y"
      />
      {help ? <p className="dd-tpl-help">{help}</p> : null}
    </div>
  )
}

type ColorFieldProps = {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  defaultValue?: string
  help?: string
  compact?: boolean
}

function isValidHex(v: string): boolean {
  const s = v.trim()
  if (!s) return false
  const norm = s.startsWith('#') ? s : '#' + s
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(norm)
}

export function ColorField({ label, value, onChange, placeholder, defaultValue, help, compact }: ColorFieldProps) {
  const displayValue = value || defaultValue || '#ffffff'
  const valid = isValidHex(displayValue)
  const swatch = valid ? displayValue : '#ffffff'
  return (
    <div className="dd-tpl-field">
      <label className="dd-tpl-lbl">
        <span className="dd-tpl-swatch" style={{ backgroundColor: swatch }} />
        {label}
      </label>
      <div className="dd-flex dd-items-center dd-gap-2">
        <div className="dd-tpl-colorbox">
          <input
            type="color"
            value={valid ? displayValue.toLowerCase() : '#ffffff'}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || '#000000'}
          className={`dd-tpl-input is-mono dd-flex-1 ${compact ? '' : ''}`}
        />
      </div>
      {help ? <p className="dd-tpl-help">{help}</p> : null}
    </div>
  )
}

type ColorPickerFieldProps = {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  defaultValue?: string
  help?: string
  /**
   * Quick-pick swatches shown under the picker. Each entry renders a clickable
   * circle that writes the value back through `onChange`. Passing an empty
   * array hides the row entirely.
   */
  presets?: string[]
  /**
   * When true, exposes a "Reset" button that clears the value back to the
   * default (or empty if no default is provided). Defaults to true.
   */
  allowReset?: boolean
}

/**
 * Color picker with optional preset swatches. Designed for use inside the
 * template editors — visually richer than the plain `ColorField` and built
 * around the same accent palette as the rest of the dashboard.
 */
export function ColorPickerField({
  label,
  value,
  onChange,
  placeholder,
  defaultValue,
  help,
  presets,
  allowReset = true,
}: ColorPickerFieldProps) {
  const displayValue = value || defaultValue || '#ffffff'
  const valid = /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(displayValue)
  const swatch = valid ? displayValue : '#ffffff'
  const hasPresets = Array.isArray(presets) && presets.length > 0
  return (
    <div className="dd-tpl-field">
      <div className="dd-flex dd-items-center dd-justify-between dd-gap-2">
        <label className="dd-tpl-lbl dd-min-w-0">
          <span className="dd-tpl-swatch" style={{ backgroundColor: swatch }} />
          <span className="dd-truncate">{label}</span>
        </label>
        {allowReset ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="dd-tpl-reset"
          >
            {t('common.reset', 'Reset')}
          </button>
        ) : null}
      </div>

      <div className="dd-flex dd-items-center dd-gap-2">
        <div className="dd-tpl-colorbox">
          <input
            type="color"
            value={valid ? displayValue.toLowerCase() : '#ffffff'}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || defaultValue || '#000000'}
          className="dd-tpl-input is-mono dd-flex-1"
        />
      </div>

      {hasPresets ? (
        <div className="dd-tpl-swatches">
          {presets!.map((preset) => {
            const isActive = (value || '').toLowerCase() === preset.toLowerCase()
            return (
              <button
                key={preset}
                type="button"
                title={preset}
                onClick={() => onChange(preset)}
                className={`dd-tpl-swatchdot dd-border dd-cursor-pointer ${isActive ? 'on' : ''}`}
                style={{ backgroundColor: preset }}
              />
            )
          })}
        </div>
      ) : null}

      {help ? <p className="dd-tpl-help">{help}</p> : null}
    </div>
  )
}

type ToastProps = {
  message: string
  kind: 'error' | 'success'
}

export function EditorToast({ message, kind }: ToastProps) {
  if (kind === 'error') {
    return (
      <div className="dd-tpl-toast is-error">
        <AlertTriangle className="dd-w-5 dd-h-5 dd-shrink-0" />
        {message}
      </div>
    )
  }
  return (
    <div className="dd-tpl-toast is-success">
      <CheckCircle2 className="dd-w-5 dd-h-5 dd-shrink-0" />
      {message}
    </div>
  )
}

type PreviewHeaderProps = {
  accent?: 'indigo' | 'orange'
  modeLabel?: string
}

export function PreviewHeader({ modeLabel }: PreviewHeaderProps) {
  return (
    <>
      <div className="dd-mb-4 dd-flex dd-items-center dd-gap-3">
        <span className="dd-tpl-ic dd-border">
          <Palette className="dd-w-5 dd-h-5" />
        </span>
        <div className="dd-flex-1">
          <h3 className="dd-tpl-card-ti">{t('admin.auth_security.live_preview', 'Live Preview')}</h3>
          <p className="dd-tpl-sub">{t('admin.templateEditor.previewNote', 'Changes appear in real-time')}</p>
        </div>
        {modeLabel ? (
          <span
            className="dd-tpl-mono"
            style={{
              background: 'var(--clr-ink)',
              color: 'var(--clr-honey)',
              borderRadius: 999,
              padding: '5px 12px',
              letterSpacing: '.1em',
            }}
          >
            {modeLabel}
          </span>
        ) : null}
      </div>
      <div
        className="dd-tpl-card dd-border dd-overflow-hidden"
        style={{ padding: 0, gap: 0 }}
      >
        <div
          className="dd-flex dd-items-center dd-gap-2"
          style={{ padding: '10px 16px', background: '#FFFDF6', borderBottom: '1px solid var(--clr-line)' }}
        >
          <span style={{ width: 10, height: 10, borderRadius: 999, background: 'var(--clr-berry)', opacity: .8 }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: 'var(--clr-honey)', opacity: .8 }} />
          <span style={{ width: 10, height: 10, borderRadius: 999, background: 'var(--clr-mint)', opacity: .8 }} />
          <span className="dd-tpl-mono" style={{ marginInlineStart: 8 }}>{t('common.preview', 'Preview')}</span>
        </div>
        <div style={{ height: '2.5rem' }} />
      </div>
    </>
  )
}

type SidebarButtonProps = {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  label: string
  accent?: 'indigo' | 'orange'
}

export function SidebarButton({ active, onClick, icon, label }: SidebarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`dd-tpl-nav dd-border dd-w-full dd-cursor-pointer ${active ? 'on' : ''}`}
    >
      <span className="dd-shrink-0 dd-flex">{icon}</span>
      <span className="dd-font-extrabold">{label}</span>
    </button>
  )
}

type HeaderBarProps = {
  title: string
  icon: React.ReactNode
  accent?: 'indigo' | 'orange'
  onBack?: () => void
  onReset: () => void
  onSave: () => void
  saving: boolean
  resetting: boolean
}

export function EditorHeaderBar({ title, icon, accent = 'indigo', onBack, onReset, onSave, saving, resetting }: HeaderBarProps) {
  return (
    <div className="dd-tpl-root dd-tpl-is-bar" style={{ direction: getUiDirSafe() }}>
      <div className="dd-tpl-header-in">
        <div className="dd-tpl-titlebox dd-min-w-0">
          {onBack ? (
            <span
              role="button"
              tabIndex={0}
              onClick={onBack}
              onKeyDown={(e) => { if (e.key === 'Enter') onBack() }}
              className="dd-tpl-btn is-icon dd-border dd-cursor-pointer"
            >
              <HeaderBackArrow />
            </span>
          ) : null}
          {icon ? <span className="dd-tpl-ic">{icon}</span> : null}
          <div className="dd-min-w-0">
            <h1 className="dd-tpl-h1">{title}</h1>
          </div>
        </div>
        <div className="dd-tpl-actions">
          <button
            type="button"
            onClick={onReset}
            disabled={resetting}
            className="dd-tpl-btn dd-border dd-cursor-pointer"
          >
            {resetting ? <span className="dd-tpl-spin dd-inline-block dd-w-4 dd-h-4 dd-rounded-full dd-border-2" style={{ borderColor: 'var(--clr-muted)', borderTopColor: 'transparent' }} /> : <RotateCcw className="dd-w-4 dd-h-4" />}
            <span className="dd-tpl-hide-md">{t('admin.templateEditor.reset', 'Reset')}</span>
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="dd-tpl-btn is-ink dd-border dd-cursor-pointer"
          >
            {saving ? <span className="dd-tpl-spin dd-inline-block dd-w-4 dd-h-4 dd-rounded-full dd-border-2" style={{ borderColor: 'rgba(251,246,236,.35)', borderTopColor: '#FBF6EC' }} /> : <Save className="dd-w-4 dd-h-4" />}
            <span className="dd-tpl-hide-sm">{t('common.save_changes', 'Save Changes')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

function HeaderBackArrow() {
  const rtl = getUiDirSafe() === 'rtl'
  const Icon = rtl ? ArrowRight : ArrowLeft
  return <Icon className="dd-w-5 dd-h-5" />
}

function getUiDirSafe(): 'ltr' | 'rtl' {
  try {
    return getUiDir()
  } catch {
    return 'ltr'
  }
}

type LoadingScreenProps = {
  accent?: 'indigo' | 'orange'
}

export function EditorLoadingScreen({ accent = 'indigo' }: LoadingScreenProps) {
  return (
    <div className="dd-tpl-loading">
      <div className="dd-tpl-loading-in">
        <span className="dd-tpl-loader" />
        <span className="dd-text-base dd-font-bold">{t('common.loading', 'Loading...')}</span>
      </div>
    </div>
  )
}

type FieldGridProps = {
  cols?: 1 | 2 | 3
  children: React.ReactNode
}

export function FieldGrid({ cols = 2, children }: FieldGridProps) {
  const colCls = cols === 3 ? 'cols-3' : cols === 1 ? '' : 'cols-2'
  return <div className={`dd-tpl-fgrid ${colCls}`}>{children}</div>
}

type FeatureToggleProps = {
  active: boolean
  onToggle: () => void
  label: string
  icon?: React.ReactNode
  accent?: 'indigo' | 'orange'
}

export function FeatureToggle({ active, onToggle, label, icon }: FeatureToggleProps) {
  return (
    <div className="dd-tpl-togglable">
      <span className="dd-tpl-tlbl">
        {icon}
        {label}
      </span>
      {/* Direction-aware toggle using CSS logical properties.
          insetInlineStart / insetInlineEnd automatically resolve to
          the correct physical side based on the inherited `dir`:
          - LTR: off=left(start), on=right(end)
          - RTL: off=right(start), on=left(end) */}
      <button
        type="button"
        onClick={onToggle}
        role="switch"
        aria-checked={active}
        className={`dd-tpl-switch dd-border dd-cursor-pointer ${active ? 'is-on' : ''}`}
        aria-label={label}
      >
        <i
          style={
            active
              ? { insetInlineEnd: '2px' }
              : { insetInlineStart: '2px' }
          }
        />
      </button>
    </div>
  )
}

export { Check, X }

type PreviewNoticeCardProps = {
  accent?: 'indigo' | 'orange'
}

export function PreviewNoticeCard({ accent = 'indigo' }: PreviewNoticeCardProps) {
  return (
    <div className="dd-tpl-notice dd-border">
      <Lightbulb className="dd-w-5 dd-h-5" />
      <p>
        {t('admin.templateEditor.previewNotice', 'For the full visual experience with animations and dynamic effects, save your changes and preview on the actual site page.')}
      </p>
    </div>
  )
}
