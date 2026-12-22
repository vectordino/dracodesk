// Aura Auth template customization system.
// Mirrors the structure saved by includes/templates/customizations.php
// (dracodesk_template_customizations_empty_aura_auth + sanitize_aura_auth).

function sanitizeHex(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (!v) return ''
  if (/^rgba?\([^)]*\)$/i.test(v)) return v
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(v) ? v.toLowerCase() : ''
}

export type AuraAuthCustomization = {
  version: number
  initialized: boolean
  pageBgMode: 'gradient' | 'solid' | 'transparent'
  pageBgColor1: string
  pageBgColor2: string
  buttonColor: string
  buttonTextColor: string
  accentColor: string
}

export function createEmptyAuraAuthCustomization(): AuraAuthCustomization {
  return {
    version: 1,
    initialized: false,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    buttonColor: '',
    buttonTextColor: '',
    accentColor: '',
  }
}

export function getDefaultAuraAuthCustomization(): AuraAuthCustomization {
  return {
    version: 1,
    initialized: true,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    buttonColor: '#0f172a',
    buttonTextColor: '#ffffff',
    accentColor: '#0f172a',
  }
}

export function normalizeAuraAuthCustomization(raw: unknown): AuraAuthCustomization {
  const base = createEmptyAuraAuthCustomization()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: typeof r.initialized === 'boolean' ? r.initialized : false,
    pageBgMode:
      r.pageBgMode === 'solid' || r.pageBgMode === 'transparent' ? r.pageBgMode : 'gradient',
    pageBgColor1: sanitizeHex(r.pageBgColor1),
    pageBgColor2: sanitizeHex(r.pageBgColor2),
    buttonColor: sanitizeHex(r.buttonColor),
    buttonTextColor: sanitizeHex(r.buttonTextColor),
    accentColor: sanitizeHex(r.accentColor),
  }
}

export function mergeAuraAuthCustomization(
  base: AuraAuthCustomization,
  override: AuraAuthCustomization
): AuraAuthCustomization {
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
    buttonColor: override.buttonColor || base.buttonColor,
    buttonTextColor: override.buttonTextColor || base.buttonTextColor,
    accentColor: override.accentColor || base.accentColor,
  }
}
