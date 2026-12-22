// Prime Gateway template customization system.
// Mirrors the structure saved by includes/templates/customizations.php
// (dracodesk_template_customizations_empty_prime_gateway + sanitize_prime_gateway).
//
// Evolution: this template was previously a "theme-only" template (just a few
// CSS variables injected on the outer <div>). Upgrading it to a full
// customization object gives the editor proper fields for the page background,
// the submit button colors, and the accent color used by links/checkboxes.

function sanitizeHex(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (!v) return ''
  // Accept rgba()/rgb() expressions (reserved for future use)
  if (/^rgba?\([^)]*\)$/i.test(v)) return v
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(v) ? v.toLowerCase() : ''
}

export type PrimeGatewayCustomization = {
  version: number
  initialized: boolean
  // Page background (the soft slate page behind the card)
  pageBgMode: 'gradient' | 'solid' | 'transparent'
  pageBgColor1: string
  pageBgColor2: string
  // Header text displayed above the form title (optional badge)
  headerText: string
  // Whether to show the header text (when false, the header area is hidden)
  showHeaderText: boolean
  // Header badge colors
  headerBgColor: string
  headerTextColor: string
  // Submit button (Create account / Log in)
  buttonColor: string
  buttonTextColor: string
  // Accent color used for the "Forgot password?" link, country dropdown active
  // state, and focus rings on inputs.
  accentColor: string
}

/**
 * Empty skeleton used as the source of truth on the JS side.
 * Field order is intentionally identical to the PHP empty_prime_gateway()
 * skeleton to make cross-checks easier when reviewing both sides.
 */
export function createEmptyPrimeGatewayCustomization(): PrimeGatewayCustomization {
  return {
    version: 1,
    initialized: false,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    headerText: '',
    showHeaderText: true,
    headerBgColor: '',
    headerTextColor: '',
    buttonColor: '',
    buttonTextColor: '',
    accentColor: '',
  }
}

/**
 * Hard-coded defaults that match the original visual look shipped with the
 * template. Loaded when no saved customization exists yet so the on-screen
 * preview is identical whether the user customized anything or not.
 */
export function getDefaultPrimeGatewayCustomization(): PrimeGatewayCustomization {
  return {
    version: 1,
    initialized: true,
    // Original page background: soft slate-50
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    // Header text (empty = show no badge)
    headerText: '',
    showHeaderText: true,
    headerBgColor: '',
    headerTextColor: '',
    // Submit button (the original dark slate button)
    buttonColor: '#0f172a',
    buttonTextColor: '#ffffff',
    // Accent (links, focus rings, active state in country dropdown)
    accentColor: '#0f172a',
  }
}

export function normalizePrimeGatewayCustomization(raw: unknown): PrimeGatewayCustomization {
  const base = createEmptyPrimeGatewayCustomization()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>

  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: typeof r.initialized === 'boolean' ? r.initialized : false,
    pageBgMode:
      r.pageBgMode === 'solid' || r.pageBgMode === 'transparent' ? r.pageBgMode : 'gradient',
    pageBgColor1: sanitizeHex(r.pageBgColor1),
    pageBgColor2: sanitizeHex(r.pageBgColor2),
    headerText: typeof r.headerText === 'string' ? r.headerText.trim().slice(0, 50) : '',
    showHeaderText: typeof r.showHeaderText === 'boolean' ? r.showHeaderText : true,
    headerBgColor: sanitizeHex(r.headerBgColor),
    headerTextColor: sanitizeHex(r.headerTextColor),
    buttonColor: sanitizeHex(r.buttonColor),
    buttonTextColor: sanitizeHex(r.buttonTextColor),
    accentColor: sanitizeHex(r.accentColor),
  }
}

export function mergePrimeGatewayCustomization(
  base: PrimeGatewayCustomization,
  override: PrimeGatewayCustomization
): PrimeGatewayCustomization {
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
    headerText: override.headerText || base.headerText,
    showHeaderText: override.showHeaderText !== undefined ? override.showHeaderText : base.showHeaderText,
    headerBgColor: override.headerBgColor || base.headerBgColor,
    headerTextColor: override.headerTextColor || base.headerTextColor,
    buttonColor: override.buttonColor || base.buttonColor,
    buttonTextColor: override.buttonTextColor || base.buttonTextColor,
    accentColor: override.accentColor || base.accentColor,
  }
}
