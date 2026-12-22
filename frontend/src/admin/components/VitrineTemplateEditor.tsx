import React, { useEffect, useState } from 'react'
import { LayoutTemplate, Palette, Rocket, Sparkles, Type } from 'lucide-react'
import { t } from '../../shared/i18n'
import {
  ColorField,
  EditorToast,
  FeatureToggle,
  FieldGrid,
  SectionCard,
  SubSection,
  TextArea,
  TextField,
} from './editorControls'
import TemplateEditorFrame, { TemplateNavButton } from './TemplateEditorFrame'
import VitrineIconPicker from './VitrineIconPicker'
import { buildTemplateAuthPreviewUrl } from '../../utils/templatePreview'
import { createEmptyVitrineCustomization, mergeVitrineCustomization, normalizeVitrineCustomization, type VitrineCustomization } from '../../forms/AuthForm_Vitrine/customization'

function getStoreCurrency(): string {
  const cfg = (window as any).DracoDeskPro || {}
  return String(cfg.currencySymbol || cfg.currencyCode || '')
}

type RuntimeConfig = {
  restUrl: string
  nonce: string
  adminUrl: string
  templateId: string
}

type EditorSection = 'general' | 0 | 1 | 2

function getConfig(): RuntimeConfig {
  const cfg = (window as any).DracoDeskPro || {}
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || ''),
    adminUrl: String(cfg.adminUrl || ''),
    templateId: String(cfg.templateEditorTemplate || 'vitrine_registration'),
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

function createDefaultDraft(): VitrineCustomization {
  return mergeVitrineCustomization(createEmptyVitrineCustomization(), {
    gradientFrom: '#3b82f6',
    gradientTo: '#6366f1',
    slides: [
      {
        // Merchant-first defaults shared with the storefront fallback, so the
        // first save never replaces the shop content with corporate copy.
        enabled: true,
        title: t('auth.vitrine.slide1.title', 'Up to 50% off on new arrivals'),
        description: t('auth.vitrine.slide1.desc', 'Discover the latest trends at unbeatable prices. Shop now and enjoy free shipping on your first order.'),
        icon: 'BadgePercent',
        promoText: '',
      },
      {
        enabled: true,
        title: t('auth.vitrine.slide2.title', 'Free shipping over 200 {currency}').replace('{currency}', getStoreCurrency()).trim(),
        description: t('auth.vitrine.slide2.desc', 'We deliver your orders straight to your door — fast, safe, and free for every order over 200 {currency}.').replace('{currency}', getStoreCurrency()).trim(),
        icon: 'Truck',
      },
      {
        enabled: true,
        title: t('auth.ecomAds.slide3.title', '14-day money-back guarantee'),
        description: t('auth.vitrine.slide3.desc', 'Shop with confidence thanks to our flexible return policy and friendly customer support.'),
        icon: 'RotateCcw',
      },
    ],
  })
}

export default function VitrineTemplateEditor() {
  const cfg = getConfig()
  const [section, setSection] = useState<EditorSection>('general')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [draft, setDraft] = useState<VitrineCustomization>(createDefaultDraft())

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
        const saved = normalizeVitrineCustomization(json?.data?.customization)
        setDraft(mergeVitrineCustomization(defaults, saved))
      } catch {
        if (active) setError(t('admin.templateEditor.loadError', 'Failed to load editor data.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [cfg.restUrl, cfg.templateId])

  const activeSlide = typeof section === 'number' ? draft.slides[section] : null
  const pageTitle = t('admin.templateEditor.vitrine.title', 'محرر قالب Vitrine')

  const updateSlide = (index: 0 | 1 | 2, patch: Partial<VitrineCustomization['slides'][number]>) => {
    setDraft((prev) => ({
      ...prev,
      slides: prev.slides.map((slide, slideIndex) => (slideIndex === index ? { ...slide, ...patch } : slide)),
    }))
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
    const url = buildTemplateAuthPreviewUrl('vitrine_registration')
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

  const sidebar = (
    <>
      <TemplateNavButton
        active={section === 'general'}
        onClick={() => setSection('general')}
        icon={<Type className="dd-w-5 dd-h-5" />}
        label={t('common.general', 'General')}
      />
      {[0, 1, 2].map((i) => (
        <TemplateNavButton
          key={i}
          active={section === i}
          onClick={() => setSection(i as 0 | 1 | 2)}
          icon={<LayoutTemplate className="dd-w-5 dd-h-5" />}
          label={`${t('admin.templateEditor.slide', 'Slide')} ${i + 1}`}
        />
      ))}
    </>
  )

  return (
    <TemplateEditorFrame
      title={pageTitle}
      subtitle={t('admin.templateEditor.vitrineSubtitle', 'Customize the Vitrine registration form')}
      icon={<Rocket className="dd-w-5 dd-h-5" />}
      loading={loading}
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
        <SectionCard
          title={t('common.general', 'General')}
          icon={<Palette className="dd-w-5 dd-h-5" />}
          description={t('admin.templateEditor.vitrineGeneralDesc', 'Side panel gradient and the main form theme colors.')}
        >
          <SubSection title={t('admin.templateEditor.gradientSettings', 'Side Panel Gradient')} dotColor="indigo">
            <FieldGrid>
              <ColorField
                label={t('common.first_color', 'First Color')}
                value={draft.gradientFrom}
                onChange={(v) => setDraft((prev) => ({ ...prev, gradientFrom: v }))}
                placeholder="#3b82f6"
                defaultValue="#3b82f6"
              />
              <ColorField
                label={t('common.second_color', 'Second Color')}
                value={draft.gradientTo}
                onChange={(v) => setDraft((prev) => ({ ...prev, gradientTo: v }))}
                placeholder="#6366f1"
                defaultValue="#6366f1"
              />
            </FieldGrid>
          </SubSection>

          <SubSection title={t('admin.templateEditor.themeColors', 'Theme Colors')} dotColor="slate">
            <FieldGrid>
              <ColorField
                label={t('admin.templateEditor.buttonColor', 'Sign-up button background')}
                value={draft.buttonColor}
                onChange={(v) => setDraft((prev) => ({ ...prev, buttonColor: v }))}
                placeholder="#1c1917"
                defaultValue="#1c1917"
              />
              <ColorField
                label={t('admin.templateEditor.buttonTextColor', 'Sign-up button text color')}
                value={draft.buttonTextColor}
                onChange={(v) => setDraft((prev) => ({ ...prev, buttonTextColor: v }))}
                placeholder="#ffffff"
                defaultValue="#ffffff"
              />
            </FieldGrid>
          </SubSection>

          <SubSection title={t('common.page_background_mode', 'Page background mode')} dotColor="indigo">
            <div className="dd-tpl-seg dd-border">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, pageBgMode: 'gradient' }))}
                className={`dd-tpl-segbtn ${(draft.pageBgMode || 'gradient') === 'gradient' ? 'on' : ''}`}
              >
                {t('common.gradient_two_colors', 'Gradient (2 colors)')}
              </button>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, pageBgMode: 'solid' }))}
                className={`dd-tpl-segbtn ${draft.pageBgMode === 'solid' ? 'on' : ''}`}
              >
                {t('common.single_color', 'Solid color')}
              </button>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, pageBgMode: 'transparent' }))}
                className={`dd-tpl-segbtn ${draft.pageBgMode === 'transparent' ? 'on' : ''}`}
              >
                {t('common.transparent_site_background', 'Transparent (use site background)')}
              </button>
            </div>
          </SubSection>

          {draft.pageBgMode !== 'transparent' ? (
            <SubSection title={t('common.page_background_colors', 'Page background colors')} dotColor="violet">
              <FieldGrid>
                {(draft.pageBgMode || 'gradient') === 'gradient' ? (
                  <>
                    <ColorField
                      label={t('common.first_color', 'First color')}
                      value={String(draft.pageBgColor1 || '')}
                      onChange={(v) => setDraft((prev) => ({ ...prev, pageBgColor1: v }))}
                      placeholder="#f8fafc"
                      defaultValue="#f8fafc"
                    />
                    <ColorField
                      label={t('common.second_color', 'Second color')}
                      value={String(draft.pageBgColor2 || '')}
                      onChange={(v) => setDraft((prev) => ({ ...prev, pageBgColor2: v }))}
                      placeholder="#e2e8f0"
                      defaultValue="#e2e8f0"
                    />
                  </>
                ) : (
                  <ColorField
                    label={t('common.first_color', 'Page color')}
                    value={String(draft.pageBgColor1 || '')}
                    onChange={(v) => setDraft((prev) => ({ ...prev, pageBgColor1: v }))}
                    placeholder="#f8fafc"
                    defaultValue="#f8fafc"
                  />
                )}
              </FieldGrid>
            </SubSection>
          ) : (
            <div className="dd-tpl-notice dd-border">
              <Palette className="dd-w-5 dd-h-5" />
              <p className="dd-text-sm dd-font-bold dd-leading-relaxed">
                {t('common.when_option_enabled_form_appears', "When this option is enabled the form is rendered on top of your website's regular page background.")}
              </p>
            </div>
          )}
        </SectionCard>
      ) : (
        <SectionCard
          title={`${t('admin.templateEditor.slide', 'Slide')} ${(section as number) + 1}`}
          icon={<Palette className="dd-w-5 dd-h-5" />}
          description={t('admin.templateEditor.vitrineSlideDesc', 'Content shown on this slide of the promotional panel.')}
        >
          {activeSlide && (
            <>
              <FeatureToggle
                active={activeSlide.enabled !== false}
                onToggle={() => updateSlide(section, { enabled: activeSlide.enabled === false })}
                label={t('admin.templateEditor.enableSlide', 'Enable Slide')}
                icon={<Sparkles className="dd-w-4 dd-h-4" />}
              />
              <FieldGrid>
                <TextField
                  label={t('admin.templateEditor.slideTitle', 'Slide Title')}
                  value={activeSlide.title}
                  onChange={(v) => updateSlide(section, { title: v })}
                  placeholder={t('admin.templateEditor.slideTitlePlaceholder', 'e.g., Grow your business')}
                />
                <ColorField
                  label={t('admin.templateEditor.brandTitleColor', 'Title Color')}
                  value={activeSlide.titleColor}
                  onChange={(v) => updateSlide(section, { titleColor: v })}
                  placeholder="#020617"
                  defaultValue="#020617"
                />
              </FieldGrid>

              <TextArea
                label={t('admin.templateEditor.slideDescription', 'Slide Description')}
                value={activeSlide.description}
                onChange={(v) => updateSlide(section, { description: v })}
                placeholder={t('admin.templateEditor.slideDescriptionPlaceholder', 'e.g., Scale your operations with ease')}
                rows={3}
              />

              <ColorField
                label={t('admin.templateEditor.slideDescriptionColor', 'Description Color')}
                value={activeSlide.descriptionColor}
                onChange={(v) => updateSlide(section, { descriptionColor: v })}
                placeholder="#334155"
                defaultValue="#334155"
              />

              <SubSection title={t('admin.templateEditor.slideIcon', 'Slide Icon')} dotColor="indigo">
                <VitrineIconPicker
                  selectedIcon={activeSlide.icon || ''}
                  onSelect={(iconName) => updateSlide(section, { icon: iconName })}
                />
              </SubSection>

              <FieldGrid>
                <TextField
                  label={t('admin.templateEditor.promoText', 'Promo Text')}
                  value={activeSlide.promoText || ''}
                  onChange={(v) => updateSlide(section, { promoText: v })}
                  placeholder={t('admin.templateEditor.promoTextPlaceholder', 'e.g., Free trial, Special offer')}
                  help={t('admin.templateEditor.promoTextHelp', 'Leave empty to hide the promo text from this slide.')}
                />
                <ColorField
                  label={t('admin.templateEditor.promoColor', 'Promo Text Color')}
                  value={activeSlide.promoColor}
                  onChange={(v) => updateSlide(section, { promoColor: v })}
                  placeholder="#1e293b"
                  defaultValue="#1e293b"
                />
              </FieldGrid>
            </>
          )}
        </SectionCard>
      )}
    </TemplateEditorFrame>
  )
}