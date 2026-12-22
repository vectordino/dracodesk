// Cobalt template customization system.
// Mirrors the structure saved by includes/templates/customizations.php
// (dracodesk_template_customizations_empty_cobalt + sanitize_cobalt).

function sanitizeHex(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (!v) return ''
  if (/^rgba?\([^)]*\)$/i.test(v)) return v
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(v) ? v.toLowerCase() : ''
}

export type CobaltBrandMode = 'icon' | 'text' | 'icon_text'
export type CobaltBrandStyle = 'badge' | 'plain' | 'ornament' | 'underline'
export type CobaltPageBgMode = 'gradient' | 'solid' | 'transparent'

export type CobaltCustomization = {
  version: number
  initialized: boolean
  // Page background
  pageBgMode: CobaltPageBgMode
  pageBgColor1: string
  pageBgColor2: string
  // Brand mark above the heading
  brandShow: boolean
  brandMode: CobaltBrandMode
  brandStyle: CobaltBrandStyle
  brandIcon: string
  brandText: string
  brandColor: string
  // Submit button
  buttonColor: string
  buttonTextColor: string
  // Accent (links, focus rings, active states)
  accentColor: string
}

export function createEmptyCobaltCustomization(): CobaltCustomization {
  return {
    version: 1,
    initialized: false,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    brandShow: true,
    brandMode: 'icon',
    brandStyle: 'badge',
    brandIcon: 'package',
    brandText: '',
    brandColor: '',
    buttonColor: '',
    buttonTextColor: '',
    accentColor: '',
  }
}

export function getDefaultCobaltCustomization(): CobaltCustomization {
  return {
    version: 1,
    initialized: true,
    // The original design sits on a soft gray-50 page.
    pageBgMode: 'gradient',
    pageBgColor1: '#f9fafb',
    pageBgColor2: '#f3f4f6',
    brandShow: true,
    brandMode: 'icon',
    brandStyle: 'badge',
    brandIcon: 'package',
    brandText: '',
    brandColor: '#2563eb',
    buttonColor: '#2563eb',
    buttonTextColor: '#ffffff',
    accentColor: '#2563eb',
  }
}

export function normalizeCobaltCustomization(raw: unknown): CobaltCustomization {
  const base = createEmptyCobaltCustomization()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>

  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: typeof r.initialized === 'boolean' ? r.initialized : false,
    pageBgMode:
      r.pageBgMode === 'solid' || r.pageBgMode === 'transparent' ? r.pageBgMode : 'gradient',
    pageBgColor1: sanitizeHex(r.pageBgColor1),
    pageBgColor2: sanitizeHex(r.pageBgColor2),
    brandShow: typeof r.brandShow === 'boolean' ? r.brandShow : true,
    brandMode:
      r.brandMode === 'text' || r.brandMode === 'icon_text' ? r.brandMode : 'icon',
    brandStyle:
      r.brandStyle === 'plain' || r.brandStyle === 'ornament' || r.brandStyle === 'underline'
        ? r.brandStyle
        : 'badge',
    brandIcon: typeof r.brandIcon === 'string' ? r.brandIcon.trim().slice(0, 40) : 'package',
    brandText: typeof r.brandText === 'string' ? r.brandText.trim().slice(0, 60) : '',
    brandColor: sanitizeHex(r.brandColor),
    buttonColor: sanitizeHex(r.buttonColor),
    buttonTextColor: sanitizeHex(r.buttonTextColor),
    accentColor: sanitizeHex(r.accentColor),
  }
}

export function mergeCobaltCustomization(
  base: CobaltCustomization,
  override: CobaltCustomization
): CobaltCustomization {
  return {
    version: override.version || base.version,
    initialized: override.initialized !== undefined ? override.initialized : base.initialized,
    pageBgMode: override.pageBgMode || base.pageBgMode,
    pageBgColor1: override.pageBgColor1 || base.pageBgColor1,
    pageBgColor2: override.pageBgColor2 || base.pageBgColor2,
    brandShow: override.brandShow !== undefined ? override.brandShow : base.brandShow,
    brandMode: override.brandMode || base.brandMode,
    brandStyle: override.brandStyle || base.brandStyle,
    brandIcon: override.brandIcon || base.brandIcon,
    brandText: override.brandText !== undefined ? override.brandText : base.brandText,
    brandColor: override.brandColor || base.brandColor,
    buttonColor: override.buttonColor || base.buttonColor,
    buttonTextColor: override.buttonTextColor || base.buttonTextColor,
    accentColor: override.accentColor || base.accentColor,
  }
}
