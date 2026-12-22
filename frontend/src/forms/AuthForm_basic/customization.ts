// Basic Glow template customization system.
// Mirrors the structure saved by includes/templates/customizations.php
// (dracodesk_template_customizations_empty_basic + sanitize_basic).
//
// Evolution: this template was previously a "theme-only" template (just a few
// CSS variables injected on the outer <div>). Upgrading it to a full
// customization object gives the editor proper fields for the page background,
// brand text, button/glow colors, and any future options.

function sanitizeHex(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (!v) return ''
  // Accept rgba()/rgb() expressions (used for the glow with transparency)
  if (/^rgba?\([^)]*\)$/i.test(v)) return v
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(v) ? v.toLowerCase() : ''
}

function sanitizeGlowOpacity(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) return undefined
  return Math.max(0, Math.min(100, Math.round(n)))
}

export type BasicCustomization = {
  version: number
  initialized: boolean
  // Page background (the soft indigo page behind the card)
  pageBgMode: 'gradient' | 'solid' | 'transparent'
  pageBgColor1: string
  pageBgColor2: string
  // Brand text shown above the title in the form card
  showBrand: boolean
  brandTitle: string
  brandTitleColor: string
  // Submit button (Create account / Log in)
  buttonColor: string
  buttonTextColor: string
  // Accent color is used for links, checkboxes, focus rings, and the top gradient line
  accentColor: string
  // Glow effect (the decorative blurred circles behind the form)
  glowColor: string
  glowOpacity: number | undefined
}

/**
 * Empty skeleton used as the source of truth on the JS side.
 * Field order is intentionally identical to the PHP empty_basic()
 * skeleton to make cross-checks easier when reviewing both sides.
 */
export function createEmptyBasicCustomization(): BasicCustomization {
  return {
    version: 1,
    initialized: false,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    showBrand: false,
    brandTitle: '',
    brandTitleColor: '',
    buttonColor: '',
    buttonTextColor: '',
    accentColor: '',
    glowColor: '',
    glowOpacity: undefined,
  }
}

/**
 * Hard-coded defaults that match the original visual look shipped with the
 * template. Loaded when no saved customization exists yet so the on-screen
 * preview is identical whether the user customized anything or not.
 */
export function getDefaultBasicCustomization(): BasicCustomization {
  return {
    version: 1,
    initialized: true,
    // الافتراضي: خلفية الكتان الدافئة (تدرج عاجي + نسيج نقطي عبر الـ CSS fallback)
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    // Brand text above the title (off by default — matches the current design)
    showBrand: false,
    brandTitle: '',
    brandTitleColor: '#1c1917',
    // زر التسجيل: حبر داكن دافئ (Stone-900) مع نص كريمي
    buttonColor: '#1c1917',
    buttonTextColor: '#faf7f0',
    // Accent (لمسة Terra-cotta: خط التمييز، حلقات التركيز، الروابط، الصندوق)
    accentColor: '#b5533c',
    // توهج رملي دافئ خلف الكارت
    glowColor: '#dcc39f',
    glowOpacity: 35,
  }
}

export function normalizeBasicCustomization(raw: unknown): BasicCustomization {
  const base = createEmptyBasicCustomization()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>

  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: typeof r.initialized === 'boolean' ? r.initialized : false,
    pageBgMode:
      r.pageBgMode === 'solid' || r.pageBgMode === 'transparent' ? r.pageBgMode : 'gradient',
    pageBgColor1: sanitizeHex(r.pageBgColor1),
    pageBgColor2: sanitizeHex(r.pageBgColor2),
    showBrand: typeof r.showBrand === 'boolean' ? r.showBrand : false,
    brandTitle: typeof r.brandTitle === 'string' ? r.brandTitle : '',
    brandTitleColor: sanitizeHex(r.brandTitleColor),
    buttonColor: sanitizeHex(r.buttonColor),
    buttonTextColor: sanitizeHex(r.buttonTextColor),
    accentColor: sanitizeHex(r.accentColor),
    glowColor: sanitizeHex(r.glowColor),
    glowOpacity: sanitizeGlowOpacity(r.glowOpacity),
  }
}

export function mergeBasicCustomization(
  base: BasicCustomization,
  override: BasicCustomization
): BasicCustomization {
  return {
    version: override.version || base.version,
    initialized: override.initialized !== undefined ? override.initialized : base.initialized,
    pageBgMode:
      override.pageBgMode === 'solid' || override.pageBgMode === 'transparent'
        ? override.pageBgMode
        : base.pageBgMode === 'solid' || base.pageBgMode === 'transparent'
          ? base.pageBgMode
          : 'gradient',
    pageBgColor1: override.pageBgColor1 || base.pageBgColor1,
    pageBgColor2: override.pageBgColor2 || base.pageBgColor2,
    showBrand: override.showBrand !== undefined ? override.showBrand : base.showBrand,
    brandTitle: override.brandTitle || base.brandTitle,
    brandTitleColor: override.brandTitleColor || base.brandTitleColor,
    buttonColor: override.buttonColor || base.buttonColor,
    buttonTextColor: override.buttonTextColor || base.buttonTextColor,
    accentColor: override.accentColor || base.accentColor,
    glowColor: override.glowColor || base.glowColor,
    glowOpacity: override.glowOpacity !== undefined ? override.glowOpacity : base.glowOpacity,
  }
}
