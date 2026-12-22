import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  Layers, Loader2, CheckCircle, AlertCircle, X, Search, Eye, Copy, Check,
  Heart, Palette, Globe, Gift, KeyRound, Lock, MousePointerClick, GripVertical,
  ChevronsUpDown, RefreshCw, Save, RotateCcw, Wand2, Info, Pencil,
  LayoutTemplate, Maximize2, Code2
} from 'lucide-react'
import { getDirForLang, getUiDir, normalizeLang, t } from '../../shared/i18n'
import { AuthTemplateStaticPreview, getAuthTemplateAnimUrl, getPreviewImageUrl as getAuthPreviewImageUrl, openAuthTemplatePreviewInNewTab } from './AuthTemplatePreview'
import { DashboardTemplateStaticPreview, getPreviewImageUrl as getDashboardPreviewImageUrl, openDashboardTemplatePreviewInNewTab } from './DashboardTemplatePreview'
import { FavoritesButtonTemplateStaticPreview, getFavoritesAnimSources, getPreviewImageUrl } from './FavoritesButtonTemplatePreview'
import { getUpgradeUrl } from './ProLockNotice'
import { openTemplateEditorInNewTab } from '../../utils/templateEditor'
import { useInterfaceSettings } from '../context/InterfaceSettingsContext'
import { useLoyaltyStatus } from '../context/LoyaltyStatusContext'
import { useModules } from '../../shared/ModulesContext'

// --- Types & Helpers ---

type InterfaceTab = { id: 'messages' | 'orders' | 'coupons' | 'rewards' | 'favorites' | 'details'; enabled: number }

type GeneralSettingsType = {
  dashboard_template: string
  auth_template: string
  favorites_button_template: string
  favorites_enabled: number
  favorites_placement: string
  password_reset_template: string
  password_reset_locked_ids?: string[]
  password_reset_header_type?: 'site_logo' | 'site_name'
  password_reset_logo_id?: number
  password_reset_custom_name?: string
  admin_language_mode: 'auto' | 'force'
  admin_forced_locale: 'ar' | 'en_US' | 'de_DE' | 'es_ES' | 'fr_FR' | 'hi_IN' | 'pt_BR' | 'ru_RU'
  customer_language_mode: 'auto' | 'force'
  customer_forced_locale: 'ar' | 'en_US' | 'de_DE' | 'es_ES' | 'fr_FR' | 'hi_IN' | 'pt_BR' | 'ru_RU'
  dashboard_tabs: InterfaceTab[]
}

type Template = {
  id: string
  name: string
  description: string
  preview?: string
  pro?: boolean
}

type LibGroup = 'dashboard' | 'auth' | 'fav' | 'pwreset'

function getConfig() {
  const cfg = (window as any).DracoDeskPro || {}
  return {
    restUrl: String(cfg.restUrl || window.location.origin),
    nonce: String(cfg.nonce || ''),
    pluginUrl: String(cfg.pluginUrl || ''),
    version: String((cfg as any).version || ''),
    locale: String(cfg.locale || 'en_US'),
    customerLocale: String(cfg.customerLocale || cfg.locale || 'en_US'),
  }
}

function buildRestUrl(base: string, route: string, query?: Record<string, string>) {
  const u = new URL(String(base))
  const r = route.replace(/^\/+/, '')
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/'
    const joined = (v.endsWith('/') ? v : v + '/') + r
    u.searchParams.set('rest_route', joined)
  } else {
    const path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/'
    u.pathname = path + r
  }
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      u.searchParams.set(k, v)
    }
  }
  return u.toString()
}

async function adminFetch(url: string, init?: RequestInit) {
  const cfg = getConfig()
  const headers: Record<string, string> = {
    ...(init?.headers as any),
    'X-WP-Nonce': cfg.nonce,
    'Content-Type': 'application/json'
  }
  return fetch(url, { ...init, headers, credentials: 'include' })
}

function resolveTemplatePreviewLocale(iface: GeneralSettingsType, cfg: ReturnType<typeof getConfig>) {
  if (String(iface.admin_language_mode || 'auto') === 'force') {
    return String(iface.admin_forced_locale || 'en_US')
  }
  return String(cfg.locale || cfg.customerLocale || 'en_US')
}

function passwordResetPreviewUrl(cfg: ReturnType<typeof getConfig>, id: string, locale?: string, header?: string) {
  const suffix = locale && !locale.startsWith('ar') ? '-en' : ''
  const nameSuffix = header === 'site_name' ? '-name' : ''
  // Cache-busting: the file names are stable across releases, so browsers would
  // keep showing the old screenshots after an update. The plugin version changes
  // with every release, forcing a fresh fetch exactly when files may have changed.
  const ver = String(cfg.version || '').trim()
  const bust = ver !== '' ? `?v=${encodeURIComponent(ver)}` : ''
  return cfg.pluginUrl ? `${cfg.pluginUrl}assets/previews/password-reset/reset-${id}${suffix}${nameSuffix}.webp${bust}` : ''
}

const pad2 = (n: number) => String(n).padStart(2, '0')

const EDITABLE_AUTH = ['vitrine_registration', 'ecom_ads_registration', 'productflow_registration', 'mercato_registration', 'basic_registration', 'prime_gateway_registration', 'cobalt_registration', 'aura_auth_registration', 'prism_registration']

// First customer-dashboard template with a dedicated editor (paid add-on page).
const EDITABLE_DASHBOARD = ['porcelain']

const LOCALES: { value: GeneralSettingsType['admin_forced_locale']; code: string; labelKey: string }[] = [
  { value: 'ar', code: 'AR', labelKey: 'admin.general.language.locale.ar' },
  { value: 'en_US', code: 'EN', labelKey: 'admin.general.language.locale.en_US' },
  { value: 'de_DE', code: 'DE', labelKey: 'admin.general.language.locale.de_DE' },
  { value: 'es_ES', code: 'ES', labelKey: 'admin.general.language.locale.es_ES' },
  { value: 'fr_FR', code: 'FR', labelKey: 'admin.general.language.locale.fr_FR' },
  { value: 'hi_IN', code: 'HI', labelKey: 'admin.general.language.locale.hi_IN' },
  { value: 'pt_BR', code: 'PT', labelKey: 'admin.general.language.locale.pt_BR' },
  { value: 'ru_RU', code: 'RU', labelKey: 'admin.general.language.locale.ru_RU' },
]

const CheckGlyph = ({ size = 10, stroke = 3.4 }: { size?: number; stroke?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" width={size} height={size}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
)

const LocaleStrip: React.FC<{ value: string; onChange: (v: GeneralSettingsType['admin_forced_locale']) => void }> = ({ value, onChange }) => (
  <div className="dd-if-locale-strip">
    {LOCALES.map((l) => (
      <button
        key={l.value}
        type="button"
        className={`dd-if-locale dd-border${value === l.value ? ' is-on' : ''}`}
        onClick={() => onChange(l.value)}
      >
        <em>{l.code}</em>{t(l.labelKey)}
        <span className="tick"><CheckGlyph size={9} /></span>
      </button>
    ))}
  </div>
)

// Tone palettes for the customer/admin language mode cards (matches the approved preview inline vars).
const MODE_AUTO_VARS = { ['--mode-tc' as any]: '#E3B23C', ['--mode-tbg' as any]: 'var(--clr-sand)', ['--mode-tsh' as any]: 'rgba(28, 24, 21, .14)', ['--mode-ttc' as any]: '#665C50' }
const MODE_CORAL_VARS = { ['--mode-tc' as any]: '#FF6B35', ['--mode-tbg' as any]: '#FFE7DC', ['--mode-tsh' as any]: 'rgba(255, 107, 53, .5)', ['--mode-ttc' as any]: '#C2451C' }
const MODE_MINT_VARS = { ['--mode-tc' as any]: '#2E9E5B', ['--mode-tbg' as any]: '#E0F4E8', ['--mode-tsh' as any]: 'rgba(46, 158, 91, .5)', ['--mode-ttc' as any]: '#1E7A45' }

const ModeCard: React.FC<{
  on: boolean
  icon: React.ReactNode
  vars: React.CSSProperties
  title: string
  desc: string
  onClick: () => void
}> = ({ on, icon, vars, title, desc, onClick }) => (
  <button type="button" className={`dd-if-mode-card dd-border${on ? ' is-on' : ''}`} style={vars} onClick={onClick}>
    <span className="dd-if-mode-card-ic">{icon}</span>
    <b>{title}</b>
    <small>{desc}</small>
    {on && <span className="dd-if-mode-check"><CheckGlyph /></span>}
  </button>
)

const Snapshot: React.FC<{ kind: LibGroup; template: Template; locale: string }> = ({ kind, template, locale }) => {
  if (kind === 'dashboard') {
    return <span className="dd-if-thumb"><DashboardTemplateStaticPreview templateId={template.id} locale={locale} variant="thumbnail" /></span>
  }
  if (kind === 'auth') {
    return <span className="dd-if-thumb"><AuthTemplateStaticPreview templateId={template.id} previewLocale={locale} variant="thumbnail" /></span>
  }
  if (kind === 'fav') {
    return <span className="dd-if-thumb"><FavoritesButtonTemplateStaticPreview templateId={template.id} previewLocale={locale} variant="thumbnail" /></span>
  }
  if (template.preview) {
    return (
      <>
        <span className="dd-if-thumb"><img src={template.preview} alt={template.name} loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} /></span>
        <span className="dd-if-thumb-empty"><KeyRound /></span>
      </>
    )
  }
  return <span className="dd-if-thumb-empty"><KeyRound /></span>
}

// Favorites button interactive preview rendered inside an iframe (modal variant).
const FavoritesButtonStaticPreview: React.FC<{
  html: string
  previewLocale?: string
  title?: string
}> = ({ html, previewLocale, title = 'favorites-preview' }) => {
  const locale = String(previewLocale || '').trim()
  const lang = locale || normalizeLang(locale || 'en')
  const iframeDir = getDirForLang(locale || lang)
  const srcDoc = `<!doctype html>
<html lang="${lang}" dir="${iframeDir}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html,body{margin:0;padding:0;background:#f8fafc;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow:hidden;height:100%}
      /* height:100% keeps the stage synced with the iframe viewport so the
         button stays vertically centered instead of hugging the lower edge. */
      .dd-preview-stage{height:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:30px}
    </style>
  </head>
  <body>
    <div class="dd-preview-stage">${html}</div>
  </body>
</html>`
  return (
    <iframe
      title={title}
      className="dd-w-full dd-bg-transparent dd-border-0"
      sandbox="allow-same-origin allow-scripts"
      scrolling="no"
      style={{ overflow: 'hidden', width: '100%', height: 380, border: 0, display: 'block' }}
      srcDoc={srcDoc}
    />
  )
}

// --- Main Component ---

interface GeneralSettingsProps {
  onToast?: (message: string) => void
  onError?: (message: string) => void
}

type ViewerState = {
  open: boolean
  kind: LibGroup
  template: Template
  locked: boolean
  loading: boolean
  html: string
  video: string
  image: string
  gif: string
  error: string
}

const VIEWER_IDLE: ViewerState = { open: false, kind: 'dashboard', template: { id: '', name: '', description: '' }, locked: false, loading: false, html: '', video: '', image: '', gif: '', error: '' }

// MP4 preview: muted autoplay + no controls, so it behaves exactly like the old
// GIF (no pause/seek). Falls back to the still card image when the browser
// cannot decode it or the visitor asked for reduced motion.
const CAN_PLAY_MP4 = (() => {
  try { return !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"') } catch { return false }
})()

const PREFERS_REDUCED_MOTION = (() => {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) } catch { return false }
})()

const FavoritesAnimMedia: React.FC<{ video: string; poster?: string; gif?: string; title: string }> = ({ video, poster, gif, title }) => {
  const [failed, setFailed] = useState(false)
  if (failed || !CAN_PLAY_MP4 || PREFERS_REDUCED_MOTION) {
    const still = poster || gif
    if (!still) return null
    return <img src={still} alt={title} className="dd-if-view-img" />
  }
  return (
    <video
      className="dd-if-view-video"
      src={video}
      poster={poster}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      tabIndex={-1}
      aria-hidden="true"
      onContextMenu={(e) => e.preventDefault()}
      onError={() => setFailed(true)}
    />
  )
}

const GeneralSettings: React.FC<GeneralSettingsProps> = ({ onToast, onError }) => {
  const cfg = getConfig()
  const dir = getUiDir()
  const { data: sharedIface, loading: sharedLoading } = useInterfaceSettings()
  const { loyaltyEnabled } = useLoyaltyStatus()
  const { isLocked } = useModules()
  const loyaltyUnavailable = loyaltyEnabled === false || isLocked('loyalty')
  const regTemplatesLocked = isLocked('registration_templates_extra')
  const dashTemplatesLocked = isLocked('dashboard_templates_extra')
  const favButtonTemplatesLocked = isLocked('favorites_button_templates')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [iface, setIface] = useState<GeneralSettingsType | null>(null)
  const [localMsg, setLocalMsg] = useState<{ type: 'success' | 'error', text: string } | null>(null)
  const [activeTab, setActiveTab] = useState<'site_look' | 'language' | 'tabs'>('site_look')
  const [libGroup, setLibGroup] = useState<LibGroup | null>(null)
  const [libQuery, setLibQuery] = useState('')
  const [libFilter, setLibFilter] = useState<'all' | 'free' | 'pro'>('all')
  const [viewer, setViewer] = useState<ViewerState>(VIEWER_IDLE)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [rewardsDisabledNotice, setRewardsDisabledNotice] = useState(false)
  const [favoritesDisabledNotice, setFavoritesDisabledNotice] = useState(false)

  // Snapshot of the last saved state, used for dirty detection and Undo.
  const [savedSnap, setSavedSnap] = useState('')

  // Persist the original enabled state of the rewards tab while the loyalty
  // system is disabled, so it can be restored automatically when the system is
  // re-enabled (State Persistence within the session).
  const rewardsEnabledBeforeDisableRef = useRef<number | null>(null)

  const handleToast = (msg: string) => {
    if (onToast) onToast(msg)
    else { setLocalMsg({ type: 'success', text: msg }); setTimeout(() => setLocalMsg(null), 2800) }
  }

  const handleError = (msg: string) => {
    if (onError) onError(msg)
    else { setLocalMsg({ type: 'error', text: msg }); setTimeout(() => setLocalMsg(null), 2800) }
  }

  useEffect(() => {
    if (sharedLoading) return
    if (sharedIface) {
      setIface(sharedIface as GeneralSettingsType)
      setSavedSnap(JSON.stringify(sharedIface))
      setLoading(false)
    } else {
      if (process.env.NODE_ENV !== 'production') {
        const demo: GeneralSettingsType = {
          dashboard_template: 'default_dashboard',
          auth_template: 'basic_registration',
          favorites_button_template: 'default',
          favorites_enabled: 1,
          favorites_placement: 'manual',
          password_reset_template: 'signature',
          password_reset_header_type: 'site_logo',
          password_reset_logo_id: 0,
          password_reset_custom_name: '',
          admin_language_mode: 'auto',
          admin_forced_locale: 'en_US',
          customer_language_mode: 'auto',
          customer_forced_locale: 'en_US',
          dashboard_tabs: [
            { id: 'orders', enabled: 1 },
            { id: 'rewards', enabled: 1 },
            { id: 'coupons', enabled: 1 },
            { id: 'favorites', enabled: 1 },
            { id: 'messages', enabled: 1 },
            { id: 'details', enabled: 1 },
          ]
        }
        setIface(demo)
        setSavedSnap(JSON.stringify(demo))
      } else {
        handleError(t('admin.general.load_failed', 'Failed to load settings'))
      }
      setLoading(false)
    }
  }, [sharedIface, sharedLoading])

  const patch = (p: Partial<GeneralSettingsType>) => setIface((c) => (c ? { ...c, ...p } : c))

  const save = async () => {
    if (!iface) return
    setSaving(true)
    try {
      const url = buildRestUrl(cfg.restUrl, 'dracodesk/v1/admin/interface/settings')
      const favoritesOff = !iface.favorites_enabled
      const payload = {
        ...iface,
        dashboard_tabs: iface.dashboard_tabs.map((tb) => {
          if (tb.id === 'rewards' && loyaltyUnavailable) return { ...tb, enabled: 0 }
          if (tb.id === 'favorites' && favoritesOff) return { ...tb, enabled: 0 }
          return tb
        }),
      }
      const res = await adminFetch(url, { method: 'POST', body: JSON.stringify(payload) })
      const j = await res.json()
      if (j && j.success && j.data) {
        setIface(j.data as GeneralSettingsType)
        setSavedSnap(JSON.stringify(j.data))
        handleToast(t('admin.general.settings_saved_successfully'))
      } else {
        setSavedSnap(JSON.stringify(iface))
        handleToast(t('admin.general.saved_demo', 'Settings saved (demo)'))
      }
    } catch {
      setSavedSnap(JSON.stringify(iface))
      handleToast(t('admin.general.saved_demo', 'Settings saved (demo)'))
    } finally {
      setSaving(false)
    }
  }

  const undoChanges = () => {
    if (!savedSnap || !iface) return
    try { setIface(JSON.parse(savedSnap)) } catch { /* snapshot corrupted: ignore */ }
  }

  const customerPreviewLocale = resolveTemplatePreviewLocale((iface || {}) as GeneralSettingsType, cfg)

  // --- data tables (labels reuse the shared template translation keys) ---

  const dashboardTemplates: Template[] = useMemo(() => ([
    { id: 'default_dashboard', pro: false, name: t('common.default', 'Default'), description: t('admin.general.templates.default_dashboard_desc', 'Clean and modern dashboard layout') },
    { id: 'vellum', pro: false, name: t('admin.general.templates.vellum_name', 'Vellum'), description: t('admin.general.templates.vellum_desc', 'Paper-ledger light dashboard: flat ink tones, numbered index sidebar, and a single deep-green accent') },
    { id: 'lumina_client_hub', pro: true, name: t('admin.general.templates.lumina_client_hub_name', 'Lumina Client Hub'), description: t('admin.general.templates.lumina_client_hub_desc', 'Elegant indigo dashboard with collapsible sidebar and smooth animations') },
    { id: 'glass_ui', pro: true, name: t('admin.general.templates.glass_ui_name', 'Glass UI'), description: t('admin.general.templates.glass_ui_desc', 'Modern glassmorphism dashboard with frosted glass effects and vibrant gradients') },
    { id: 'porcelain', pro: true, name: 'Porcelain', description: t('admin.general.templates.porcelain_desc', 'Soft porcelain store dashboard with warm panels and live customization') },
  ]), [])

  const authTemplates: Template[] = useMemo(() => ([
    { id: 'basic_registration', pro: false, name: t('admin.general.templates.basic_auth_name', 'Basic Glow'), description: t('admin.general.templates.basic_auth_desc', 'Modern elevated auth form') },
    { id: 'vitrine_registration', pro: false, name: t('admin.general.templates.vitrine_name', 'Vitrine'), description: t('admin.general.templates.vitrine_desc', 'Marketing-focused with slides') },
    { id: 'prime_gateway_registration', pro: false, name: t('admin.general.templates.prime_gateway_auth_name', 'Prime Gateway'), description: t('admin.general.templates.prime_gateway_auth_desc', 'Minimal centered auth form with a slate accent') },
    { id: 'cobalt_registration', pro: false, name: t('admin.general.templates.cobalt_name', 'Cobalt'), description: t('admin.general.templates.cobalt_desc', 'Clean, minimal auth card with a blue accent') },
    { id: 'ecom_ads_registration', pro: true, name: t('admin.general.templates.ecom_ads_name', 'E-com Ads'), description: t('admin.general.templates.ecom_ads_desc', 'Store promotional layout') },
    { id: 'productflow_registration', pro: true, name: t('admin.general.templates.productflow_auth_name', 'Product Flow'), description: t('admin.general.templates.productflow_auth_desc', 'E-commerce inspired registration form with 3D product showcase') },
    { id: 'aura_auth_registration', pro: true, name: t('admin.general.templates.aura_auth_name', 'Aura Auth'), description: t('admin.general.templates.aura_auth_desc', 'Soft gradient glass-morphism auth form with indigo-blue accents') },
    { id: 'mercato_registration', pro: true, name: t('admin.general.templates.mercato_auth_name', 'Mercato'), description: t('admin.general.templates.mercato_auth_desc', 'Warm e-commerce auth with a product showcase and per-order perks') },
    // Prism keeps its brand name untranslated in the library (per product decision).
    { id: 'prism_registration', pro: true, name: 'Prism', description: t('admin.general.templates.prism_desc', 'Split registration card with a live product showcase, real cart and welcome coupon') },
  ]), [])

  const favTemplates: Template[] = useMemo(() => ([
    { id: 'default', pro: false, name: t('admin.general.templates.heart_name', 'Classic Heart'), description: t('admin.general.templates.heart_desc', 'Simple elegant heart') },
    { id: 'liquid_fill', pro: false, name: t('admin.general.templates.fav_liquid_name', 'Liquid Fill'), description: t('admin.general.templates.fav_liquid_desc', 'Animated liquid fill') },
    { id: 'particle_pop', pro: false, name: t('admin.general.templates.fav_particle_name', 'Particle Pop'), description: t('admin.general.templates.fav_particle_desc', 'Burst particles animation') },
    { id: 'brutalist_check', pro: true, name: t('admin.general.templates.fav_brutalist_name', 'Brutalist Check'), description: t('admin.general.templates.fav_brutalist_desc', 'Bold brutalist style') },
    { id: 'floating_label', pro: true, name: t('admin.general.templates.fav_floating_name', 'Floating Label'), description: t('admin.general.templates.fav_floating_desc', 'Rounded icon with floating status bubble') },
    { id: 'glowing_gradient', pro: true, name: t('admin.general.templates.fav_gradient_name', 'Glowing Gradient'), description: t('admin.general.templates.fav_gradient_desc', 'Dark button with animated gradient border glow') },
    { id: 'sky_heart', pro: true, name: t('admin.general.templates.fav_sky_heart_name', 'Sky Heart'), description: t('admin.general.templates.fav_sky_heart_desc', 'Flying heart with 3D text flip') },
    { id: 'morph_heart', pro: true, name: t('admin.general.templates.fav_morph_heart_name', 'Morph Heart'), description: t('admin.general.templates.fav_morph_heart_desc', 'Expanding button with heart-to-check morph') },
    { id: 'flaming_heart', pro: true, name: t('admin.general.templates.fav_flaming_heart_name', 'Flaming Heart'), description: t('admin.general.templates.fav_flaming_heart_desc', 'Heart with fire animation and ember particles') },
  ]), [])

  const pwresetHeader: 'site_logo' | 'site_name' = (iface && iface.password_reset_header_type === 'site_name') ? 'site_name' : 'site_logo'
  const pwresetTemplates: Template[] = useMemo(() => {
    const header = pwresetHeader
    return [
    { id: 'signature', name: 'Signature', description: t('admin.general.templates.pwreset_signature_desc', 'Clean, balanced and lightweight — a reliable look for every store.'), preview: passwordResetPreviewUrl(cfg, 'signature', customerPreviewLocale, header) },
    { id: 'prestige', name: 'Prestige', description: t('admin.general.templates.pwreset_prestige_desc', 'A refined luxurious layout with a centered logo and elegant gold accents.'), preview: passwordResetPreviewUrl(cfg, 'prestige', customerPreviewLocale, header) },
    { id: 'corporate', name: 'Corporate', description: t('admin.general.templates.pwreset_corporate_desc', 'A professional business layout with your brand placed on the side.'), preview: passwordResetPreviewUrl(cfg, 'corporate', customerPreviewLocale, header) },
    { id: 'aurora', name: 'Aurora', description: t('admin.general.templates.pwreset_aurora_desc', 'A vibrant modern gradient design that turns security into a brand experience.'), preview: passwordResetPreviewUrl(cfg, 'aurora', customerPreviewLocale, header) },
    { id: 'boutique', name: 'Boutique', description: t('admin.general.templates.pwreset_boutique_desc', 'An elegant fashion-store look with soft cream tones and rose-gold details.'), preview: passwordResetPreviewUrl(cfg, 'boutique', customerPreviewLocale, header) },
    { id: 'nova', name: 'Nova', description: t('admin.general.templates.pwreset_nova_desc', 'A bold high-contrast layout built for modern tech and electronics stores.'), preview: passwordResetPreviewUrl(cfg, 'nova', customerPreviewLocale, header) },
    { id: 'onyx', name: 'Onyx', description: t('admin.general.templates.pwreset_onyx_desc', 'A sleek dark-mode layout with a modern cyan glow, perfect for premium and tech stores.'), preview: passwordResetPreviewUrl(cfg, 'onyx', customerPreviewLocale, header) },
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerPreviewLocale, pwresetHeader])

  const templateLists = useMemo(() => ({
    dashboard: dashboardTemplates,
    auth: authTemplates,
    fav: favTemplates,
    pwreset: pwresetTemplates,
  }) as Record<LibGroup, Template[]>, [dashboardTemplates, authTemplates, favTemplates, pwresetTemplates])

  const lockedTemplates = useMemo(() => {
    if (!iface) return { dashboard: [] as string[], auth: [] as string[], fav: [] as string[], pwreset: [] as string[] }
    return {
      dashboard: dashTemplatesLocked ? dashboardTemplates.filter((x) => x.pro).map((x) => x.id) : [],
      auth: regTemplatesLocked ? authTemplates.filter((x) => x.pro).map((x) => x.id) : [],
      fav: favButtonTemplatesLocked ? favTemplates.filter((x) => x.pro).map((x) => x.id) : [],
      pwreset: Array.isArray(iface.password_reset_locked_ids) ? iface.password_reset_locked_ids : [],
    }
  }, [iface, dashTemplatesLocked, regTemplatesLocked, favButtonTemplatesLocked, dashboardTemplates, authTemplates, favTemplates]) as Record<LibGroup, string[]>

  const groupOf = (kind: LibGroup) => templateLists[kind]
  const lockedOf = (kind: LibGroup) => lockedTemplates[kind] || []
  const selectedIdOf = (kind: LibGroup): string => {
    if (!iface) return ''
    if (kind === 'dashboard') return String(iface.dashboard_template || 'default_dashboard')
    if (kind === 'auth') return String(iface.auth_template || 'basic_registration')
    if (kind === 'fav') return String(iface.favorites_button_template || 'default')
    return String(iface.password_reset_template || 'signature')
  }
  const selectedTemplateOf = (kind: LibGroup): Template => {
    const list = groupOf(kind)
    const id = selectedIdOf(kind)
    return list.find((x) => x.id === id) || list[0] || { id: '', name: '—', description: '' }
  }
  const selectTemplate = (kind: LibGroup, id: string) => {
    if (kind === 'dashboard') patch({ dashboard_template: id })
    else if (kind === 'auth') patch({ auth_template: id })
    else if (kind === 'fav') patch({ favorites_button_template: id })
    else patch({ password_reset_template: id })
  }

  const openLib = (kind: LibGroup) => { setLibGroup(kind); setLibQuery(''); setLibFilter('all') }
  const closeLib = () => setLibGroup(null)

  // --- template thumbnail viewer (locks, GIFs, interactive favorites iframe) ---

  const openViewer = async (kind: LibGroup, tpl: Template) => {
    const locked = lockedOf(kind).includes(tpl.id)
    if (!locked) {
      if (kind === 'dashboard') { openDashboardTemplatePreviewInNewTab(tpl.id, tpl.name, customerPreviewLocale); return }
      if (kind === 'auth') { openAuthTemplatePreviewInNewTab(tpl.id, tpl.name, customerPreviewLocale); return }
    }
    const base: ViewerState = { open: true, kind, template: tpl, locked, loading: false, html: '', video: '', image: '', gif: '', error: '' }
    if (kind === 'dashboard') {
      // Locked dashboard templates: no live preview available, show the full
      // static page shot (locale-aware) instead of a dead "coming soon" box.
      setViewer({ ...base, image: getDashboardPreviewImageUrl(tpl.id) || '' })
      return
    }
    if (kind === 'auth') {
      const gif = getAuthTemplateAnimUrl(tpl.id) || ''
      setViewer({ ...base, gif, image: gif ? '' : (getAuthPreviewImageUrl(tpl.id) || '') })
      return
    }
    if (kind === 'pwreset') { setViewer({ ...base, gif: tpl.preview || '' }); return }
    if (kind === 'fav') {
      if (locked) {
        const anim = getFavoritesAnimSources(tpl.id)
        setViewer({ ...base, video: anim.video || '', gif: anim.video ? '' : (anim.gif || '') })
        return
      }
      setViewer({ ...base, loading: true })
      try {
        const raw = (window as any).DracoDeskPro || {}
        const baseUrl = String(raw.restUrl || window.location.origin || '/')
        const url = new URL('dracodesk/v1/admin/interface/favorites-button-preview', baseUrl)
        url.searchParams.set('template_id', tpl.id)
        url.searchParams.set('mode', 'interactive')
        url.searchParams.set('preview_locale', String(customerPreviewLocale || ''))
        const res = await fetch(url.toString(), {
          method: 'GET',
          credentials: 'include',
          headers: { 'X-WP-Nonce': raw.nonce || raw.restNonce || '', 'Content-Type': 'application/json' },
        })
        const j = await res.json()
        if (j && j.success && j.data && typeof j.data.html === 'string') {
          setViewer({ ...base, html: j.data.html })
        } else {
          setViewer({ ...base, error: t('admin.general.failed_load_data') })
        }
      } catch {
        setViewer({ ...base, error: t('admin.general.failed_load_data') })
      }
      return
    }
    setViewer(base)
  }

  const closeViewer = () => setViewer(VIEWER_IDLE)

  // --- modal chores: body scroll lock + Escape ---

  const anyModalOpen = !!libGroup || viewer.open
  useEffect(() => {
    if (!anyModalOpen) return
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setLibGroup(null); setViewer(VIEWER_IDLE) } }
    document.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', onKey) }
  }, [anyModalOpen])

  // --- State Persistence for the rewards tab (loyalty disabled) ---
  // NOTE: we intentionally do NOT include `iface` in the dependency array.
  // Including it caused a render loop which, combined with nested interactive
  // elements, surfaced as a removeChild WSOD. We read the latest iface through
  // a ref instead.
  const ifaceRef = useRef<GeneralSettingsType | null>(iface)
  ifaceRef.current = iface

  useEffect(() => {
    const current = ifaceRef.current
    if (!current || !Array.isArray(current.dashboard_tabs)) return
    const rewardsTab = current.dashboard_tabs.find((tb) => tb.id === 'rewards')
    if (!rewardsTab) return

    if (loyaltyUnavailable) {
      if (rewardsEnabledBeforeDisableRef.current === null) {
        rewardsEnabledBeforeDisableRef.current = rewardsTab.enabled ? 1 : 0
      }
      if (rewardsTab.enabled) {
        const cur = current.dashboard_tabs.slice()
        const idx = cur.findIndex((tb) => tb.id === 'rewards')
        if (idx >= 0) {
          cur[idx] = { ...cur[idx], enabled: 0 }
          const next = { ...current, dashboard_tabs: cur }
          setIface(next)
          setSavedSnap(JSON.stringify(next))
        }
      }
    } else {
      if (rewardsEnabledBeforeDisableRef.current !== null) {
        const saved = rewardsEnabledBeforeDisableRef.current
        if (rewardsTab.enabled !== (saved ? 1 : 0)) {
          const cur = current.dashboard_tabs.slice()
          const idx = cur.findIndex((tb) => tb.id === 'rewards')
          if (idx >= 0) {
            cur[idx] = { ...cur[idx], enabled: saved ? 1 : 0 }
            const next = { ...current, dashboard_tabs: cur }
            setIface(next)
            setSavedSnap(JSON.stringify(next))
          }
        }
        rewardsEnabledBeforeDisableRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loyaltyUnavailable])

  const dirty = !!iface && JSON.stringify(iface) !== savedSnap

  // --- early renders: loading / error ---

  if (loading) {
    return (
      <div className="dd-iface-root" dir={dir}>
        <div className="dd-if-loading">
          <div className="dd-if-sk" style={{ height: 56 }} />
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
            <div className="dd-if-sk" style={{ height: 150 }} />
            <div className="dd-if-sk" style={{ height: 150 }} />
          </div>
          <div className="dd-if-sk" style={{ height: 64 }} />
          <div className="dd-if-sk" style={{ height: 64 }} />
        </div>
      </div>
    )
  }

  if (!iface) {
    return (
      <div className="dd-iface-root" dir={dir}>
        <div className="dd-if-error">
          <span className="dd-if-error-ic"><AlertCircle size={22} /></span>
          <h3 style={{ fontSize: 15 }}>{t('admin.general.load_failed', 'Failed to load settings')}</h3>
          <p>{t('admin.general.check_connection_try_again_settings_endpoint')}</p>
        </div>
      </div>
    )
  }

  // --- content render ---

  const favOn = !!iface.favorites_enabled
  const adminMode = String(iface.admin_language_mode || 'auto') as 'auto' | 'force'
  const custMode = String(iface.customer_language_mode || 'auto') as 'auto' | 'force'
  const dashSel = selectedTemplateOf('dashboard')
  const authSel = selectedTemplateOf('auth')
  const favSel = selectedTemplateOf('fav')
  const pwresetSel = selectedTemplateOf('pwreset')
  const libList = libGroup ? groupOf(libGroup) : []
  const lockedList = libGroup ? lockedOf(libGroup) : []
  const libFiltered = libList.filter((tpl) => {
    const q = libQuery.trim().toLowerCase()
    const okQ = !q || tpl.name.toLowerCase().includes(q) || tpl.description.toLowerCase().includes(q)
    const isLocked = lockedList.includes(tpl.id)
    const okF = libFilter === 'all' || (libFilter === 'pro' ? isLocked : !isLocked)
    return okQ && okF
  })
  const tabLabel = (id: string) =>
    id === 'messages' ? t('common.support', 'Messages')
      : id === 'orders' ? t('common.orders', 'Orders')
        : id === 'coupons' ? t('common.coupons', 'Coupons')
          : id === 'rewards' ? t('customer.tabs.rewards', 'Rewards')
            : id === 'favorites' ? t('common.favorites', 'Favorites')
              : id === 'details' ? t('common.profile', 'Details')
                : id

  const moveTab = (fromId: string, toId: string) => {
    const cur = iface.dashboard_tabs.slice()
    const fromIndex = cur.findIndex((x) => x.id === fromId)
    const toIndex = cur.findIndex((x) => x.id === toId)
    if (fromIndex < 0 || toIndex < 0) return
    const [moved] = cur.splice(fromIndex, 1)
    cur.splice(toIndex, 0, moved)
    patch({ dashboard_tabs: cur })
    setDragId(null)
    setDragOverId(null)
  }

  const toggleTab = (idx: number) => {
    const tab = iface.dashboard_tabs[idx]
    if (tab.id === 'rewards' && loyaltyUnavailable) {
      setRewardsDisabledNotice(true)
      setTimeout(() => setRewardsDisabledNotice(false), 3500)
      return
    }
    if (tab.id === 'favorites' && !favOn) {
      setFavoritesDisabledNotice(true)
      setTimeout(() => setFavoritesDisabledNotice(false), 3500)
      return
    }
    const cur = iface.dashboard_tabs.slice()
    cur[idx] = { ...cur[idx], enabled: cur[idx].enabled ? 0 : 1 }
    patch({ dashboard_tabs: cur })
  }

  const rowSelector = (kind: 'dashboard' | 'auth' | 'pwreset', snap: Template) => {
    const meta = ROW_META[kind]
    return (
      <div
        key={kind}
        role="button"
        tabIndex={0}
        className={`dd-if-sel ${meta.sel}`}
        onClick={() => openLib(kind)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLib(kind) } }}
      >
        <span className="dd-if-sel-snap">
          <Snapshot kind={kind} template={snap} locale={customerPreviewLocale} />
          {kind !== 'pwreset' && <span className="dd-if-snap-badge">{GROUP_META[kind].kn}</span>}
        </span>
        <span className="dd-if-sel-body">
          <span className="dd-if-sel-kicker"><i />{meta.kicker}</span>
          <span className="dd-if-sel-name">{snap.name}</span>
          <span className="dd-if-sel-desc">{snap.description}</span>
        </span>
        <span className="dd-if-sel-side">
          <button type="button" className="dd-if-btn dd-if-btn--coral" onClick={(e) => { e.stopPropagation(); openLib(kind) }}>
            <Layers size={14} strokeWidth={2} />{t('admin.general.template_library')}
          </button>
          <button type="button" className="dd-if-btn dd-if-btn--ghost dd-border" onClick={(e) => { e.stopPropagation(); openLib(kind) }}>
            <MousePointerClick size={14} strokeWidth={2} />{t('admin.general.change_template')}
          </button>
        </span>
      </div>
    )
  }

  return (
    <div className={`dd-iface-root${dirty || saving ? ' has-floating-savebar' : ''}`} dir={dir}>
      {localMsg && (
        <div className={`dd-if-toast is-open${localMsg.type === 'error' ? ' is-error' : ''}`}>
          <div className="dd-if-toast-pill">
            <span className="dd-if-toast-dot" />
            <span>{localMsg.text}</span>
          </div>
        </div>
      )}

      {/* page header */}
      <header className="dd-if-head">
        <div>
          <h1 className="dd-if-title">{t('admin.settings.tab.interface_appearance', 'Interface & Appearance')} — <em>{t('admin.general.store_personality_hands')}</em></h1>
        </div>
      </header>

      {/* sub navigation */}
      <nav className="dd-if-subnav" role="tablist" aria-label={t('admin.general.sections')}>
        {([
          { id: 'site_look' as const, icon: Palette, label: t('admin.general.site_look'), num: 'I', tone: 'coral' },
          { id: 'language' as const, icon: Globe, label: t('admin.general.language'), num: 'II', tone: 'mint' },
          { id: 'tabs' as const, icon: LayoutTemplate, label: t('admin.general.tab_order'), num: 'III', tone: 'honey' },
        ]).map((sub) => {
          const Icon = sub.icon
          const on = activeTab === sub.id
          return (
            <button
              key={sub.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setActiveTab(sub.id)}
              data-tone={sub.tone}
              className={`dd-if-sub dd-border${on ? ' is-on' : ''}`}
            >
              <span className="dd-if-sub-ic"><Icon size={15} strokeWidth={2} /></span>
              {sub.label}
              <span className="n">{sub.num}</span>
            </button>
          )
        })}
      </nav>

      {/* panels */}
      <div className="dd-if-panel" data-tab={activeTab}>

        {/* ===== 1. SITE LOOK ===== */}
        {activeTab === 'site_look' && (
          <div className="dd-if-grid-site">
            <div className="dd-if-selectors">
              {rowSelector('dashboard', dashSel)}

              {rowSelector('auth', authSel)}

              {rowSelector('pwreset', pwresetSel)}

              {/* Page shortcode: registration form and customer dashboard share one page. */}
              <div className="dd-if-card dd-if-shortcode-card">
                <div className="dd-if-card-head">
                  <span className="dd-if-card-ic dd-if-tone-coral"><Code2 size={18} strokeWidth={2} /></span>
                  <div>
                    <h3>{t('admin.general.site_look.page_shortcode_title', 'Dashboard & registration page')}</h3>
                    <p>{t('admin.general.site_look.page_shortcode_desc', 'Add this shortcode to a page. Signed-out visitors see the registration form, and signed-in customers see their dashboard on the same page.')}</p>
                  </div>
                </div>
                <div className="dd-if-shortcode-body">
                  <div className="dd-if-code">
                    <code>[dracodesk_customer_dashboard]</code>
                    <button
                      type="button"
                      className="dd-if-btn dd-if-btn--coral dd-border"
                      onClick={() => {
                        navigator.clipboard.writeText('[dracodesk_customer_dashboard]').then(() => {
                          handleToast(t('admin.general.site_look.page_shortcode_copied', 'Shortcode copied!'))
                        }).catch(() => {})
                      }}
                    >
                      <Copy size={14} strokeWidth={2} />{t('common.copy', 'Copy')}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* favorites side card */}
            <aside className="dd-if-side-card">
              <div className="dd-if-card-head">
                <span className="dd-if-card-ic dd-if-tone-berry"><Heart size={19} strokeWidth={2} /></span>
                <div>
                  <h3>{t('admin.general.site_look.fav_system_title', 'Favorites System')}</h3>
                  <p>{t('admin.general.customer_wishlists_heart_button_product_pages')}</p>
                </div>
                {!favOn && <span className="dd-if-tag-round">{t('admin.general.tied_favorites_system')}</span>}
              </div>

              <div className="dd-if-side-body">
              <div
                className="dd-if-master"
                role="switch"
                aria-checked={favOn}
                tabIndex={0}
                onClick={() => patch({ favorites_enabled: favOn ? 0 : 1 })}
                onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); patch({ favorites_enabled: favOn ? 0 : 1 }) } }}
              >
                <span className="dd-if-master-ic"><Heart size={17} strokeWidth={2} /></span>
                <span className="dd-if-master-tx">
                  <b>{t('admin.general.turn_favorites')}</b>
                  <small>{t('admin.general.when_off_heart_button_style_library')}</small>
                </span>
                <span className={`dd-if-state${favOn ? '' : ' is-off'}`}>{favOn ? t('admin.general.on') : t('common.off')}</span>
                <span className={`dd-if-switch${favOn ? ' is-on' : ''}`} aria-hidden="true"><span className="knob" /></span>
              </div>

              {favOn && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="dd-if-field">
                    <label>{t('admin.general.site_look.fav_placement', 'Button placement on product page')}</label>
                    <div className="dd-if-select">
                      <select
                        value={String(iface.favorites_placement || 'manual')}
                        onChange={(e) => patch({ favorites_placement: e.target.value })}
                      >
                        <option value="manual">{t('admin.general.site_look.fav_placement_manual', 'Manual (shortcode)')}</option>
                        <option value="before_add_to_cart">{t('admin.general.site_look.fav_placement_before', 'Above add to cart button')}</option>
                        <option value="beside_add_to_cart">{t('admin.general.site_look.fav_placement_beside', 'Beside add to cart button')}</option>
                        <option value="after_add_to_cart">{t('admin.general.site_look.fav_placement_after', 'Below add to cart button')}</option>
                        <option value="after_summary">{t('admin.general.site_look.fav_placement_summary', 'After product summary')}</option>
                      </select>
                      <ChevronsUpDown size={14} strokeWidth={2} className="dd-if-arrow" />
                    </div>
                    <p className="dd-if-hint">{t('admin.general.site_look.fav_placement_hint', 'Choose where the favorites button appears on the product page automatically.')}</p>
                  </div>

                  {String(iface.favorites_placement || 'manual') === 'manual' && (
                    <div className="dd-if-field">
                      <label>{t('admin.general.site_look.fav_shortcode_label', 'Shortcode to place manually')}</label>
                      <div className="dd-if-code">
                        <code>[dracodesk_favorite_button]</code>
                        <button
                          type="button"
                          className="dd-if-btn dd-if-btn--coral dd-border"
                          onClick={() => {
                            navigator.clipboard.writeText('[dracodesk_favorite_button]').then(() => {
                              handleToast(t('admin.general.site_look.fav_shortcode_copied', 'Shortcode copied!'))
                            }).catch(() => {})
                          }}
                        >
                          <Copy size={14} strokeWidth={2} />{t('common.copy', 'Copy')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* favorites button style library */}
                  <div
                    role="button"
                    tabIndex={0}
                    className="dd-if-sel dd-if-sel--fav"
                    onClick={() => openLib('fav')}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLib('fav') } }}
                  >
                    <span className="dd-if-sel-snap"><Snapshot kind="fav" template={favSel} locale={customerPreviewLocale} /></span>
                    <span className="dd-if-sel-body">
                      <span className="dd-if-sel-kicker"><i />{t('admin.general.fav_style', 'FAV STYLE')}</span>
                      <span className="dd-if-sel-name">{favSel.name}</span>
                      <span className="dd-if-sel-desc">{favSel.description}</span>
                    </span>
                    <span className="dd-if-sel-side">
                      <button type="button" className="dd-if-btn dd-if-btn--coral" onClick={(e) => { e.stopPropagation(); openLib('fav') }}>
                        <Layers size={14} strokeWidth={2} />{t('admin.general.template_library')}
                      </button>
                    </span>
                  </div>
                </div>
              )}

              {!favOn && (
                <div className="dd-if-notice dd-if-notice--berry">
                  <span className="dd-if-notice-ic"><Heart size={15} strokeWidth={2} /></span>
                  <span>{t('admin.general.favorites_system_currently_off_heart_button')}</span>
                </div>
              )}
              </div>
            </aside>
          </div>
        )}

        {/* ===== 2. LANGUAGE ===== */}
        {activeTab === 'language' && (
          <div className="dd-if-card">
            <div className="dd-if-card-head">
              <span className="dd-if-card-ic dd-if-tone-mint"><Globe size={18} strokeWidth={2} /></span>
              <div>
                <h3>{t('admin.general.system_languages')}</h3>
                <p>{t('admin.general.choose_interface_language_admins_customers_use')}</p>
              </div>
              <span className="dd-if-tag-round">{pad2(LOCALES.length)} {t('admin.general.languages')}</span>
            </div>

            <div className="dd-if-lang-grid">
              {/* admin interface */}
              <article className="dd-if-lang-card">
                <div className="dd-if-lang-head">
                  <span className="dd-if-lang-head-ic dd-if-tone-coral"><Wand2 size={17} strokeWidth={2} /></span>
                  <div><b>{t('admin.general.admin_interface_language')}</b><small>{t('admin.general.admin_interface', 'ADMIN INTERFACE')}</small></div>
                </div>
                <div className="dd-if-lang-cols">
                  <ModeCard
                    on={adminMode === 'auto'}
                    vars={MODE_AUTO_VARS}
                    icon={<RefreshCw size={15} strokeWidth={2} />}
                    title={t('admin.general.follow_wordpress')}
                    desc={t('admin.general.every_admin_sees_wordpress_language_selected')}
                    onClick={() => patch({ admin_language_mode: 'auto' })}
                  />
                  <ModeCard
                    on={adminMode === 'force'}
                    vars={MODE_CORAL_VARS}
                    icon={<Wand2 size={15} strokeWidth={2} />}
                    title={t('admin.general.pin_one_language')}
                    desc={t('admin.general.pin_single_language_all_admins_no')}
                    onClick={() => patch({ admin_language_mode: 'force' })}
                  />
                </div>
                {adminMode === 'force' && (
                  <div className="dd-if-collapse is-open">
                    <div className="dd-if-field">
                      <label>{t('admin.general.forced_language_admin_interface')}</label>
                      <LocaleStrip value={String(iface.admin_forced_locale || 'en_US')} onChange={(v) => patch({ admin_forced_locale: v })} />
                    </div>
                  </div>
                )}
              </article>

              {/* customer interface */}
              <article className="dd-if-lang-card">
                <div className="dd-if-lang-head">
                  <span className="dd-if-lang-head-ic dd-if-tone-mint"><Heart size={17} strokeWidth={2} /></span>
                  <div><b>{t('admin.general.customer_interface_language')}</b><small>{t('admin.general.customer_interface', 'CUSTOMER INTERFACE')}</small></div>
                </div>
                <div className="dd-if-lang-cols">
                  <ModeCard
                    on={custMode === 'auto'}
                    vars={MODE_AUTO_VARS}
                    icon={<RefreshCw size={15} strokeWidth={2} />}
                    title={t('admin.general.follow_wordpress')}
                    desc={t('admin.general.customer_reads_language_his_sign_across')}
                    onClick={() => patch({ customer_language_mode: 'auto' })}
                  />
                  <ModeCard
                    on={custMode === 'force'}
                    vars={MODE_MINT_VARS}
                    icon={<Globe size={15} strokeWidth={2} />}
                    title={t('admin.general.pin_one_language')}
                    desc={t('admin.general.pin_single_language_every_site_user')}
                    onClick={() => patch({ customer_language_mode: 'force' })}
                  />
                </div>
                {custMode === 'force' && (
                  <div className="dd-if-collapse is-open">
                    <div className="dd-if-field">
                      <label>{t('admin.general.forced_language_customer_interface')}</label>
                      <LocaleStrip value={String(iface.customer_forced_locale || 'en_US')} onChange={(v) => patch({ customer_forced_locale: v })} />
                    </div>
                  </div>
                )}
              </article>
            </div>

            <div className="dd-if-lang-cols-note">
              <div className="dd-if-notice">
                <span className="dd-if-notice-ic"><Info size={15} strokeWidth={2} /></span>
                <span>{t('admin.general.forced_language_applies_auth_pages_customer')}</span>
              </div>
            </div>
          </div>
        )}

        {/* ===== 3. DASHBOARD TABS ===== */}
        {activeTab === 'tabs' && (
          <div className="dd-if-card">
            <div className="dd-if-card-head">
              <span className="dd-if-card-ic dd-if-tone-honey"><Layers size={18} strokeWidth={2} /></span>
              <div>
                <h3>{t('admin.general.customer_dashboard_tab_order')}</h3>
                <p>{t('admin.general.drag_card_up_down_reorder_tabs')}</p>
              </div>
              <span className="dd-if-tag-round">{pad2(iface.dashboard_tabs.length)} {t('admin.general.tabs')}</span>
            </div>

            <div
              className="dd-if-drag-grid"
              onDragEnd={() => { setDragId(null); setDragOverId(null) }}
            >
              {iface.dashboard_tabs.map((tab, idx) => {
                const isRewardsLocked = tab.id === 'rewards' && loyaltyUnavailable
                const isFavoritesLocked = tab.id === 'favorites' && !favOn
                const locked = isRewardsLocked || isFavoritesLocked
                const on = !locked && !!tab.enabled
                return (
                  <div
                    key={tab.id}
                    className={`dd-if-drag${on ? ' is-on' : ' is-off'}${dragId === tab.id ? ' dragging' : ''}${dragOverId === tab.id && dragId !== tab.id ? ' drag-over' : ''}`}
                    draggable
                    onDragStart={(e) => { setDragId(tab.id); try { e.dataTransfer.setData('text/plain', tab.id) } catch { /* old engines */ } e.dataTransfer.effectAllowed = 'move' }}
                    onDragOver={(e) => { e.preventDefault(); setDragOverId(tab.id) }}
                    onDrop={(e) => { e.preventDefault(); const fromId = dragId || e.dataTransfer.getData('text/plain'); if (fromId && fromId !== tab.id) moveTab(fromId, tab.id) }}
                  >
                    <span className="dd-if-drag-grip"><GripVertical size={15} strokeWidth={2} /></span>
                    <span className="dd-if-pos">{idx + 1}</span>
                    <span className="dd-if-drag-tx"><b>{tabLabel(tab.id)}</b><small>{tab.id.toUpperCase()}</small></span>
                    {isFavoritesLocked && <span className="dd-if-drag-lock"><Lock size={10} strokeWidth={2.4} />{t('admin.general.tied_favorites_system')}</span>}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={tabLabel(tab.id)}
                      className={`dd-if-switch dd-border${on ? ' is-on' : ''}${locked ? ' is-lock' : ''}`}
                      onClick={() => toggleTab(idx)}
                    >
                      <span className="knob" />
                    </button>
                  </div>
                )
              })}
            </div>

            <div className="dd-if-foot-chip">
              <span className="dd-if-mchip"><ChevronsUpDown size={11} strokeWidth={2.2} /> {t('admin.general.drag')}</span>
            </div>

            <div className="dd-if-toggles-note">
              {rewardsDisabledNotice && (
                <div className="dd-if-notice">
                  <span className="dd-if-notice-ic"><Gift size={15} strokeWidth={2} /></span>
                  <span>{t('admin.general.rewards_tab_tied_loyalty_system_enable')}</span>
                </div>
              )}
              {favoritesDisabledNotice && (
                <div className="dd-if-notice dd-if-notice--berry">
                  <span className="dd-if-notice-ic"><Heart size={15} strokeWidth={2} /></span>
                  <span>{t('admin.general.favorites_tab_tied_favorites_system_enable')}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* floating save bar */}
      <div className={`dd-if-savebar${dirty ? ' is-dirty' : ''}`}>
        <div className="dd-if-save-pill">
          <div className="dd-if-save-meta">
            <span className="dd-if-save-dot" />
            <div className="dd-if-save-title">
              <b>{dirty ? t('admin.general.changes_waiting_saved') : t('admin.general.all_changes_saved')}</b>
              <small>{t('admin.general.interface_appearance', 'INTERFACE & APPEARANCE · DRACODESK')}</small>
            </div>
          </div>
          <div className="dd-if-save-actions">
            <button
              type="button"
              className="dd-if-btn dd-if-btn--ghost dd-border"
              disabled={!dirty || saving}
              onClick={undoChanges}
            >
              <RotateCcw size={14} strokeWidth={2} />{t('common.undo')}
            </button>
            <button
              type="button"
              className="dd-if-btn-save dd-border"
              disabled={saving}
              onClick={save}
            >
              {saving ? <span className="dd-if-spin" /> : <Save size={15} strokeWidth={2} />}
              <span>{saving ? t('common.saving', 'Saving...') : t('common.save_changes', 'Save Changes')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===== template library modal ===== */}
      <div className={`dd-if-lib${libGroup ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label={libGroup ? GROUP_META[libGroup].title : undefined}>
        <div className="dd-if-lib-bg" onClick={closeLib} />
        <div className="dd-if-lib-card" onClick={(e) => e.stopPropagation()}>
          <div className="dd-if-lib-head">
            <span className={`dd-if-lib-ic ${libGroup ? GROUP_META[libGroup].tone : ''}`}>
              {libGroup ? ((IconComp) => <IconComp size={23} strokeWidth={2} />)(GROUP_META[libGroup].icon) : <Layers size={23} strokeWidth={2} />}
            </span>
            <div className="dd-if-lib-titles">
              <h3>{libGroup ? GROUP_META[libGroup].title : ''}</h3>
              <p>
                {t('admin.general.pick_template_closest_brand_current_pick')}{' '}
                {libGroup && <b className="dd-if-prosel">{selectedTemplateOf(libGroup).name}</b>}
              </p>
            </div>
            <button type="button" className="dd-if-close dd-border" aria-label={t('common.close')} onClick={closeLib}>
              <X size={19} strokeWidth={2} />
            </button>
          </div>

          <div className="dd-if-lib-tools">
            <div className="dd-if-search">
              <Search size={15} strokeWidth={2} />
              <input
                value={libQuery}
                onChange={(e) => setLibQuery(e.target.value)}
                placeholder={t('admin.general.search_name_description')}
                autoComplete="off"
              />
            </div>
            <div className="dd-if-filters">
              {([
                { id: 'all', label: t('common.all') },
                { id: 'free', label: t('common.free') },
                { id: 'pro', label: t('common.pro_badge') },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`dd-if-filter${libFilter === f.id ? ' is-on' : ''}`}
                  onClick={() => setLibFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="dd-if-lib-count">{pad2(libFiltered.length)} / {pad2(libList.length)} TEMPLATES</span>
          </div>

          {libGroup === 'pwreset' && iface && (
            <div className="dd-if-pwreset-head" style={{ padding: '14px 18px', borderBottom: '1px solid var(--dd-border, #e5e7eb)', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <div role="group" aria-label={t('admin.general.pwreset.header_type', 'Email header')} style={{ display: 'flex', gap: 6 }}>
                {([
                  { id: 'site_logo', label: t('admin.general.pwreset.header_logo', 'Logo') },
                  { id: 'site_name', label: t('common.store_name', 'Store name') },
                ] as const).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`dd-if-filter${(iface.password_reset_header_type || 'site_logo') === o.id ? ' is-on' : ''}`}
                    onClick={() => patch({ password_reset_header_type: o.id })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {(iface.password_reset_header_type || 'site_logo') === 'site_logo' ? (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="dd-if-btn dd-if-btn--ghost dd-border"
                    onClick={() => {
                      const w = window as any
                      if (w.wp && w.wp.media) {
                        const frame = w.wp.media({ title: t('admin.general.pwreset.pick_logo', 'Pick email logo'), multiple: false, library: { type: 'image' } })
                        frame.on('select', () => {
                          const sel = frame.state().get('selection').first()
                          if (sel) patch({ password_reset_logo_id: Number(sel.get('id')) || 0 })
                        })
                        frame.open()
                      }
                    }}
                  >
                    {t('admin.general.pwreset.pick_logo', 'Pick email logo')}
                    {(iface.password_reset_logo_id || 0) > 0 ? ` (#${iface.password_reset_logo_id})` : ''}
                  </button>
                  {(iface.password_reset_logo_id || 0) > 0 && (
                    <button type="button" className="dd-if-btn dd-if-btn--ghost dd-border" onClick={() => patch({ password_reset_logo_id: 0 })}>
                      {t('admin.general.pwreset.logo_auto', 'Use automatic logo')}
                    </button>
                  )}
                  <small style={{ opacity: 0.7 }}>{t('admin.general.pwreset.logo_hint', 'Optional override. Empty = theme logo → site icon.')}</small>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
                  <input
                    value={String(iface.password_reset_custom_name || '')}
                    onChange={(e) => patch({ password_reset_custom_name: e.target.value.slice(0, 80) })}
                    placeholder={t('admin.general.pwreset.custom_name_ph', 'Store name as it appears in emails (empty = site title)')}
                    maxLength={80}
                    style={{ flex: 1, minWidth: 220 }}
                    className="dd-if-input"
                  />
                </div>
              )}
            </div>
          )}

          <div className="dd-if-lib-body">
            <div className="dd-if-lib-grid">
              {libGroup && libFiltered.map((tpl) => {
                const isSel = tpl.id === selectedIdOf(libGroup)
                const isLocked = lockedList.includes(tpl.id)
                const editable = (libGroup === 'auth' && EDITABLE_AUTH.includes(tpl.id) && !isLocked)
                  || (libGroup === 'dashboard' && EDITABLE_DASHBOARD.includes(tpl.id) && !isLocked)
                return (
                  <article key={tpl.id} className={`dd-if-tpl${isSel ? ' is-selected' : ''}${isLocked ? ' is-locked' : ''}`}>
                    <div className="dd-if-tpl-stage-wrap">
                      <div className="dd-if-tpl-top">
                        {isSel && !isLocked ? (
                          <span className="dd-if-tpl-active"><i />{t('common.active', 'ACTIVE').toUpperCase()}</span>
                        ) : isLocked ? (
                          <span className="dd-if-pro"><Lock size={10} strokeWidth={2.4} />{t('common.pro_badge', 'PRO').toUpperCase()}</span>
                        ) : null}
                        <button
                          type="button"
                          className="dd-if-tpl-act dd-border"
                          onClick={() => openViewer(libGroup, tpl)}
                        >
                          <Eye size={12} strokeWidth={2.2} />{t('admin.general.templates.preview', 'Preview')}
                        </button>
                      </div>

                      <div className="dd-if-tpl-stage">
                        <Snapshot kind={libGroup} template={tpl} locale={customerPreviewLocale} />
                      </div>
                    </div>

                    <div className="dd-if-tpl-body">
                      <h4>{tpl.name}</h4>
                      <p className="dd-if-tpl-desc">{tpl.description}</p>
                      <div className="dd-if-tpl-foot">
                        {isLocked ? (
                          <button
                            type="button"
                            className="dd-if-btn-tpl dd-if-btn-tpl--lock dd-border"
                            onClick={() => window.open(getUpgradeUrl(), '_blank', 'noopener')}
                          >
                            <Lock size={13} strokeWidth={2.2} />{t('admin.general.get_pro')}
                          </button>
                        ) : isSel ? (
                          <span className="dd-if-btn-tpl dd-if-btn-tpl--on">
                            <Check size={13} strokeWidth={2.6} />{t('admin.general.currently_active')}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="dd-if-btn-tpl dd-if-btn-tpl--dark dd-border"
                            onClick={() => { selectTemplate(libGroup, tpl.id); handleToast(`${tpl.name} — ` + t('admin.general.template_now_picked_customer_dashboard_uses')); setTimeout(closeLib, 500) }}
                          >
                            {t('admin.general.pick_now')}
                          </button>
                        )}
                        {editable && (
                          <button
                            type="button"
                            className="dd-if-edit dd-border"
                            title={t('admin.general.opens_template_editor_new_tab')}
                            onClick={() => openTemplateEditorInNewTab(tpl.id)}
                          >
                            <Pencil size={13} strokeWidth={2} />{t('common.edit')}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
            {libGroup && libFiltered.length === 0 && (
              <div className="dd-if-lib-empty"><Search size={26} strokeWidth={2} />{t('admin.general.no_template_matches_try_another_search')}</div>
            )}
          </div>
        </div>
      </div>

      {/* ===== template preview lightbox ===== */}
      <div className={`dd-if-viewer${viewer.open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label={viewer.open ? viewer.template.name : undefined}>
        <div className="dd-if-view-bg" onClick={closeViewer} />
        <div className="dd-if-view-card" onClick={(e) => e.stopPropagation()}>
          <div className="dd-if-view-head">
            <span className="dd-if-view-ic dd-if-tone-coral"><Eye size={17} strokeWidth={2} /></span>
            <div className="dd-if-view-titles">
              <h3>{viewer.template.name || t('admin.general.template_preview')}</h3>
              <p>{GROUP_META[viewer.kind].kn}</p>
            </div>
            <button type="button" className="dd-if-close dd-border" aria-label={t('common.close')} onClick={closeViewer}>
              <X size={19} strokeWidth={2} />
            </button>
          </div>

          <div className="dd-if-view-body">
            <div className={`dd-if-view-stage${(viewer.kind === 'pwreset' && viewer.gif) || viewer.image || (viewer.kind === 'fav' && (viewer.video || (!viewer.locked && viewer.html))) ? ' dd-if-view-stage--img' : ' dd-if-view-frame'}`}>
              {viewer.loading ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 220, color: '#837A70', fontWeight: 800, fontSize: 12 }}>
                  <span className="dd-if-spin dd-if-spin--dark" />{t('common.loading', 'Loading...')}
                </div>
              ) : viewer.error ? (
                <div style={{ padding: 22, color: '#B02A56', fontWeight: 800, fontSize: 12, textAlign: 'center' }}>{viewer.error}</div>
              ) : viewer.image ? (
                <img
                  src={viewer.image}
                  alt={viewer.template.name}
                  className="dd-if-view-img"
                  style={{ maxHeight: 'none' }}
                  onError={(e) => { e.currentTarget.style.display = 'none' }}
                />
              ) : viewer.video ? (
                <FavoritesAnimMedia
                  video={viewer.video}
                  poster={getPreviewImageUrl(viewer.template.id) || undefined}
                  gif={viewer.gif || undefined}
                  title={viewer.template.name}
                />
              ) : viewer.gif ? (
                <img
                  src={viewer.gif}
                  alt={viewer.template.name}
                  className="dd-if-view-img"
                  onError={(e) => { e.currentTarget.style.display = 'none' }}
                />
              ) : viewer.html ? (
                <FavoritesButtonStaticPreview html={viewer.html} previewLocale={customerPreviewLocale} title="favorites-preview-viewer" />
              ) : viewer.template.id ? (
                <div style={{ padding: 26, textAlign: 'center', color: '#837A70', fontWeight: 800, fontSize: 12, lineHeight: 1.8 }}>
                  {t('admin.general.templates.anim_soon', 'Animated preview coming soon')}
                </div>
              ) : null}
            </div>
          </div>

          <div className="dd-if-view-actions">
            {viewer.locked ? <span className="dd-if-tag">{t('admin.general.paid_template_subscribe_pro_use')}</span> : null}
            {(viewer.image || viewer.gif) ? (
              <a
                className="dd-if-btn dd-if-btn--ghost dd-border"
                href={viewer.image || viewer.gif}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginInlineStart: 0 }}
              >
                <Maximize2 size={13} strokeWidth={2.2} />{t('admin.general.open_full_size', 'Open full size')}
              </a>
            ) : null}
            {viewer.template.id && viewer.template.id === selectedIdOf(viewer.kind) && !viewer.locked ? (
              <span className="dd-if-btn dd-if-btn-tpl--on"><Check size={13} strokeWidth={2.6} />{t('admin.general.currently_active')}</span>
            ) : viewer.locked ? (
              <button
                type="button"
                className="dd-if-btn dd-if-btn--ghost dd-border"
                onClick={() => window.open(getUpgradeUrl(), '_blank', 'noopener')}
              >
                <Lock size={13} strokeWidth={2.2} />{t('admin.general.get_pro')}
              </button>
            ) : viewer.template.id ? (
              <button
                type="button"
                className="dd-if-btn dd-if-btn--dark dd-border"
                onClick={() => { selectTemplate(viewer.kind, viewer.template.id); handleToast(`${viewer.template.name} — ` + t('admin.general.template_now_picked_customer_dashboard_uses')); closeViewer() }}
              >
                <Check size={13} strokeWidth={2.4} />{t('admin.general.pick_now')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

// Selection row labels (kicker + snapshot badge) and tone classes, matching the approved preview.
const ROW_META: Record<'dashboard' | 'auth' | 'pwreset', { sel: string; kicker: string }> = {
  dashboard: { sel: 'sel--dash', kicker: 'DASHBOARD TEMPLATE' },
  auth: { sel: 'sel--auth', kicker: 'AUTH PAGE TEMPLATE' },
  pwreset: { sel: 'sel--pwreset', kicker: 'PASSWORD RESET EMAIL' },
}

// Library metadata (labels are resolved through RT at render time).
const GROUP_META: Record<LibGroup, { title: string; kn: string; tone: string; icon: React.ElementType }> = {
  dashboard: { title: t('admin.general.customer_dashboard_template_library'), kn: 'DASHBOARD TEMPLATES', tone: 'dd-if-tone-coral', icon: Layers },
  auth: { title: t('admin.general.auth_page_template_library'), kn: 'AUTH PAGE TEMPLATES', tone: 'dd-if-tone-berry', icon: Lock },
  fav: { title: t('admin.general.favorites_button_style_library'), kn: 'FAVORITES BUTTON STYLES', tone: 'dd-if-tone-berry', icon: Heart },
  pwreset: { title: t('admin.general.password_reset_email_template_library'), kn: 'PASSWORD RESET EMAIL TEMPLATES', tone: 'dd-if-tone-honey', icon: KeyRound },
}

export default GeneralSettings
