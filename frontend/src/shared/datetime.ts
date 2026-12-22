/**
 * V-13 — site-timezone rendering for API timestamps.
 *
 * The API now emits ISO-8601 instants in UTC (`...Z`). The browser must not
 * fall back to the OS timezone: merchants expect the same clock they configured
 * in WordPress → Settings → General. `wp_timezone_string()` (or the numeric
 * offset) is localized into `window.DracoDeskPro.timezone` by the plugin.
 */

type RuntimeConfig = {
  timezone?: string
  timezoneOffset?: number
}

function getRuntime(): RuntimeConfig {
  if (typeof window === 'undefined') return {}
  const cfg = (window as unknown as { DracoDeskPro?: RuntimeConfig }).DracoDeskPro
  return cfg && typeof cfg === 'object' ? cfg : {}
}

/** IANA zone or numeric offset string accepted by Intl. */
export function getSiteTimezone(): string {
  const cfg = getRuntime()
  const tz = typeof cfg.timezone === 'string' ? cfg.timezone.trim() : ''
  if (tz) return tz
  const offset = Number(cfg.timezoneOffset)
  if (Number.isFinite(offset) && offset !== 0) {
    const sign = offset < 0 ? '-' : '+'
    const abs = Math.abs(offset)
    const hours = Math.floor(abs)
    const minutes = Math.round((abs - hours) * 60)
    return `${sign}${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  }
  return 'UTC'
}

/**
 * Parse an API datetime. Strings without an explicit zone are accepted for
 * backwards compatibility and interpreted as UTC (old rows may still be served
 * by a cached response after an upgrade).
 */
export function parseApiDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number') {
    const d = new Date(value < 1e12 ? value * 1000 : value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const raw = String(value).trim()
  if (!raw) return null
  if (/^\d+$/.test(raw)) {
    const n = Number(raw)
    const d = new Date(n < 1e12 ? n * 1000 : n)
    return Number.isNaN(d.getTime()) ? null : d
  }
  let normalized = raw.replace(' ', 'T')
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(normalized)) normalized += 'Z'
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatDateTime(
  value: unknown,
  locale?: string,
  options: Intl.DateTimeFormatOptions = {},
): string {
  const date = parseApiDate(value)
  if (!date) return ''
  try {
    return new Intl.DateTimeFormat(locale || undefined, {
      timeZone: getSiteTimezone(),
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      ...options,
    }).format(date)
  } catch {
    return date.toLocaleString()
  }
}

export function formatDate(
  value: unknown,
  locale?: string,
  options: Intl.DateTimeFormatOptions = {},
): string {
  return formatDateTime(value, locale, {
    hour: undefined,
    minute: undefined,
    ...options,
  })
}
