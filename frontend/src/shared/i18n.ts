import enTranslations from './locales/en.json'

export type LangCode = 'ar' | 'de' | 'en' | 'es' | 'fr' | 'hi' | 'pt' | 'ru'

type Dictionary = Record<string, string>

const enDictionary: Dictionary = enTranslations as Dictionary

/**
 * Only the current language ships with the page.
 *
 * The build emits `assets/dist/locales/<lang>.js` (`window.DracoDeskProDict`),
 * and PHP enqueues the file for the language this page renders in — including
 * template previews that force another locale. English stays inside the bundle
 * because it is the source index (EN_TEXT_INDEX) and the fallback dictionary.
 */
const DICTIONARY: Record<string, Dictionary> = { en: enDictionary }

function readInjectedDictionary(): Dictionary | null {
  if (typeof window === 'undefined') {
    return null
  }
  const dict = (window as unknown as { DracoDeskProDict?: unknown }).DracoDeskProDict
  if (!dict || typeof dict !== 'object') {
    return null
  }
  return dict as Dictionary
}

const injectedDictionary = readInjectedDictionary()
const injectedLang: LangCode = getUiLang()
if (injectedDictionary && injectedLang !== 'en') {
  DICTIONARY[injectedLang] = injectedDictionary
}

function getConfig(): any {
  if (typeof window === 'undefined') {
    return {}
  }
  return (window as any).DracoDeskPro || {}
}

function getPreviewLocaleOverride(): string {
  if (typeof window === 'undefined') {
    return ''
  }
  try {
    const params = new URLSearchParams(window.location.search)
    return String(params.get('preview_locale') || '').trim()
  } catch {
    return ''
  }
}

type WpI18nApi = {
  __?: (text: string, domain?: string) => string
}

function wpTranslate(text: string): string {
  if (!text) return ''
  const wpI18n = (typeof window !== 'undefined' ? (window as any).wp?.i18n : null) as WpI18nApi | null
  if (wpI18n && typeof wpI18n.__ === 'function') {
    try {
      return wpI18n.__(text, 'dracodesk')
    } catch {
      return text
    }
  }
  return text
}

function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text)
}

export function normalizeLang(input: string): LangCode {
  const x = String(input || '').toLowerCase()
  if (x === 'ar' || x.startsWith('ar_') || x.startsWith('ar-')) {
    return 'ar'
  }
  if (x === 'de' || x.startsWith('de_') || x.startsWith('de-')) {
    return 'de'
  }
  if (x === 'es' || x.startsWith('es_') || x.startsWith('es-')) {
    return 'es'
  }
  if (x === 'fr' || x.startsWith('fr_') || x.startsWith('fr-')) {
    return 'fr'
  }
  if (x === 'hi' || x.startsWith('hi_') || x.startsWith('hi-')) {
    return 'hi'
  }
  if (x === 'pt' || x.startsWith('pt_') || x.startsWith('pt-')) {
    return 'pt'
  }
  if (x === 'ru' || x.startsWith('ru_') || x.startsWith('ru-')) {
    return 'ru'
  }
  return 'en'
}

export function getDirForLang(input: string): 'rtl' | 'ltr' {
  return normalizeLang(input) === 'ar' ? 'rtl' : 'ltr'
}

export function getUiLang(): LangCode {
  const previewLocale = getPreviewLocaleOverride()
  if (previewLocale) {
    return normalizeLang(previewLocale)
  }
  const cfg = getConfig()
  const rawLang = String(cfg.lang || '').trim()
  if (rawLang) {
    return normalizeLang(rawLang)
  }
  return normalizeLang(String(cfg.locale || ''))
}

export function getUiDir(): 'rtl' | 'ltr' {
  const previewLocale = getPreviewLocaleOverride()
  if (previewLocale) {
    return getDirForLang(previewLocale)
  }
  const cfg = getConfig()
  const dir = String(cfg.dir || '').toLowerCase()
  if (dir === 'rtl' || dir === 'ltr') {
    return dir
  }
  return getDirForLang(getUiLang())
}

function translateWithLang(langInput: string, key: string, fallback?: string): string {
  const safeKey = String(key || '')
  const normalizedKey = safeKey.trim()
  const fallbackText = typeof fallback === 'string' ? fallback : ''

  // Guard against malformed/empty keys (e.g. accidental T('')) to avoid exposing internal keys in UI.
  if (!normalizedKey || /^admin\.runtime\.\s*$/.test(normalizedKey)) {
    return fallbackText || ''
  }

  const enSource = Object.prototype.hasOwnProperty.call(DICTIONARY.en, normalizedKey) ? DICTIONARY.en[normalizedKey] : ''
  const lang = normalizeLang(langInput)
  const dict: Dictionary = DICTIONARY[lang] || DICTIONARY.en

  let source = enSource
  if (!source) {
    if (fallbackText && !containsArabic(fallbackText)) {
      source = fallbackText
    } else {
      source = safeKey
    }
  }

  if (Object.prototype.hasOwnProperty.call(dict, normalizedKey)) {
    return dict[normalizedKey]
  }

  const translated = wpTranslate(source)
  if (translated && translated !== source) {
    return translated
  }

  if (fallbackText) {
    return fallbackText
  }
  return source
}

export function translateForLang(langInput: string, key: string, fallback?: string): string {
  return translateWithLang(langInput, key, fallback)
}

export function t(key: string, fallback?: string): string {
  return translateWithLang(getUiLang(), key, fallback)
}

/**
 * Look a translation up by its English source text.
 *
 * A legacy bridge (Orders.tsx and the notes panels) used to ask for
 * `admin.runtime.<text>`. Once that family was removed, this keeps those
 * callers working against the semantic dictionary: EN_TEXT_INDEX maps an
 * English text to the semantic key that now holds it.
 */
const EN_TEXT_INDEX: Record<string, string> = (() => {
  const index: Record<string, string> = {}
  const keys = Object.keys(enDictionary).sort((a, b) => {
    const ca = a.startsWith('common.') ? 0 : 1
    const cb = b.startsWith('common.') ? 0 : 1
    if (ca !== cb) return ca - cb
    return a.length - b.length
  })
  for (const key of keys) {
    const text = enDictionary[key]
    if (text && !(text in index)) index[text] = key
  }
  return index
})()

export function tBySource(sourceText: string, fallback?: string): string {
  const text = String(sourceText ?? '')
  const key = EN_TEXT_INDEX[text]
  if (key) return translateWithLang(getUiLang(), key, fallback ?? text)
  return fallback ?? text
}

export function tr(sourceText: string): string {
  return wpTranslate(sourceText)
}

/**
 * Expose the translator to the paid bundles.
 *
 * The add-on evaluates before the free app, so it cannot import this module:
 * its `shared/i18n.ts` is a shim that reads `window.DracoDeskPro.i18n.t`.
 * Publishing the bridge here keeps the paid templates, the chat panel and the
 * staff screens on exactly the same dictionary as the free plugin.
 */
if (typeof window !== 'undefined') {
  const w = window as unknown as { DracoDeskPro?: Record<string, unknown> }
  const bus = (w.DracoDeskPro = w.DracoDeskPro || {})
  bus.i18n = { t, tBySource, tr, getUiLang, getUiDir, translateForLang }
}
