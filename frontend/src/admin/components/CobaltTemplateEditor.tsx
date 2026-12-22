import React, { useEffect, useState } from 'react'
import {
  Eye,
  EyeOff,
  LayoutTemplate,
  Palette,
  Sparkles,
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
  EditorLoadingScreen,
  TextField,
} from './editorControls'
import TemplateEditorFrame, { TemplateNavButton } from './TemplateEditorFrame'
import IconPickerModal from './IconPickerModal'
import { buildTemplateAuthPreviewUrl } from '../../utils/templatePreview'
import { getBrandIcon } from '../../shared/brandIcons'
import {
  createEmptyCobaltCustomization,
  getDefaultCobaltCustomization,
  mergeCobaltCustomization,
  normalizeCobaltCustomization,
  type CobaltCustomization,
} from '../../forms/AuthForm_Cobalt/customization'

type RuntimeConfig = {
  restUrl: string
  nonce: string
  adminUrl: string
  templateId: string
}

type EditorSection = 'brand' | 'theme'

function getConfig(): RuntimeConfig {
  const cfg = (window as any).DracoDeskPro || {}
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || ''),
    adminUrl: String(cfg.adminUrl || ''),
    templateId: String(cfg.templateEditorTemplate || 'cobalt_registration'),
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

function createDefaultDraft(): CobaltCustomization {
  return mergeCobaltCustomization(createEmptyCobaltCustomization(), getDefaultCobaltCustomization())
}

const BRAND_COLOR_PRESETS = [
  '#2563eb', '#1d4ed8', '#3b82f6', '#0f172a', '#1c1917',
  '#334155', '#4f46e5', '#6366f1', '#7c3aed', '#0ea5e9',
  '#0891b2', '#dc2626', '#be185d', '#15803d', '#f59e0b',
]

const BUTTON_TEXT_COLOR_PRESETS = [
  '#ffffff', '#f8fafc', '#fef3c7', '#0f172a', '#1c1917',
]

const PAGE_BG_PRESETS = [
  '#f9fafb', '#f3f4f6', '#f8fafc', '#f1f5f9',
  '#eef2ff', '#f5f3ff', '#ecfeff', '#f0fdfa',
  '#f0f9ff', '#fdf2f8', '#fff7ed', '#fefce8',
  '#f0fdf4', '#ffffff', '#0f172a', '#1e293b',
]

export default function CobaltTemplateEditor() {
  const cfg = getConfig()
  const [section, setSection] = useState<EditorSection>('brand')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [draft, setDraft] = useState<CobaltCustomization>(createDefaultDraft())
  const [iconPickerOpen, setIconPickerOpen] = useState(false)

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
        const saved = normalizeCobaltCustomization(json?.data?.customization)
        setDraft(mergeCobaltCustomization(defaults, saved))
      } catch {
        if (active) setError(t('admin.templateEditor.loadError', 'Failed to load editor data.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [cfg.restUrl, cfg.templateId])

  const update = (patch: Partial<CobaltCustomization>) => {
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
      if (!res.ok || !json?.success) throw new Error('save_failed')
      setSuccess(t('admin.templateEditor.saved', 'Saved successfully'))
      setTimeout(() => setSuccess(''), 2500)
      return true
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
    const url = buildTemplateAuthPreviewUrl('cobalt_registration')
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
      if (!res.ok || !json?.success) throw new Error('reset_failed')
      setDraft(createDefaultDraft())
      setSuccess(t('admin.templateEditor.resetSuccess', 'Reset to defaults'))
      setTimeout(() => setSuccess(''), 2500)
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

  const SelectedBrandIcon = getBrandIcon(draft.brandIcon)
  const showIconSettings = draft.brandMode === 'icon' || draft.brandMode === 'icon_text'
  const showTextSettings = draft.brandMode === 'text' || draft.brandMode === 'icon_text'

  const sidebar = (
    <>
      <TemplateNavButton
        active={section === 'brand'}
        onClick={() => setSection('brand')}
        icon={<Type className="dd-w-5 dd-h-5" />}
        label={t('admin.templateEditor.cobalt.brandCard', 'Brand mark')}
      />
      <TemplateNavButton
        active={section === 'theme'}
        onClick={() => setSection('theme')}
        icon={<Palette className="dd-w-5 dd-h-5" />}
        label={t('admin.templateEditor.theme', 'Theme')}
      />
    </>
  )

  if (loading) {
    return <EditorLoadingScreen accent="indigo" />
  }

  return (
    <TemplateEditorFrame
      title={t('admin.templateEditor.cobaltTitle', 'Cobalt Editor')}
      subtitle={t('admin.templateEditor.cobaltSubtitle', 'Customize the clean Cobalt registration form')}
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

      {section === 'brand' ? (
        <div className="dd-space-y-5">
          <PreviewNoticeCard accent="indigo" />

          <SectionCard
            title={t('admin.templateEditor.cobalt.brandCard', 'Brand mark')}
            icon={<Type className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.cobalt.brandCardDesc', 'The mark shown above the form title. Use an icon, your store name, or both.')}
          >
            <FeatureToggle
              active={draft.brandShow}
              onToggle={() => update({ brandShow: !draft.brandShow })}
              label={t('admin.templateEditor.cobalt.brandShow', 'Show brand mark')}
              icon={<Eye className="dd-w-4 dd-h-4" />}
            />

            {draft.brandShow ? (
              <>
                <SubSection title={t('admin.templateEditor.cobalt.brandMode', 'Display mode')} dotColor="indigo">
                  <div className="dd-tpl-seg dd-border">
                    <button
                      type="button"
                      onClick={() => update({ brandMode: 'icon' })}
                      className={`dd-tpl-segbtn ${draft.brandMode === 'icon' ? 'on' : ''}`}
                    >
                      {t('admin.templateEditor.mercato.perkIcon', 'Icon')}
                    </button>
                    <button
                      type="button"
                      onClick={() => update({ brandMode: 'text' })}
                      className={`dd-tpl-segbtn ${draft.brandMode === 'text' ? 'on' : ''}`}
                    >
                      {t('admin.templateEditor.cobalt.brandModeText', 'Text')}
                    </button>
                    <button
                      type="button"
                      onClick={() => update({ brandMode: 'icon_text' })}
                      className={`dd-tpl-segbtn ${draft.brandMode === 'icon_text' ? 'on' : ''}`}
                    >
                      {t('admin.templateEditor.cobalt.brandModeIconText', 'Icon + text')}
                    </button>
                  </div>
                </SubSection>

                <SubSection title={t('admin.templateEditor.cobalt.brandStyle', 'Decorative style')} dotColor="violet">
                  <div className="dd-tpl-seg dd-border">
                    <button
                      type="button"
                      onClick={() => update({ brandStyle: 'badge' })}
                      className={`dd-tpl-segbtn ${draft.brandStyle === 'badge' ? 'on' : ''}`}
                    >
                      {t('common.badge', 'Badge')}
                    </button>
                    <button
                      type="button"
                      onClick={() => update({ brandStyle: 'plain' })}
                      className={`dd-tpl-segbtn ${draft.brandStyle === 'plain' ? 'on' : ''}`}
                    >
                      {t('admin.templateEditor.cobalt.brandStylePlain', 'Plain')}
                    </button>
                    <button
                      type="button"
                      onClick={() => update({ brandStyle: 'ornament' })}
                      className={`dd-tpl-segbtn ${draft.brandStyle === 'ornament' ? 'on' : ''}`}
                    >
                      {t('admin.templateEditor.cobalt.brandStyleOrnament', 'Ornament')}
                    </button>
                    <button
                      type="button"
                      onClick={() => update({ brandStyle: 'underline' })}
                      className={`dd-tpl-segbtn ${draft.brandStyle === 'underline' ? 'on' : ''}`}
                    >
                      {t('common.underline', 'Underline')}
                    </button>
                  </div>
                </SubSection>

                {showIconSettings ? (
                  <SubSection title={t('admin.templateEditor.cobalt.brandIcon', 'Brand icon')} dotColor="indigo">
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen(true)}
                      className="dd-tpl-btn dd-border dd-w-full dd-cursor-pointer"
                      style={{ padding: '12px 16px', borderRadius: 13 }}
                    >
                      <div
                        className="dd-flex dd-items-center dd-justify-center dd-w-10 dd-h-10"
                        style={{ background: 'var(--clr-sand)', borderRadius: 10, border: '1px solid var(--clr-line)', color: 'var(--clr-coral-deep)', flexShrink: 0 }}
                      >
                        <SelectedBrandIcon size={22} />
                      </div>
                      <div className="dd-flex-1 dd-text-start dd-min-w-0">
                        <p className="dd-text-sm dd-font-extrabold dd-truncate" style={{ color: 'var(--clr-ink)' }}>
                          {draft.brandIcon || 'package'}
                        </p>
                        <p className="dd-tpl-help">
                          {t('admin.templateEditor.cobalt.chooseIcon', 'Click to choose another icon')}
                        </p>
                      </div>
                    </button>
                  </SubSection>
                ) : null}

                {showTextSettings ? (
                  <SubSection title={t('admin.templateEditor.cobalt.brandText', 'Brand text')} dotColor="violet">
                    <TextField
                      label={t('admin.templateEditor.cobalt.brandTextLabel', 'Store name or short text')}
                      value={draft.brandText || ''}
                      onChange={(v) => update({ brandText: v.slice(0, 60) })}
                      placeholder={t('admin.templateEditor.brandTitlePlaceholder', 'e.g. My Store')}
                      help={t('admin.templateEditor.cobalt.brandTextHelp', 'Shown as the decorative brand mark. Maximum 60 characters.')}
                    />
                  </SubSection>
                ) : null}

                <SubSection title={t('admin.templateEditor.cobalt.brandColors', 'Brand colors')} dotColor="violet">
                  <FieldGrid cols={1}>
                    <ColorPickerField
                      label={t('admin.templateEditor.cobalt.brandColor', 'Brand color')}
                      value={String(draft.brandColor || '')}
                      onChange={(v) => update({ brandColor: v })}
                      placeholder="#2563eb"
                      defaultValue="#2563eb"
                      presets={BRAND_COLOR_PRESETS}
                      help={t('admin.templateEditor.cobalt.brandColorHelp', 'Used for the icon, badge background, and decorative lines. The badge content color is chosen automatically for contrast.')}
                    />
                  </FieldGrid>
                </SubSection>
              </>
            ) : (
              <div className="dd-tpl-notice dd-border">
                <EyeOff className="dd-w-5 dd-h-5" />
                <p className="dd-text-sm dd-font-bold dd-leading-relaxed">
                  {t('admin.templateEditor.cobalt.brandHiddenHelp', 'When hidden, the form starts directly with the title.')}
                </p>
              </div>
            )}
          </SectionCard>
        </div>
      ) : (
        <div className="dd-space-y-5">
          <PreviewNoticeCard accent="indigo" />

          <SectionCard
            title={t('admin.templateEditor.cobalt.buttonCard', 'Submit button colors')}
            icon={<Sparkles className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.cobalt.buttonCardDesc', 'Customize the main "Continue" / "Create account" button.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('common.button_background', 'Button background')}
                value={String(draft.buttonColor || '')}
                onChange={(v) => update({ buttonColor: v })}
                placeholder="#2563eb"
                defaultValue="#2563eb"
                presets={BRAND_COLOR_PRESETS}
                help={t('admin.templateEditor.cobalt.buttonColorHelp', 'Leave empty to use the default blue.')}
              />
              <ColorPickerField
                label={t('common.button_text_color', 'Button text color')}
                value={String(draft.buttonTextColor || '')}
                onChange={(v) => update({ buttonTextColor: v })}
                placeholder="#ffffff"
                defaultValue="#ffffff"
                presets={BUTTON_TEXT_COLOR_PRESETS}
                help={t('admin.templateEditor.cobalt.buttonTextColorHelp', 'Color of the button label text.')}
              />
            </FieldGrid>
          </SectionCard>

          <SectionCard
            title={t('common.accent_color', 'Accent color')}
            icon={<Palette className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.cobalt.accentCardDesc', 'Used for the "Forgot password?" link, focus rings, and active states.')}
          >
            <FieldGrid>
              <ColorPickerField
                label={t('common.accent_color', 'Accent color')}
                value={String(draft.accentColor || '')}
                onChange={(v) => update({ accentColor: v })}
                placeholder="#2563eb"
                defaultValue="#2563eb"
                presets={BRAND_COLOR_PRESETS}
                help={t('admin.templateEditor.cobalt.buttonColorHelp', 'Leave empty to use the default blue.')}
              />
            </FieldGrid>
          </SectionCard>

          <SectionCard
            title={t('common.page_background', 'Page background')}
            icon={<LayoutTemplate className="dd-w-5 dd-h-5" />}
            description={t('admin.templateEditor.cobalt.pageBgCardDesc', 'Choose a gradient, a solid color, or a transparent page that shows the website background.')}
          >
            <SubSection title={t('common.background_mode', 'Background mode')} dotColor="indigo">
              <div className="dd-tpl-seg dd-border">
                <button
                  type="button"
                  onClick={() => update({ pageBgMode: 'gradient' })}
                  className={`dd-tpl-segbtn ${(draft.pageBgMode || 'gradient') === 'gradient' ? 'on' : ''}`}
                >
                  {t('common.gradient_two_colors', 'Gradient (2 colors)')}
                </button>
                <button
                  type="button"
                  onClick={() => update({ pageBgMode: 'solid' })}
                  className={`dd-tpl-segbtn ${draft.pageBgMode === 'solid' ? 'on' : ''}`}
                >
                  {t('common.single_color', 'Solid color')}
                </button>
                <button
                  type="button"
                  onClick={() => update({ pageBgMode: 'transparent' })}
                  className={`dd-tpl-segbtn ${draft.pageBgMode === 'transparent' ? 'on' : ''}`}
                >
                  {t('admin.templateEditor.prism.pageBgTransparent', 'Transparent')}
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
                        onChange={(v) => update({ pageBgColor1: v })}
                        placeholder="#f9fafb"
                        defaultValue="#f9fafb"
                        presets={PAGE_BG_PRESETS}
                        help={t('common.top_color_page_gradient', 'Top color of the page gradient.')}
                      />
                      <ColorPickerField
                        label={t('common.second_color', 'Second color')}
                        value={String(draft.pageBgColor2 || '')}
                        onChange={(v) => update({ pageBgColor2: v })}
                        placeholder="#f3f4f6"
                        defaultValue="#f3f4f6"
                        presets={PAGE_BG_PRESETS}
                        help={t('common.bottom_color_page_gradient', 'Bottom color of the page gradient.')}
                      />
                    </>
                  ) : (
                    <ColorPickerField
                      label={t('common.first_color', 'Page color')}
                      value={String(draft.pageBgColor1 || '')}
                      onChange={(v) => update({ pageBgColor1: v })}
                      placeholder="#f9fafb"
                      defaultValue="#f9fafb"
                      presets={PAGE_BG_PRESETS}
                      help={t('admin.templateEditor.cobalt.pageBgColor1SolidHelp', 'Single background color used for the whole page.')}
                    />
                  )}
                </FieldGrid>
              </SubSection>
            ) : (
              <div className="dd-tpl-notice dd-border">
                <LayoutTemplate className="dd-w-5 dd-h-5" />
                <p className="dd-text-sm dd-font-bold dd-leading-relaxed">
                  {t('admin.templateEditor.cobalt.pageBgTransparentHelp', "When enabled, the form is rendered on top of your website's regular page background.")}
                </p>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      <IconPickerModal
        isOpen={iconPickerOpen}
        selectedIcon={draft.brandIcon}
        onSelect={(name) => {
          update({ brandIcon: name })
          setIconPickerOpen(false)
        }}
        onClose={() => setIconPickerOpen(false)}
      />
    </TemplateEditorFrame>
  )
}
