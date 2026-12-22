// Per-template design tokens for the Google consent modal.
//
// Mirrors the convention used by the paid complete-profile design registry
// (`dracodesk-pro/frontend/src/complete-profile/designs`): one token set
// per auth template, chosen through getGoogleConsentTheme(active). The page
// itself moved to the add-on (phone_auth + google_auth are paid).
//
// Why tokens and not one component file per template: the modal's behaviour
// (focus trap, Escape, scroll lock, portal) must be identical everywhere. If it
// were copied per template, every behavioural fix would have to be replayed in
// every file. The existing src/forms/deletion-pending/ folder shows what that
// costs in practice: seven near-identical 52-line files that already drifted
// (Mercato is missing and silently falls back to the basic skin). A template
// difference here is colour data, not behaviour.
//
// Every value is a complete Tailwind class literal (prefixed `dd-`) so the
// builder's scanner sees it in this file. Never build these strings by
// concatenation — dynamic names are purged from the stylesheet.

export type GoogleConsentTheme = {
  id: string
  panelBg: string
  panelBorder: string
  titleColor: string
  titleSize: string
  titleWeight: string
  bodyColor: string
  iconBg: string
  iconColor: string
  closeColor: string
  closeHoverBg: string
  closeHoverColor: string
  dividerColor: string
  accentBg: string
  accentBorder: string
  accentHoverBorder: string
  linkColor: string
  linkHoverColor: string
  cancelBg: string
  cancelText: string
  cancelBorder: string
  cancelHoverBg: string
  checkboxIdleBorder: string
  checkboxIdleBg: string
  checkboxIdleHoverBorder: string
  focusRing: string
}

// Structural defaults for the light templates. Each theme below overrides only
// what makes it recognisably its own template.
const lightBase: GoogleConsentTheme = {
  id: '',
  panelBg: 'dd-bg-white',
  panelBorder: 'dd-border-slate-200',
  titleColor: 'dd-text-slate-900',
  titleSize: 'dd-text-lg',
  titleWeight: 'dd-font-bold',
  bodyColor: 'dd-text-slate-600',
  iconBg: 'dd-bg-indigo-50',
  iconColor: 'dd-text-indigo-600',
  closeColor: 'dd-text-slate-400',
  closeHoverBg: 'hover:dd-bg-slate-100',
  closeHoverColor: 'hover:dd-text-slate-700',
  dividerColor: 'dd-border-slate-100',
  accentBg: 'dd-bg-indigo-600',
  accentBorder: 'dd-border-indigo-600',
  accentHoverBorder: 'group-hover:dd-border-indigo-400',
  linkColor: 'dd-text-indigo-600',
  linkHoverColor: 'hover:dd-text-indigo-700',
  cancelBg: 'dd-bg-white',
  cancelText: 'dd-text-slate-700',
  cancelBorder: 'dd-border-slate-300',
  cancelHoverBg: 'hover:dd-bg-slate-50',
// The idle box sat at slate-300 on a white form, so it read as a faint smudge
  // rather than a control. A near-black hairline at full 2px weight gives it the
  // crisp edge of a real checkbox, and slate-50 keeps the interior from reading
  // as already-selected without adding a second border tone.
  checkboxIdleBorder: 'dd-border-slate-900',
  checkboxIdleBg: 'dd-bg-slate-50',
  checkboxIdleHoverBorder: 'group-hover:dd-border-black',
  // The real <input> is sr-only, so it carries no visible focus indicator. The
  // ring is drawn on the wrapping label through :focus-within instead.
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-indigo-500/50',
}

// Midnight renders on a dark surface, so its panel, text and idle checkbox all
// need dark values rather than a recoloured accent.
const darkBase: GoogleConsentTheme = {
  ...lightBase,
  panelBg: 'dd-bg-slate-900',
  panelBorder: 'dd-border-white/10',
  titleColor: 'dd-text-white',
  bodyColor: 'dd-text-slate-300',
  iconBg: 'dd-bg-white/10',
  iconColor: 'dd-text-indigo-300',
  closeColor: 'dd-text-slate-400',
  closeHoverBg: 'hover:dd-bg-white/10',
  closeHoverColor: 'hover:dd-text-white',
  dividerColor: 'dd-border-white/10',
  cancelBg: 'dd-bg-white/5',
  cancelText: 'dd-text-slate-200',
  cancelBorder: 'dd-border-white/20',
  cancelHoverBg: 'hover:dd-bg-white/10',
  // Midnight is the one case that must not take the black edge: a black hairline
  // on slate-900 is invisible, so it gets a brighter white instead. Worth more
  // than the /30 it replaced, which vanished against the dark surface.
  checkboxIdleBorder: 'dd-border-white/50',
  checkboxIdleBg: 'dd-bg-white/5',
  checkboxIdleHoverBorder: 'group-hover:dd-border-indigo-400',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-indigo-400/60',
}

const define = (
  id: string,
  base: GoogleConsentTheme,
  overrides: Partial<GoogleConsentTheme>
): GoogleConsentTheme => ({ ...base, ...overrides, id })

// Accent colours are taken from each template's own customization defaults
// (basic #b5533c, Mercato #c0532b, and the gradient pairs in each template
// component) rather than invented here.
export const themeBasic = define('basic_registration', lightBase, {
  iconBg: 'dd-bg-[#faf1e6]',
  iconColor: 'dd-text-[#b5533c]',
  accentBg: 'dd-bg-[#1c1917]',
  accentBorder: 'dd-border-[#1c1917]',
  accentHoverBorder: 'group-hover:dd-border-[#34302c]',
  linkColor: 'dd-text-[#9c4430]',
  linkHoverColor: 'hover:dd-text-[#b5533c]',
  checkboxIdleHoverBorder: 'group-hover:dd-border-[#34302c]',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-[#b5533c]/50',
})

export const themeVitrine = define('vitrine_registration', lightBase, {
  iconBg: 'dd-bg-blue-50',
  iconColor: 'dd-text-blue-600',
  accentBg: 'dd-bg-blue-600',
  accentBorder: 'dd-border-blue-600',
  accentHoverBorder: 'group-hover:dd-border-blue-400',
  linkColor: 'dd-text-blue-600',
  linkHoverColor: 'hover:dd-text-blue-700',
  checkboxIdleHoverBorder: 'group-hover:dd-border-blue-400',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-blue-500/50',
})

export const themeEcomAds = define('ecom_ads_registration', lightBase, {
  iconBg: 'dd-bg-rose-50',
  iconColor: 'dd-text-rose-600',
  accentBg: 'dd-bg-rose-600',
  accentBorder: 'dd-border-rose-600',
  accentHoverBorder: 'group-hover:dd-border-rose-400',
  linkColor: 'dd-text-rose-600',
  linkHoverColor: 'hover:dd-text-rose-700',
  checkboxIdleHoverBorder: 'group-hover:dd-border-rose-400',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-rose-500/50',
})

export const themeProductFlow = define('productflow_registration', lightBase, {
  iconBg: 'dd-bg-emerald-50',
  iconColor: 'dd-text-emerald-600',
  accentBg: 'dd-bg-emerald-600',
  accentBorder: 'dd-border-emerald-600',
  accentHoverBorder: 'group-hover:dd-border-emerald-400',
  linkColor: 'dd-text-emerald-700',
  linkHoverColor: 'hover:dd-text-emerald-800',
  checkboxIdleHoverBorder: 'group-hover:dd-border-emerald-400',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-emerald-500/50',
})

export const themePrimeGateway = define('prime_gateway_registration', lightBase, {
  iconBg: 'dd-bg-slate-100',
  iconColor: 'dd-text-slate-700',
  accentBg: 'dd-bg-slate-900',
  accentBorder: 'dd-border-slate-900',
  accentHoverBorder: 'group-hover:dd-border-slate-700',
  linkColor: 'dd-text-slate-700',
  linkHoverColor: 'hover:dd-text-slate-900',
checkboxIdleHoverBorder: 'group-hover:dd-border-slate-500',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-slate-500/50',
})

/* 11.2-تسجيل (ق11-6): ثيم midnight_gateway محذوف مع قالبه (كود ميت). */
export const themeAuraAuth = define('aura_auth_registration', lightBase, {
  iconBg: 'dd-bg-blue-50',
  iconColor: 'dd-text-indigo-600',
  accentBg: 'dd-bg-indigo-600',
  accentBorder: 'dd-border-indigo-600',
  accentHoverBorder: 'group-hover:dd-border-blue-500',
  linkColor: 'dd-text-indigo-600',
  linkHoverColor: 'hover:dd-text-blue-700',
checkboxIdleHoverBorder: 'group-hover:dd-border-blue-500',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-blue-500/50',
})

export const themeMercato = define('mercato_registration', lightBase, {
  iconBg: 'dd-bg-orange-50',
  iconColor: 'dd-text-orange-700',
  accentBg: 'dd-bg-orange-700',
  accentBorder: 'dd-border-orange-700',
  accentHoverBorder: 'group-hover:dd-border-orange-500',
  linkColor: 'dd-text-orange-700',
  linkHoverColor: 'hover:dd-text-orange-800',
checkboxIdleHoverBorder: 'group-hover:dd-border-orange-500',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-orange-500/50',
})

export const themePrism = define('prism_registration', lightBase, {
  iconBg: 'dd-bg-blue-50',
  iconColor: 'dd-text-blue-600',
  accentBg: 'dd-bg-blue-600',
  accentBorder: 'dd-border-blue-600',
  accentHoverBorder: 'group-hover:dd-border-blue-400',
  linkColor: 'dd-text-blue-600',
  linkHoverColor: 'hover:dd-text-blue-700',
  checkboxIdleHoverBorder: 'group-hover:dd-border-blue-400',
  focusRing: 'focus-within:dd-ring-2 focus-within:dd-ring-offset-2 focus-within:dd-ring-blue-500/50',
})

export const googleConsentThemeMap: Record<string, GoogleConsentTheme> = {
  basic_registration: themeBasic,
  vitrine_registration: themeVitrine,
  ecom_ads_registration: themeEcomAds,
  productflow_registration: themeProductFlow,
  prime_gateway_registration: themePrimeGateway,
  aura_auth_registration: themeAuraAuth,
  mercato_registration: themeMercato,
  prism_registration: themePrism,
}

export function getGoogleConsentTheme(templateId: string): GoogleConsentTheme {
  return googleConsentThemeMap[templateId] || themeBasic
}