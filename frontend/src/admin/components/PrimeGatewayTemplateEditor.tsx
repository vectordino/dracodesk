import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Eye,
  EyeOff,
  LayoutTemplate,
  Palette,
  Sparkles,
} from 'lucide-react'
import { t } from '../../shared/i18n'
import {
  ColorPickerField,
  EditorToast,
  FieldGrid,
  PreviewNoticeCard,
  SectionCard,
  SubSection,
  EditorLoadingScreen,
} from './editorControls'
import TemplateEditorFrame, { TemplateNavButton } from './TemplateEditorFrame'
import { buildTemplateAuthPreviewUrl } from '../../utils/templatePreview'
import {
  createEmptyPrimeGatewayCustomization,
  getDefaultPrimeGatewayCustomization,
  mergePrimeGatewayCustomization,
  normalizePrimeGatewayCustomization,
  type PrimeGatewayCustomization,
} from '../../forms/AuthForm_Prime_Gateway/customization'

type RuntimeConfig = {
  restUrl: string
  nonce: string
  adminUrl: string
  templateId: string
}

function getConfig(): RuntimeConfig {
  const cfg = (window as any).DracoDeskPro || {}
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || ''),
    adminUrl: String(cfg.adminUrl || ''),
    templateId: String(cfg.templateEditorTemplate || 'prime_gateway_registration'),
  }
}

function buildRestUrl(base: string, route: string) {
  const u = new URL(String(base))
  const r = route.replace(/^\/+/, '')
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/'
    const joined = (v.endsWith('/') ? v : `${v}/`) + r
    u.searchParams.set('rest_route', joined)
  } else {
    const path = u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`
    u.pathname = `${path}${r}`
  }
  return u.toString()
}

async function adminFetch(url: string, init: RequestInit = {}) {
  const cfg = getConfig()
  const headers = new Headers(init.headers || {})
  if (!headers.has('X-WP-Nonce')) headers.set('X-WP-Nonce', cfg.nonce)
  if (!headers.has('Content-Type') && init.body) headers.set('Content-Type', 'application/json')
  return fetch(url, { ...init, headers, credentials: 'include' })
}

function createDefaultDraft(): PrimeGatewayCustomization {
  return mergePrimeGatewayCustomization(createEmptyPrimeGatewayCustomization(), getDefaultPrimeGatewayCustomization())
}

const BUTTON_COLOR_PRESETS = [
  '#0f172a', '#1c1917', '#334155', '#1e293b',
  '#4f46e5', '#6366f1', '#7c3aed', '#0ea5e9',
  '#0891b2', '#dc2626', '#be185d', '#15803d',
  '#f59e0b', '#ffffff',
]

const ACCENT_COLOR_PRESETS = [
  '#0f172a', '#1c1917', '#334155', '#475569',
  '#4f46e5', '#6366f1', '#7c3aed', '#0ea5e9',
  '#0891b2', '#dc2626', '#be185d', '#15803d',
  '#f59e0b',
]

const HEADER_COLOR_PRESETS = [
  '#0f172a', '#1c1917', '#334155', '#1e293b',
  '#4f46e5', '#6366f1', '#7c3aed', '#0ea5e9',
  '#0891b2', '#dc2626', '#be185d', '#15803d',
]

const HEADER_TEXT_COLOR_PRESETS = [
  '#ffffff', '#f8fafc', '#f1f5f9', '#e2e8f0',
  '#fef3c7', '#fefce8', '#0f172a', '#1c1917',
]

const PAGE_BG_PRESETS = [
  '#f8fafc', '#f1f5f9', '#eef2ff', '#f5f3ff',
  '#ecfeff', '#f0fdfa', '#f0f9ff', '#fdf2f8',
  '#fff7ed', '#fefce8', '#f0fdf4', '#ffffff',
  '#0f172a', '#1e293b', '#1e1b4b',
]

export default function PrimeGatewayTemplateEditor() {
  const cfg = getConfig()
  const [section, setSection] = useState<'general' | 'theme'>('general')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [draft, setDraft] = useState<PrimeGatewayCustomization>(createDefaultDraft())

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/template-customizations/${cfg.templateId}`)
        const res = await adminFetch(url)
        const json = await res.json().catch(() => ({}))
        if (!active) return
        const defaults = createDefaultDraft()
        const saved = normalizePrimeGatewayCustomization(json?.data?.customization)
        setDraft(mergePrimeGatewayCustomization(defaults, saved))
      } catch {
        if (active) setError(t('admin.templateEditor.loadError', 'Failed to load editor data.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [cfg.restUrl, cfg.templateId])

  const updateGeneral = (patch: Partial<PrimeGatewayCustomization>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
    setSuccess('')
  }

  const performSave = async (): Promise<boolean> => {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/template-customizations/${cfg.templateId}`)
      const res = await adminFetch(url, {
        method: 'POST',
        body: JSON.stringify({ customization: draft }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json?.success) {
        setSuccess(t('admin.templateEditor.saved', 'Saved successfully'))
        setTimeout(() => setSuccess(''), 2500)
        return true
      }
      setError(json?.message || t('admin.templateEditor.saveError', 'Failed to save'))
      return false
    } catch {
      setError(t('admin.templateEditor.saveError', 'Failed to save'))
      return false
    } finally {
      setSaving(false)
    }
  }

  const handlePreview = async () => {
    setPreviewing(true)
    const win = window.open('', '_blank')
    const ok = await performSave()
    if (!ok) {
      setSuccess('')
      setError(t('admin.templateEditor.previewSaveFailed', 'Could not save the changes, so the preview may not include the latest edits.'))
    } else {
      setSuccess(t('admin.templateEditor.previewSaved', 'Changes saved before opening the preview.'))
      setTimeout(() => setSuccess(''), 3000)
    }
    setPreviewing(false)
    const url = buildTemplateAuthPreviewUrl('prime_gateway_registration')
    if (win) {
      win.location.href = url
    } else {
      window.open(url, '_blank', 'noopener')
    }
  }

  const handleReset = async () => {
    if (!window.confirm(t('admin.templateEditor.confirmReset', 'Reset to defaults? This will clear all customizations.'))) return
    setResetting(true)
    setError('')
    setSuccess('')
    try {
      const url = buildRestUrl(cfg.restUrl, `dracodesk/v1/admin/template-customizations/${cfg.templateId}/reset`)
      const res = await adminFetch(url, { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json?.success) {
        setDraft(createDefaultDraft())
        setSuccess(t('admin.templateEditor.resetSuccess', 'Reset to defaults'))
        setTimeout(() => setSuccess(''), 2500)
      } else {
        setError(json?.message || t('admin.templateEditor.resetError', 'Failed to reset'))
      }
    } catch {
      setError(t('admin.templateEditor.resetError', 'Failed to reset'))
    } finally {
      setResetting(false)
    }
  }

  const goBack = () => {
    try {
      const url = new URL(cfg.adminUrl || '/wp-admin/admin.php?page=dracodesk', window.location.origin)
      if (!url.searchParams.get('page')) url.searchParams.set('page', 'dracodesk')
      window.location.href = url.toString()
    } catch {
      window.location.href = '/wp-admin/admin.php?page=dracodesk'
    }
  }

  const sidebar = (
    <>
      <TemplateNavButton
        active={section === 'general'}
        onClick={() => setSection('general')}
        icon={<LayoutTemplate className="dd-w-5 dd-h-5" />}
        label={t('common.general', 'General')}
      />
      <TemplateNavButton
        active={section === 'theme'}
        onClick={() => setSection('theme')}
        icon={<Palette className="dd-w-5 dd-h-5" />}
        label={t('common.template_colors', 'Theme colors')}
      />
    </>
  )

  if (loading) {
    return <EditorLoadingScreen accent="indigo" />
  }

  return (
    <TemplateEditorFrame
      title={t('admin.templateEditor.primeTitle', 'Prime Gateway Editor')}
      subtitle={t('admin.templateEditor.primeSubtitle', 'Customize the minimal Prime Gateway registration form')}
      icon={<ArrowRight className="dd-w-5 dd-h-5" />}
      saving={saving}
      resetting={resetting}
      previewing={previewing}
      onBack={goBack}
      onPreview={handlePreview}
      onSave={() => void performSave()}
      onReset={handleReset}
      sidebar={sidebar}
    >
      {(error || success) && (
        <div className="dd-space-y-2">
          {error ? <EditorToast message={error} kind="error" /> : null}
          {success ? <EditorToast message={success} kind="success" /> : null}
        </div>
      )}

      {section === 'general' ? (
        <div className="dd-space-y-5">
          <PreviewNoticeCard accent="indigo" />

          <SectionCard
            title={t('common.page_background', 'Page background')}
            icon={<LayoutTemplate className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.prime.pageBgCardDesc', "Customize the soft slate page behind the form card. Choose a gradient, a solid color, or make the page transparent so the website background shows through.")}
          >
            <SubSection title={t('common.background_mode', 'Background mode')} dotColor="indigo">
              <div className="dd-tpl-seg dd-border">
                <button
                  type="button"
                  onClick={() => updateGeneral({ pageBgMode: 'gradient' })}
                  className={`dd-tpl-segbtn ${(draft.pageBgMode || 'gradient') === 'gradient' ? 'on' : ''}`}
                >
                  {t('common.gradient_two_colors', 'Gradient (2 colors)')}
                </button>
                <button
                  type="button"
                  onClick={() => updateGeneral({ pageBgMode: 'solid' })}
                  className={`dd-tpl-segbtn ${draft.pageBgMode === 'solid' ? 'on' : ''}`}
                >
                  {t('common.single_color', 'Solid color')}
                </button>
                <button
                  type="button"
                  onClick={() => updateGeneral({ pageBgMode: 'transparent' })}
                  className={`dd-tpl-segbtn ${draft.pageBgMode === 'transparent' ? 'on' : ''}`}
                >
                  {t('common.transparent_site_background', 'Transparent (use site background)')}
                </button>
              </div>
            </SubSection>

            {draft.pageBgMode !== 'transparent' ? (
              <SubSection title={t('common.background_colors', 'Background colors')} dotColor="violet">
                <FieldGrid>
                  {(draft.pageBgMode || 'gradient') === 'gradient' ? (
                    <>
                      <ColorPickerField
                        label={t('common.first_color', 'First color')}
                        value={String(draft.pageBgColor1 || '')}
                        onChange={(v) => updateGeneral({ pageBgColor1: v })}
                        placeholder="#f8fafc"
                        defaultValue="#f8fafc"
                        presets={PAGE_BG_PRESETS}
                        help={t('common.top_color_page_gradient', 'Top color of the page gradient.')}
                      />
                      <ColorPickerField
                        label={t('common.second_color', 'Second color')}
                        value={String(draft.pageBgColor2 || '')}
                        onChange={(v) => updateGeneral({ pageBgColor2: v })}
                        placeholder="#f1f5f9"
                        defaultValue="#f1f5f9"
                        presets={PAGE_BG_PRESETS}
                        help={t('common.bottom_color_page_gradient', 'Bottom color of the page gradient.')}
                      />
                    </>
                  ) : (
                    <ColorPickerField
                      label={t('common.first_color', 'Page color')}
                      value={String(draft.pageBgColor1 || '')}
                      onChange={(v) => updateGeneral({ pageBgColor1: v })}
                      placeholder="#f8fafc"
                      defaultValue="#f8fafc"
                      presets={PAGE_BG_PRESETS}
                      help={t('common.single_background_color_entire_page', 'Single background color used for the whole page.')}
                    />
                  )}
                </FieldGrid>
              </SubSection>
            ) : (
              <div className="dd-tpl-notice dd-border">
                <LayoutTemplate className="dd-w-5 dd-h-5" />
                <p className="dd-text-sm dd-font-bold dd-leading-relaxed">
                  {t('common.when_option_enabled_form_appears', "When this option is enabled the form is rendered on top of your website's regular page background.")}
                </p>
              </div>
            )}
          </SectionCard>

          <SectionCard
            title={t('admin.templateEditor.prime.headerCard', 'Header text')}
            icon={<LayoutTemplate className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.prime.headerCardDesc', 'Display an optional custom badge above the form title. Leave empty to show nothing.')}
          >
            <SubSection title={t('admin.templateEditor.prime.headerVisibility', 'Visibility')} dotColor="indigo">
              <div className="dd-tpl-seg dd-border">
                <button
                  type="button"
                  onClick={() => updateGeneral({ showHeaderText: true })}
                  className={`dd-tpl-segbtn ${draft.showHeaderText ? 'on' : ''}`}
                >
                  <span className="dd-flex dd-items-center dd-gap-2">
                    <Eye className="dd-w-4 dd-h-4" />
                    {t('auth.mercato.carousel.show', 'Show')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => updateGeneral({ showHeaderText: false })}
                  className={`dd-tpl-segbtn ${!draft.showHeaderText ? 'on' : ''}`}
                >
                  <span className="dd-flex dd-items-center dd-gap-2">
                    <EyeOff className="dd-w-4 dd-h-4" />
                    {t('admin.templateEditor.prime.headerHide', 'Hide')}
                  </span>
                </button>
              </div>
            </SubSection>

            {draft.showHeaderText && (
              <SubSection title={t('admin.templateEditor.prime.headerCard', 'Header text')} dotColor="violet">
                <div className="dd-tpl-field">
                  <label className="dd-tpl-lbl">
                    {t('admin.templateEditor.prime.headerTextLabel', 'Text to display')}
                  </label>
                  <input
                    type="text"
                    value={draft.headerText || ''}
                    onChange={(e) => updateGeneral({ headerText: e.target.value })}
                    placeholder={t('admin.templateEditor.prime.headerTextPlaceholder', 'e.g. My Website')}
                    maxLength={50}
                    className="dd-tpl-input"
                  />
                  <p className="dd-tpl-help">
                    {t('admin.templateEditor.prime.headerTextHelp', 'Leave empty to show no badge above the title. Maximum 50 characters.')}
                  </p>
                </div>
              </SubSection>
            )}

            {draft.showHeaderText && (
              <SubSection title={t('admin.templateEditor.prime.headerColors', 'Header colors')} dotColor="violet">
                <FieldGrid>
                  <ColorPickerField
                    label={t('admin.templateEditor.prime.headerBgColor', 'Badge background')}
                    value={String(draft.headerBgColor || '')}
                    onChange={(v) => updateGeneral({ headerBgColor: v })}
                    placeholder="#0f172a"
                    defaultValue="#0f172a"
                    presets={HEADER_COLOR_PRESETS}
                    help={t('admin.templateEditor.prime.headerBgColorHelp', 'Leave empty to use the default dark gradient.')}
                  />
                  <ColorPickerField
                    label={t('admin.templateEditor.prime.headerTextColor', 'Badge text color')}
                    value={String(draft.headerTextColor || '')}
                    onChange={(v) => updateGeneral({ headerTextColor: v })}
                    placeholder="#ffffff"
                    defaultValue="#ffffff"
                    presets={HEADER_TEXT_COLOR_PRESETS}
                    help={t('admin.templateEditor.prime.headerTextColorHelp', 'Color of the text inside the header badge.')}
                  />
                </FieldGrid>
              </SubSection>
            )}
          </SectionCard>
        </div>
      ) : (
        <div className="dd-space-y-5">
          <PreviewNoticeCard accent="indigo" />

          <SectionCard
            title={t('common.signup_button_colors', 'Submit button colors')}
            icon={<Sparkles className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.aura.buttonCardDesc', 'Customize the main "Create account" / "Log in" button. Leave empty to use the default dark slate.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('common.button_background', 'Button background')}
                value={String(draft.buttonColor || '')}
                onChange={(v) => updateGeneral({ buttonColor: v })}
                placeholder="#0f172a"
                defaultValue="#0f172a"
                presets={BUTTON_COLOR_PRESETS}
                help={t('admin.templateEditor.aura.buttonColorHelp', 'Leave empty to use the default dark slate.')}
              />
              <ColorPickerField
                label={t('common.button_text_color', 'Button text color')}
                value={String(draft.buttonTextColor || '')}
                onChange={(v) => updateGeneral({ buttonTextColor: v })}
                placeholder="#ffffff"
                defaultValue="#ffffff"
                presets={['#ffffff', '#f8fafc', '#fef3c7', '#0f172a', '#1c1917']}
                help={t('common.text_color_button_label', 'Color of the button label text.')}
              />
            </FieldGrid>
          </SectionCard>

          <SectionCard
            title={t('common.accent_color', 'Accent color')}
            icon={<Palette className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.prime.accentCardDesc', 'Used for the "Forgot password?" link, focus rings, and the active state in the country dropdown.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('common.accent_color', 'Accent color')}
                value={String(draft.accentColor || '')}
                onChange={(v) => updateGeneral({ accentColor: v })}
                placeholder="#0f172a"
                defaultValue="#0f172a"
                presets={ACCENT_COLOR_PRESETS}
                help={t('admin.templateEditor.aura.accentColorHelp', 'Leave empty to use the default slate-900.')}
              />
            </FieldGrid>
          </SectionCard>
        </div>
      )}
    </TemplateEditorFrame>
  )
}
