// Theme-only customization system for simple auth templates
// Used by: basic

export type ThemeOnlyCustomization = {
  version: number
  buttonColor: string
  buttonTextColor: string
  // Accent color is used for links, checkboxes, and secondary elements
  accentColor?: string
  // Glow effect color (decorative blurred circles)
  glowColor?: string
  // Glow effect opacity (0-100, controls the strength of the glow)
  glowOpacity?: number
}

export type ThemeOnlyEditorPreview = {
  // For editor preview mode
  disableAnimations?: boolean
}

export function createEmptyThemeOnlyCustomization(): ThemeOnlyCustomization {
  return {
    version: 1,
    buttonColor: '',
    buttonTextColor: '',
    accentColor: '',
    glowColor: '',
    glowOpacity: undefined,
  }
}

function sanitizeColor(value: unknown): string {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  // Accept rgba()/rgb() expressions (used for card/glow with transparency)
  if (/^rgba?\([^)]*\)$/i.test(raw)) return raw
  const normalized = raw.startsWith('#') ? raw : `#${raw}`
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(normalized) ? normalized.toLowerCase() : ''
}

// Glow opacity is a number 0-100 (percentage). Returns undefined when unset.
function sanitizeGlowOpacity(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) return undefined
  return Math.max(0, Math.min(100, Math.round(n)))
}

export function normalizeThemeOnlyCustomization(input: unknown): ThemeOnlyCustomization {
  const base = createEmptyThemeOnlyCustomization()
  if (!input || typeof input !== 'object') return base
  const source = input as Record<string, unknown>

  return {
    version: 1,
    buttonColor: sanitizeColor(source.buttonColor),
    buttonTextColor: sanitizeColor(source.buttonTextColor),
    accentColor: sanitizeColor(source.accentColor),
    glowColor: sanitizeColor(source.glowColor),
    glowOpacity: sanitizeGlowOpacity(source.glowOpacity),
  }
}

export function mergeThemeOnlyCustomization(
  base: ThemeOnlyCustomization,
  override: unknown
): ThemeOnlyCustomization {
  const normalized = normalizeThemeOnlyCustomization(override)
  return {
    version: 1,
    buttonColor: normalized.buttonColor ?? base.buttonColor,
    buttonTextColor: normalized.buttonTextColor ?? base.buttonTextColor,
    accentColor: normalized.accentColor ?? base.accentColor,
    glowColor: normalized.glowColor ?? base.glowColor,
    glowOpacity: normalized.glowOpacity ?? base.glowOpacity,
  }
}

// Template-specific default colors
export const TEMPLATE_THEME_DEFAULTS: Record<string, { buttonColor: string; buttonTextColor: string; accentColor?: string; glowColor?: string; glowOpacity?: number }> = {
  basic_registration: {
    buttonColor: '#1c1917', // ink (stone-900) — lightweight editorial identity
    buttonTextColor: '#faf7f0', // warm cream
    accentColor: '#b5533c', // warm terracotta accent
    glowColor: '#dcc39f', // warm sand glow (matches the visible default glow)
    glowOpacity: 35, // 35% — matches the default rgba(*, 0.35) look
  },
  prime_gateway_registration: {
    buttonColor: '#0f172a', // slate-900
    buttonTextColor: '#ffffff',
    accentColor: '#0f172a', // slate-900
  },
}

export function getTemplateThemeDefaults(templateId: string) {
  return TEMPLATE_THEME_DEFAULTS[templateId] ?? {
    buttonColor: '#1c1917',
    buttonTextColor: '#faf7f0',
    accentColor: '#1c1917',
    glowColor: '#dcc39f',
    glowOpacity: 35,
  }
}

// CSS Custom Properties (Variables) for theme-only templates
// This provides a type-safe bridge between JS state and CSS styles
export const THEME_CSS_VARS = {
  buttonBg: '--dd-btn-bg',
  buttonText: '--dd-btn-text',
  accent: '--dd-accent',
  glow: '--dd-glow',
} as const

export type ThemeCssVars = {
  [K in typeof THEME_CSS_VARS[keyof typeof THEME_CSS_VARS]]: string | undefined
}

/**
 * Convert ThemeOnlyCustomization to CSS variables for runtime theming
 * This approach combines the best of both worlds:
 * - TypeScript type safety (props)
 * - CSS performance and simplicity (variables)
 */
export function toCssVars(
  customization: ThemeOnlyCustomization | undefined,
  defaults: { buttonColor: string; buttonTextColor: string; accentColor?: string; glowColor?: string; glowOpacity?: number }
): React.CSSProperties {
  if (!customization) return {}

  // Convert a hex glow color + opacity percentage into an rgba() string.
  // When glowColor is unset, fall back to the default hex.
  const glowHex = customization.glowColor || defaults.glowColor || '#dcc39f'
  const glowAlpha = (customization.glowOpacity ?? defaults.glowOpacity ?? 35) / 100
  const glowRgba = hexToRgba(glowHex, glowAlpha)

  return {
    [THEME_CSS_VARS.buttonBg]: customization.buttonColor || defaults.buttonColor,
    [THEME_CSS_VARS.buttonText]: customization.buttonTextColor || defaults.buttonTextColor,
    [THEME_CSS_VARS.accent]: customization.accentColor || defaults.accentColor || defaults.buttonColor,
    [THEME_CSS_VARS.glow]: glowRgba,
  } as React.CSSProperties
}

// Convert a hex color (#rrggbb or #rgb) to an rgba() string with the given alpha.
function hexToRgba(hex: string, alpha: number): string {
  let h = hex.replace('#', '')
  if (h.length === 3) {
    h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
  }
  const r = parseInt(h.substring(0, 2), 16) || 0
  const g = parseInt(h.substring(2, 4), 16) || 0
  const b = parseInt(h.substring(4, 6), 16) || 0
  const a = Math.max(0, Math.min(1, alpha))
  return `rgba(${r}, ${g}, ${b}, ${a})`
}
