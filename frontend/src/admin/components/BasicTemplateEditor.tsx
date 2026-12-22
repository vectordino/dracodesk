import React, { useEffect, useMemo, useState } from 'react'
import {
  Eye,
  LayoutTemplate,
  Palette,
  Sparkles,
  Sun,
  Type,
} from 'lucide-react'
import { t } from '../../shared/i18n'
import {
  ColorPickerField,
  EditorToast,
  FeatureToggle,
  FieldGrid,
  PreviewNoticeCard,
  SectionCard,
  SubSection,
  TextField,
  EditorLoadingScreen,
} from './editorControls'
import TemplateEditorFrame, { TemplateNavButton } from './TemplateEditorFrame'
import { buildTemplateAuthPreviewUrl } from '../../utils/templatePreview'
import {
  createEmptyBasicCustomization,
  getDefaultBasicCustomization,
  mergeBasicCustomization,
  normalizeBasicCustomization,
  type BasicCustomization,
} from '../../forms/AuthForm_basic/customization'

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
    templateId: String(cfg.templateEditorTemplate || 'basic_registration'),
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

function createDefaultDraft(): BasicCustomization {
  return mergeBasicCustomization(createEmptyBasicCustomization(), getDefaultBasicCustomization())
}

const BUTTON_COLOR_PRESETS = [
  '#1c1917', '#292524', '#44403c', '#0f172a', '#b5533c',
  '#9c4430', '#0f766e', '#115e59', '#4d7c0f', '#a16207',
  '#ffffff',
]

const ACCENT_COLOR_PRESETS = [
  '#b5533c', '#9c4430', '#0f766e', '#115e59', '#a16207',
  '#4d7c0f', '#1c1917', '#44403c', '#0f172a', '#0891b2', '#be123c',
]

const GLOW_COLOR_PRESETS = [
  '#dcc39f', '#e8cfa8', '#d9b48f', '#f2ddbe', '#d6d3c5',
  '#c6cfc3', '#b8c9c5', '#e0c5b1', '#cdbba4', '#f0e3cd',
]

const BRAND_COLOR_PRESETS = [
  '#1c1917', '#44403c', '#78716c', '#b5533c', '#9c4430',
  '#0f766e', '#115e59', '#a16207', '#4d7c0f', '#ffffff',
]

const PAGE_BG_PRESETS = [
  '#ffffff', '#f9f5ec', '#f5eee3', '#fbf8f2', '#f4ede2', '#efe8dc',
  '#faf8f4', '#f1ece3', '#e9e2d4', '#f5f3ef',
  '#1c1917', '#292524',
]

export default function BasicTemplateEditor() {
  const cfg = getConfig()
  const [section, setSection] = useState<'general' | 'theme'>('general')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [draft, setDraft] = useState<BasicCustomization>(createDefaultDraft())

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
        const saved = normalizeBasicCustomization(json?.data?.customization)
        setDraft(mergeBasicCustomization(defaults, saved))
      } catch {
        if (active) setError(t('admin.templateEditor.loadError', 'Failed to load editor data.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [cfg.restUrl, cfg.templateId])

  const updateGeneral = (patch: Partial<BasicCustomization>) => {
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
    const url = buildTemplateAuthPreviewUrl('basic_registration')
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
      title={t('admin.templateEditor.basicTitle', 'Basic Glow Editor')}
      subtitle={t('admin.templateEditor.basicSubtitle', 'Customize the elegant Basic Glow registration form')}
      icon={<Sparkles className="dd-w-5 dd-h-5" />}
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
            title={t('common.brand_identity', 'Brand identity')}
            icon={<Sparkles className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.basic.brandCardDesc', 'Optional small brand label shown above the form title inside the card.')}
          >
            <FeatureToggle
              active={draft.showBrand}
              onToggle={() => updateGeneral({ showBrand: !draft.showBrand })}
              label={t('admin.templateEditor.basic.showBrandBlock', 'Show brand label')}
              icon={<Eye className="dd-w-4 dd-h-4" />}
            />

            <SubSection title={t('admin.templateEditor.basic.brandText', 'Brand label')} dotColor="indigo">
              <FieldGrid>
                <TextField
                  label={t('admin.templateEditor.basic.brandTitleLabel', 'Brand label text')}
                  value={draft.brandTitle}
                  onChange={(v) => updateGeneral({ brandTitle: v })}
                  placeholder={t('admin.templateEditor.basic.brandTitlePlaceholder', 'e.g., ACME STORE')}
                  icon={<Type className="dd-w-4 dd-h-4" />}
                  help={
                    draft.showBrand
                      ? t('admin.templateEditor.basic.brandTitleHelp', 'Shown as a small uppercase label above the form title.')
                      : t('admin.templateEditor.basic.brandTitleHelpOff', 'The brand label is hidden. Enable it above to show it.')
                  }
                />
                <ColorPickerField
                  label={t('admin.templateEditor.basic.brandTitleColor', 'Brand label color')}
                  value={String(draft.brandTitleColor || '')}
                  onChange={(v) => updateGeneral({ brandTitleColor: v })}
                  placeholder="#1c1917"
                  defaultValue="#1c1917"
                  presets={BRAND_COLOR_PRESETS}
                  help={t('admin.templateEditor.basic.brandTitleColorHelp', 'Leave empty to use the default ink color.')}
                />
              </FieldGrid>
            </SubSection>
          </SectionCard>

          <SectionCard
            title={t('common.page_background', 'Page background')}
            icon={<LayoutTemplate className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.basic.pageBgCardDesc', 'Customize the soft indigo page behind the form card. Choose a gradient, a solid color, or make the page transparent so the website background shows through.')}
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
                        placeholder="#ffffff"
                        defaultValue="#ffffff"
                        presets={PAGE_BG_PRESETS}
                        help={t('admin.templateEditor.basic.pageBgColor1Help', 'First color of the page gradient.')}
                      />
                      <ColorPickerField
                        label={t('common.second_color', 'Second color')}
                        value={String(draft.pageBgColor2 || '')}
                        onChange={(v) => updateGeneral({ pageBgColor2: v })}
                        placeholder="#ffffff"
                        defaultValue="#ffffff"
                        presets={PAGE_BG_PRESETS}
                        help={t('admin.templateEditor.basic.pageBgColor2Help', 'Second color of the page gradient.')}
                      />
                    </>
                  ) : (
                    <ColorPickerField
                      label={t('common.first_color', 'Page color')}
                      value={String(draft.pageBgColor1 || '')}
                      onChange={(v) => updateGeneral({ pageBgColor1: v })}
                      placeholder="#ffffff"
                      defaultValue="#ffffff"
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
        </div>
      ) : (
        <div className="dd-space-y-5">
          <PreviewNoticeCard accent="indigo" />

          <SectionCard
            title={t('common.signup_button_colors', 'Submit button colors')}
            icon={<Sparkles className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.basic.buttonCardDesc', 'Customize the main "Create account" / "Log in" button. Leave empty to use the default ink button.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('common.button_background', 'Button background')}
                value={String(draft.buttonColor || '')}
                onChange={(v) => updateGeneral({ buttonColor: v })}
                placeholder="#1c1917"
                defaultValue="#1c1917"
                presets={BUTTON_COLOR_PRESETS}
                help={t('admin.templateEditor.basic.buttonColorHelp', 'Leave empty to use the default ink button.')}
              />
              <ColorPickerField
                label={t('common.button_text_color', 'Button text color')}
                value={String(draft.buttonTextColor || '')}
                onChange={(v) => updateGeneral({ buttonTextColor: v })}
                placeholder="#faf7f0"
                defaultValue="#faf7f0"
                presets={['#faf7f0', '#ffffff', '#fef3c7', '#1c1917', '#e7e5e4']}
                help={t('common.text_color_button_label', 'Color of the button label text.')}
              />
            </FieldGrid>
          </SectionCard>

            <SectionCard
            title={t('common.accent_color', 'Accent color')}
            icon={<Palette className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.basic.accentCardDesc', 'Used for the top accent line, focus rings, links, and the checkbox.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('common.accent_color', 'Accent color')}
                value={String(draft.accentColor || '')}
                onChange={(v) => updateGeneral({ accentColor: v })}
                placeholder="#b5533c"
                defaultValue="#b5533c"
                presets={ACCENT_COLOR_PRESETS}
                help={t('admin.templateEditor.basic.accentColorHelp', 'Leave empty to use the default warm terracotta accent.')}
              />
            </FieldGrid>
          </SectionCard>

          <SectionCard
            title={t('admin.templateEditor.glowEffect', 'Glow effect')}
            icon={<Sun className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.basic.glowCardDesc', 'The decorative blurred circles behind the form card. Use the slider to control its strength.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('admin.templateEditor.glowColor', 'Glow color')}
                value={String(draft.glowColor || '')}
                onChange={(v) => updateGeneral({ glowColor: v })}
                placeholder="#dcc39f"
                defaultValue="#dcc39f"
                presets={GLOW_COLOR_PRESETS}
                help={t('admin.templateEditor.basic.glowColorHelp', 'Color of the warm light shapes behind the form.')}
              />
              <div className="dd-tpl-field">
                <label className="dd-tpl-lbl">
                  {t('admin.templateEditor.glowOpacity', 'Glow opacity')}
                </label>
                <div className="dd-flex dd-items-center dd-gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={draft.glowOpacity ?? 35}
                    onChange={(e) => updateGeneral({ glowOpacity: Number(e.target.value) })}
                    className="dd-tpl-range dd-flex-1"
                    style={{ ['--rc' as any]: draft.accentColor || 'var(--clr-coral)' }}
                  />
                  <span className="dd-tpl-rangeval">
                    {draft.glowOpacity ?? 35}%
                  </span>
                </div>
                <p className="dd-tpl-help">
                  {t('admin.templateEditor.basic.glowOpacityHelp', 'How strong the glow appears behind the card (0 = hidden, 100 = fully opaque).')}
                </p>
              </div>
            </FieldGrid>
          </SectionCard>
        </div>
      )}
    </TemplateEditorFrame>
  )
}
