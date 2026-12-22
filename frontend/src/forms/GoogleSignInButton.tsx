import React, { useEffect, useRef, useState } from 'react'
import { t } from '../shared/i18n'

declare global {
  interface Window {
    google?: any
    __dracodeskGisCallbacks?: Record<string, (resp: any) => void>
  }
}

interface GoogleSignInButtonProps {
  enabled: boolean
  clientId: string
  onCredential: (idToken: string) => void | Promise<void>
  loading: boolean
  dir?: string
  variant?: 'default' | 'compact'
  className?: string
  blockReason?: string
  locale?: string
}

const GoogleIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size}>
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
)

let gisScriptPromise: Promise<void> | null = null
let gisStylesInjected = false

function injectGisStyles(){
  if (gisStylesInjected || typeof document === 'undefined') return
  gisStylesInjected = true
  const css = `
.dd-gis-wrap{position:relative;width:100%;display:flex !important;justify-content:center !important;align-items:center;isolation:isolate;margin:0 auto;text-align:center !important}
.dd-gis-wrap::before{content:"";position:absolute;left:50%;top:0;bottom:0;width:100%;max-width:420px;transform:translateX(-50%);border-radius:9999px;box-shadow:0 1px 2px rgba(15,23,42,.06),0 4px 14px rgba(66,133,244,.10);pointer-events:none;transition:box-shadow .25s ease}
.dd-gis-wrap:hover::before{box-shadow:0 2px 4px rgba(15,23,42,.08),0 8px 22px rgba(66,133,244,.18)}
.dd-gis-wrap.compact::before{max-width:320px}
.dd-gis-wrap > div{margin:0 auto !important;display:block !important;width:auto !important;max-width:none}
.dd-gis-wrap iframe{border-radius:9999px !important;overflow:hidden !important;transition:transform .2s ease,box-shadow .2s ease;height:48px !important;display:block;margin:0 auto}
.dd-gis-wrap.compact iframe{height:42px !important}
.dd-gis-wrap[aria-busy="true"]::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:100%;max-width:420px;transform:translateX(-50%);border-radius:9999px;background:rgba(255,255,255,.55);backdrop-filter:blur(2px);pointer-events:none}
.dd-gis-wrap.compact[aria-busy="true"]::after{max-width:320px}
.dd-gis-wrap #container-div,.dd-gis-wrap .haAclf{margin-left:auto !important;margin-right:auto !important;display:block !important;text-align:center !important}
.dd-gis-wrap iframe[src*="accounts.google.com"]{margin:0 auto !important;display:block !important}
#container-div,.haAclf{margin-left:auto !important;margin-right:auto !important;display:block !important;width:fit-content !important;max-width:100% !important;text-align:center !important;float:none !important;clear:both !important;position:relative !important;inset-inline-start:0 !important}
#container-div>div,.haAclf>div{margin:0 auto !important;display:block !important;text-align:center !important;float:none !important}
div:has(>#container-div),div:has(>.haAclf){text-align:center !important}
`
  const tag = document.createElement('style')
  tag.setAttribute('data-dracodesk-gis', '1')
  tag.appendChild(document.createTextNode(css))
  document.head.appendChild(tag)
}

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve()
  if (gisScriptPromise) return gisScriptPromise
  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-dracodesk-gis="1"]')
    if (existing){
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('gis_load_failed')))
      return
    }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.defer = true
    s.dataset.dracodeskGis = '1'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('gis_load_failed'))
    document.head.appendChild(s)
  })
  return gisScriptPromise
}

const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  enabled,
  clientId,
  onCredential,
  loading,
  dir = 'ltr',
  variant = 'default',
  className = '',
  blockReason,
  locale,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null)
  const innerRef = useRef<HTMLDivElement | null>(null)
  const [gisReady, setGisReady] = useState(false)
  const callbackRef = useRef(onCredential)
  callbackRef.current = onCredential

  useEffect(() => {
    if (!enabled || !clientId) return
    let mounted = true
    loadGisScript()
      .then(() => { if (mounted) setGisReady(true) })
      .catch(() => { if (mounted) setGisReady(false) })
    return () => { mounted = false }
  }, [enabled, clientId])

  useEffect(() => {
    if (!enabled || !clientId || !gisReady) return
    if (!window.google || !window.google.accounts || !window.google.accounts.id) return
    if (!innerRef.current) return

    if (!window.__dracodeskGisCallbacks) window.__dracodeskGisCallbacks = {}
    const cbName = `__dracodeskGisCb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
    window.__dracodeskGisCallbacks[cbName] = (resp: any) => {
      const token = resp && typeof resp.credential === 'string' ? resp.credential : ''
      if (token) {
        try { Promise.resolve(callbackRef.current(token)).catch(() => {}) } catch (_) {}
      }
    }

    try {
      injectGisStyles()
      const gisLocale = (() => {
        if (locale === 'ar' || locale === 'en') return locale
        return undefined
      })()
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: window.__dracodeskGisCallbacks[cbName],
        cancel_on_tap_outside: false,
        auto_select: false,
        itp_support: true,
        locale: gisLocale,
        use_fedcm_for_prompt: false,
      })
      const size = variant === 'compact' ? 'medium' : 'large'
      const text = 'continue_with'
      const shape = 'pill'
      const width = variant === 'compact' ? 320 : 400
      innerRef.current.innerHTML = ''
      window.google.accounts.id.renderButton(innerRef.current, {
        type: 'standard',
        theme: 'outline',
        size,
        text,
        shape,
        width,
        logo_alignment: 'left',
        locale: gisLocale,
      })
    } catch (_) {
      // GIS not available in this environment
    }

    return () => {
      try { delete window.__dracodeskGisCallbacks?.[cbName] } catch (_) {}
      if (innerRef.current) innerRef.current.innerHTML = ''
    }
  }, [enabled, clientId, gisReady, variant, locale])

  if (!enabled) return null
  const isBlocked = !!blockReason

  if (isBlocked || !clientId || !gisReady) {
    const label = t('auth.google.signIn', 'Sign in with Google')
    const size = variant === 'compact' ? 16 : 20
    return (
      <button
        type="button"
        disabled
        className={`dd-w-full dd-flex dd-items-center dd-justify-center dd-gap-3 dd-px-5 ${variant === 'compact' ? 'dd-py-2.5' : 'dd-py-3.5'} dd-bg-white dd-border dd-border-slate-200 dd-rounded-full dd-font-${variant === 'compact' ? 'semibold' : 'bold'} dd-text-${variant === 'compact' ? 'sm' : 'base'} dd-text-slate-700 dd-shadow-sm dd-opacity-60 dd-cursor-not-allowed dd-transition-all ${className}`}
        dir={dir}
        title={isBlocked ? blockReason || '' : undefined}
      >
        {loading ? (
          <span className="dd-inline-block dd-w-5 dd-h-5 dd-border-2 dd-border-slate-400 dd-border-t-transparent dd-rounded-full dd-animate-spin" />
        ) : (
          <GoogleIcon size={size} />
        )}
        {loading ? t('auth.google.redirecting', 'Redirecting to Google...') : label}
      </button>
    )
  }

  return (
    <div
      ref={outerRef}
      className={`dd-w-full dd-flex dd-items-center dd-justify-center dd-text-center ${className}`}
      dir={dir}
      style={{ minHeight: variant === 'compact' ? 50 : 56, textAlign: 'center', display: 'flex', justifyContent: 'center', alignItems: 'center' }}
    >
      <div
        ref={innerRef}
        className={`dd-gis-wrap ${variant === 'compact' ? 'compact' : ''}`}
        aria-busy={loading ? 'true' : 'false'}
        style={{ display: 'inline-block', textAlign: 'center', direction: 'ltr' }}
      />
    </div>
  )
}

export const GoogleDivider: React.FC<{ dir?: string }> = ({ dir = 'ltr' }) => (
  <div className="dd-flex dd-items-center dd-gap-4" dir={dir}>
    <div className="dd-flex-1 dd-h-px dd-bg-gray-200"></div>
    <span className="dd-text-sm dd-font-medium dd-text-gray-400 dd-uppercase dd-tracking-wider">{t('auth.google.or', 'or')}</span>
    <div className="dd-flex-1 dd-h-px dd-bg-gray-200"></div>
  </div>
)

export default GoogleSignInButton
