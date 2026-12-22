import React, { useState, Suspense, lazy } from 'react'
import '../../styles/settings.css'
import { getUiDir, t } from '../../shared/i18n'
import { usePermissions } from '../context/PermissionsContext'
import { useModules } from '../../shared/ModulesContext'
import {
  Lock,
  Loader2,
  Star,
  ShieldCheck,
  Headphones,
  LayoutTemplate,
  Mail,
  RefreshCw,
  KeyRound,
  Sparkles,
} from 'lucide-react'
import { AdminTabContainer } from '../../shared/components/AdminTabContainer'

const LoyaltySettings = lazy(() => import('./LoyaltySettings'))
const AuthSecuritySettings = lazy(() => import('./AuthSecuritySettings'))
const SupportSettings = lazy(() => import('./SupportSettings'))
const GeneralSettings = lazy(() => import('./GeneralSettings'))
const EmailsNotificationsSettings = lazy(() => import('./EmailsNotificationsSettings'))
const DataSyncSettings = lazy(() => import('./DataSyncSettings'))

// Ids the free app owns and shapes natively. Any other id = injected slot
// (registered by the paid add-on through the Extension API, Phase 1).
// Phase 12: `licensing` is no longer a free id — the add-on registers it.
const BASE_SETTINGS_TAB_IDS = new Set<string>(['loyalty', 'auth_security', 'support', 'interface_appearance', 'emails_notifications', 'data_sync'])

const SETTINGS_TAB_RESTORE_KEY = 'dracodesk:settings-tab-restore'
const SETTINGS_TAB_RESTORE_MAX_AGE_MS = 15000

// One-shot restore after a save/reload flow (support mode, license activation).
// Any registered settings tab id is accepted; visibility and permissions are
// still enforced below, so an unknown id simply falls back to the first tab.
function readRestoredSettingsTab(): string | null {
  try {
    const raw = window.sessionStorage.getItem(SETTINGS_TAB_RESTORE_KEY)
    if (!raw) return null
    window.sessionStorage.removeItem(SETTINGS_TAB_RESTORE_KEY)
    const parsed = JSON.parse(raw)
    const tab = parsed && typeof parsed.tab === 'string' ? parsed.tab : ''
    if (!tab || !/^[a-z0-9_-]+$/i.test(tab)) return null
    if (typeof parsed.at !== 'number' || Date.now() - parsed.at > SETTINGS_TAB_RESTORE_MAX_AGE_MS) return null
    return tab
  } catch {
    return null
  }
}

// UI copy that is not part of the existing settings keys goes through the

type TabIcon = React.ComponentType<{ size?: number | string; strokeWidth?: number | string }>

const TAB_ICONS: Record<string, TabIcon> = {
  loyalty: Star,
  auth_security: ShieldCheck,
  support: Headphones,
  interface_appearance: LayoutTemplate,
  emails_notifications: Mail,
  data_sync: RefreshCw,
  licensing: KeyRound,
}

const TAB_DESCRIPTIONS: Record<string, string> = {
  loyalty: 'admin.settings.points_tiers_redemption',
  auth_security: 'admin.settings.registration_passwords_login',
  support: 'admin.settings.tickets_chat_complaints',
  interface_appearance: 'admin.settings.template_language_dashboard_tabs',
  emails_notifications: '',
  data_sync: 'admin.settings.import_sync_logs',
  licensing: 'admin.settings.license_key_activation_updates',
}

function toneForTab(id: string): string {
  if (TAB_ICONS[id] && id !== 'licensing') return id
  if (/licen[cs]e|licensing/i.test(id)) return 'licensing'
  return 'extra'
}

function iconForTab(id: string): TabIcon {
  if (TAB_ICONS[id]) return TAB_ICONS[id]
  if (/licen[cs]e|licensing/i.test(id)) return KeyRound
  return Sparkles
}

function descriptionForTab(id: string): string {
  if (id in TAB_DESCRIPTIONS) return TAB_DESCRIPTIONS[id]
  if (/licen[cs]e|licensing/i.test(id)) return TAB_DESCRIPTIONS.licensing
  return 'admin.settings.add_settings'
}

const Settings: React.FC = () => {
  const { canAccessTab, can, isAdmin, loading: permLoading } = usePermissions()
  const { isLocked } = useModules()
  const chatLocked = isLocked('chat')
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<string>(() => readRestoredSettingsTab() || 'loyalty')
  const uiDir = getUiDir()

  // Wait for permissions to load before rendering anything
  if (permLoading) {
    return (
      <div className="dd-set-root dd-set-root--state" dir={uiDir}>
        <div className="dd-set-state">
          <Loader2 size={26} className="dd-set-spin" />
          <p>{t('common.loading', 'Loading...')}</p>
        </div>
      </div>
    )
  }

  // Filter tabs based on specific permissions
  // New refactored structure: Loyalty, Authentication & Security, Support, General, Email Delivery, Data Sync (Phase 12: Licensing moved to the add-on)
  const allTabs: Array<{ id: string; label: string; permission: string; adminOnly?: boolean }> = [
    { id: 'loyalty', label: t('admin.settings.tab.loyalty'), permission: 'settings.edit_loyalty' },
    { id: 'auth_security', label: t('admin.settings.tab.auth_security', 'Authentication & Security'), permission: 'settings.edit_auth' },
    { id: 'support', label: t('admin.settings.tab.support', 'Support System'), permission: 'settings.edit_interface' },
    { id: 'interface_appearance', label: t('admin.settings.tab.interface_appearance', 'Interface & Appearance'), permission: 'settings.edit_interface' },
    { id: 'emails_notifications', label: t('admin.settings.tab.emails_notifications', 'Email Delivery'), permission: 'settings.edit_smtp' },
    { id: 'data_sync', label: t('admin.settings.tab.data_sync', 'Data Sync'), permission: 'settings.edit_interface', adminOnly: true },
  ]

  // Extension tabs registered by the paid add-on via apply_filters('dracodesk_settings_tabs')
  // (Phase 1). Purely additive: ids that overlap the free base are ignored.
  const extensionTabs: Array<{ id: string; label: string; permission: string; adminOnly: boolean }> = (() => {
    const cfg = (window as any).DracoDeskPro || {}
    const raw = Array.isArray(cfg.settingsTabs) ? cfg.settingsTabs : []
    return raw
      .filter((x: any) => x && typeof x.id === 'string' && x.id && !BASE_SETTINGS_TAB_IDS.has(x.id))
      .map((x: any) => ({
        id: String(x.id),
        label: t(String(x.label || x.id), String(x.label || x.id)),
        permission: String(x.permission || 'settings.view'),
        adminOnly: !!(x.admin_only || x.adminOnly),
      }))
  })()

  // Only show tabs user has permission for (stealth mode)
  const visibleTabs = [...allTabs, ...extensionTabs].filter(item => {
    if (item.adminOnly) return isAdmin;
    return can(item.permission);
  })

  // If current tab is not in visible tabs, reset to first visible tab
  const activeTab = visibleTabs.find(t => t.id === tab) ? tab : (visibleTabs[0]?.id || 'loyalty')
  const activeItem = visibleTabs.find(item => item.id === activeTab)
  const ActiveIcon = iconForTab(activeTab)
  const activeTone = toneForTab(activeTab)
  const stageDescriptionKey = activeTab === 'support' && chatLocked
    ? 'admin.settings.tickets_complaints'
    : descriptionForTab(activeTab)

  const showToast = (message: string) => {
    setToast(message)
    setTimeout(() => setToast(null), 2500)
  }

  const showError = (message: string) => {
    setError(message)
    setTimeout(() => setError(null), 3000)
  }

  // Check if user has permission to view settings
  if (!canAccessTab('settings')) {
    return (
      <div className="dd-set-root dd-set-root--state" dir={uiDir}>
        <div className="dd-set-state">
          <span className="dd-set-state-ico is-warn"><Lock size={22} /></span>
          <h3>{t('insights.no_access', 'Access Denied')}</h3>
          <p>{t('admin.settings.no_access_desc', 'You do not have permission to access settings.')}</p>
        </div>
      </div>
    )
  }

  // If no tabs available, show message
  if (visibleTabs.length === 0) {
    return (
      <div className="dd-set-root dd-set-root--state" dir={uiDir}>
        <div className="dd-set-state">
          <span className="dd-set-state-ico"><Lock size={22} /></span>
          <h3>{t('admin.support.no_settings_available', 'No Settings Available')}</h3>
          <p>{t('admin.settings.no_tabs_desc', 'You do not have permission to modify any settings.')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="dd-set-root" dir={uiDir}>
      <div className="dd-set-head">
        <h1 className="dd-set-h1">{t('admin.nav.settings')}<span className="dd-set-h1-dot">.</span></h1>
        <p className="dd-set-sub">{t('admin.settings.description')}</p>
      </div>

      <nav className="dd-set-nav" role="tablist" aria-label={t('admin.settings.settings_sections')}>
        {visibleTabs.map((item) => {
          const Icon = iconForTab(item.id)
          const tone = toneForTab(item.id)
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(item.id)}
              className={`dd-set-tab t-${tone}${isActive ? ' is-on' : ''}`}
            >
              <span className="dd-set-tab-ico" aria-hidden="true"><Icon size={17} strokeWidth={1.9} /></span>
              <span className="dd-set-tab-lbl">{item.label}</span>
            </button>
          )
        })}
      </nav>

      <section className={`dd-set-stage${activeTab === 'loyalty' ? ' dd-set-stage--loyalty' : ''}`} role="tabpanel" aria-label={activeItem?.label || ''}>
        <div className="dd-set-stage-head">
          <span className={`dd-set-stage-ico t-${activeTone}`} aria-hidden="true">
            <ActiveIcon size={21} strokeWidth={1.9} />
          </span>
          <div className="dd-set-stage-titles">
            <div className="dd-set-stage-kicker">{t('admin.nav.settings')}</div>
            <h2 className="dd-set-stage-title">{activeItem?.label}</h2>
            {stageDescriptionKey ? (
              <p className="dd-set-stage-desc">{t(stageDescriptionKey)}</p>
            ) : null}
          </div>
        </div>

        <div className="dd-set-stage-body">
          <Suspense fallback={<div className="dd-set-state dd-set-state--inline"><Loader2 size={22} className="dd-set-spin" /><p>{t('common.loading', 'Loading...')}</p></div>}>
            {/* Each free slot renders its native shape until the paid add-on registers a component for it. */}
            {activeTab === 'loyalty' && <AdminTabContainer tabId="loyalty" fallback={<LoyaltySettings onToast={showToast} onError={showError} />} />}
            {activeTab === 'auth_security' && <AdminTabContainer tabId="auth_security" fallback={<AuthSecuritySettings onToast={showToast} onError={showError} />} />}
            {activeTab === 'support' && <AdminTabContainer tabId="support" fallback={<SupportSettings onToast={showToast} onError={showError} />} />}
            {activeTab === 'interface_appearance' && <AdminTabContainer tabId="interface_appearance" fallback={<GeneralSettings onToast={showToast} onError={showError} />} />}
            {activeTab === 'emails_notifications' && <AdminTabContainer tabId="emails_notifications" fallback={<EmailsNotificationsSettings onToast={showToast} onError={showError} />} />}
            {activeTab === 'data_sync' && <AdminTabContainer tabId="data_sync" fallback={<DataSyncSettings onToast={showToast} onError={showError} />} />}
            {/* Injected (non-original) slots: paid component if registered, else the paid-feature card. */}
            {!BASE_SETTINGS_TAB_IDS.has(activeTab) && <AdminTabContainer tabId={activeTab} />}
          </Suspense>
        </div>
      </section>

      {(toast || error) ? (
        <div
          key={error ? `error-${error}` : `toast-${toast}`}
          className={`dd-set-toast${error ? ' is-error' : ''}`}
          role={error ? 'alert' : 'status'}
        >
          <span className="dd-set-toast-dot"></span>
          <span>{error || toast}</span>
        </div>
      ) : null}
    </div>
  )
}

export default Settings
