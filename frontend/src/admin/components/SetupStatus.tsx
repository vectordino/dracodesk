import React, { useState, useEffect, useCallback } from 'react'
import { getUiDir, t } from '../../shared/i18n'

function buildRestUrl(base: string, route: string) {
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
  return u.toString()
}

interface SetupStatusState {
  complete: boolean
  loading: boolean
  error: string | null
}

/**
 * Polls the backend setup-status endpoint until the DB setup is complete.
 * Used by <App> to decide whether to render the preparing screen or the
 * full admin dashboard. Polling stops once `complete` becomes true.
 */
export function useSetupStatus(): SetupStatusState {
  const [complete, setComplete] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const check = useCallback(async () => {
    const cfg = (window as any).DracoDeskPro || {}
    const base = String(cfg.restUrl || window.location.origin)
    const url = buildRestUrl(base, 'dracodesk/v1/setup-status')
    try {
      const res = await fetch(url, { headers: { 'X-WP-Nonce': String(cfg.nonce || '') } })
      if (!res.ok) {
        if (res.status === 403) {
          setComplete(true)
          setError(null)
          setLoading(false)
          return true
        }
        setError('http_error')
        setLoading(false)
        return false
      }
      const raw = await res.text()
      let json: any = null
      try {
        // بعض ملفات PHP قد تُخرِج BOM قبل JSON؛ نزيله قبل التحليل.
        json = JSON.parse(raw.replace(/^\uFEFF/, ''))
      } catch {
        json = null
      }
      if (json && json.success && json.data) {
        const done = json.data.complete === true || json.data.setup_complete === true
        setComplete(done)
        setError(null)
        setLoading(false)
        return done
      }
      setError('invalid_response')
      setLoading(false)
      return false
    } catch {
      setError('network')
      setLoading(false)
      return false
    }
  }, [])

  useEffect(() => {
    let active = true
    let timer: number | undefined

    const poll = async () => {
      const done = await check()
      if (!active) return
      if (!done) {
        // Retry every 3 seconds until setup completes.
        timer = window.setTimeout(poll, 3000)
      }
    }

    poll()

    return () => {
      active = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [check])

  return { complete, loading, error }
}

/**
 * Full-screen "preparing" state shown while the background DB setup runs.
 * Replaces the noisy network/failed errors that would otherwise appear when
 * the plugin's tables do not exist yet.
 */
export function SetupPreparingScreen() {
  const uiDir = getUiDir()
  const [dots, setDots] = useState('')

  useEffect(() => {
    const id = window.setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'))
    }, 500)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div
      className="dd-min-h-screen dd-flex dd-items-center dd-justify-center dd-bg-gradient-to-br dd-from-slate-50 dd-via-indigo-50/40 dd-to-slate-50 dd-font-sans dd-text-gray-900 dd-p-4"
      style={{ direction: uiDir }}
    >
      <div className="dd-max-w-md dd-w-full dd-text-center">
        <div className="dd-relative dd-mx-auto dd-w-20 dd-h-20 dd-mb-6">
          <div className="dd-absolute dd-inset-0 dd-rounded-full dd-bg-gradient-to-br dd-from-indigo-500 dd-to-violet-600 dd-opacity-20 dd-blur-xl"></div>
          <div className="dd-relative dd-w-20 dd-h-20 dd-rounded-full dd-bg-gradient-to-br dd-from-indigo-500 dd-to-violet-600 dd-flex dd-items-center dd-justify-center dd-shadow-lg dd-shadow-indigo-200">
            <svg
              className="dd-w-9 dd-h-9 dd-text-white dd-animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="dd-opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="dd-opacity-90"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          </div>
        </div>

        <h1 className="dd-text-2xl dd-font-black dd-text-slate-800 dd-mb-2 dd-tracking-tight">
          {t('admin.setup.preparing_title', 'جارٍ تجهيز الإضافة')}
          <span className="dd-text-indigo-600">{dots}</span>
        </h1>

        <p className="dd-text-sm dd-text-slate-500 dd-leading-relaxed dd-mb-6">
          {t(
            'admin.setup.preparing_desc',
            'يتم الآن إنشاء جداول قاعدة البيانات في الخلفية. ستظهر اللوحة الكاملة فور اكتمال التجهيز تلقائياً.'
          )}
        </p>

        <div className="dd-inline-flex dd-items-center dd-gap-2 dd-px-4 dd-py-2 dd-rounded-full dd-bg-white/80 dd-backdrop-blur dd-border dd-border-slate-200/80 dd-text-xs dd-font-medium dd-text-slate-600">
          <span className="dd-w-2 dd-h-2 dd-rounded-full dd-bg-amber-400 dd-animate-pulse"></span>
          {t('admin.setup.preparing_status', 'جارٍ التجهيز، يرجى الانتظار')}
        </div>

        <p className="dd-text-[11px] dd-text-slate-400 dd-mt-6">
          {t(
            'admin.setup.preparing_hint',
            'لا حاجة لأي إجراء. سيتم تحديث الصفحة تلقائياً عند الاكتمال.'
          )}
        </p>
      </div>
    </div>
  )
}