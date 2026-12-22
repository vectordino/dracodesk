import prismHero from '../../assets/previews/dashboard-headphones.webp'
import prismWatch from '../../assets/previews/dashboard-watch.webp'
import prismSunglasses from '../../assets/previews/prism-sunglasses.webp'

// Prism template customization system.
// Mirrors the structure saved by
// includes/features/template-customizations.php
// (dracodesk_addon_template_customizations_empty_prism + sanitize_prism).
//
// Keep this file byte-identical with the free-core copy at
// dracodesk/frontend/src/forms/AuthForm_Prism/customization.ts — the free
// `Auth` router and the (locked) editor shell import that copy, the paid
// component imports this one.

function sanitizeHex(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (!v) return ''
  if (/^rgba?\([^)]*\)$/i.test(v)) return v
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(v) ? v.toLowerCase() : ''
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.trunc(n)))
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

const DEFAULT_HERO_IMAGE = prismHero
const DEFAULT_MINI1_IMAGE = prismWatch
const DEFAULT_MINI2_IMAGE = prismSunglasses

export const PRISM_SHIPPING_ICONS = ['truck', 'package', 'zap', 'clock', 'shield'] as const
export type PrismShippingIcon = (typeof PRISM_SHIPPING_ICONS)[number]

export const PRISM_STORE_NAME_STYLES = ['plain', 'badge', 'underline', 'serif'] as const
export type PrismStoreNameStyle = (typeof PRISM_STORE_NAME_STYLES)[number]

export type PrismPageBgMode = 'gradient' | 'solid' | 'transparent'

export type PrismProduct = {
  enabled: boolean
  productId: number
  image: string
  name: string
  price: string
  oldPrice: string
  showOldPrice: boolean
  badgeEnabled: boolean
  badgeText: string
  badgeBgColor: string
  badgeTextColor: string
}

export type PrismHeroProduct = PrismProduct & {
  showPrice: boolean
  discountBadgeEnabled: boolean
  discountBadgeText: string
  discountBadgeBg: string
  discountBadgeTextColor: string
  shippingBadgeEnabled: boolean
  showShippingIcon: boolean
  shippingBadgeText: string
  shippingBadgeBg: string
  shippingBadgeTextColor: string
  shippingIcon: PrismShippingIcon
  ratingEnabled: boolean
  starsCount: number
  showReviewCount: boolean
  reviewCount: string
}

export type PrismCustomization = {
  version: number
  initialized: boolean
  // Form header (the small brand line above the form title)
  showStoreName: boolean
  storeName: string
  storeNameColor: string
  storeNameStyle: PrismStoreNameStyle
  // Global colours (page + submit button + accent)
  pageBgMode: PrismPageBgMode
  pageBgColor1: string
  pageBgColor2: string
  buttonColor: string
  buttonTextColor: string
  accentColor: string
  // Top row of the showcase panel
  showDealsBadge: boolean
  dealsBadgeText: string
  showCountdown: boolean
  countdownEndsAt: number
  countdownHours: number
  countdownMinutes: number
  countdownSeconds: number
  // Welcome coupon pill inside the hero card
  showCoupon: boolean
  couponLabel: string
  couponCode: string
  // Products
  hero: PrismHeroProduct
  mini1: PrismProduct
  mini2: PrismProduct
}

export function createEmptyPrismProduct(): PrismProduct {
  return {
    enabled: true,
    productId: 0,
    image: '',
    name: '',
    price: '',
    oldPrice: '',
    showOldPrice: false,
    badgeEnabled: true,
    badgeText: '',
    badgeBgColor: '',
    badgeTextColor: '',
  }
}

export function createEmptyPrismHeroProduct(): PrismHeroProduct {
  return {
    ...createEmptyPrismProduct(),
    showPrice: true,
    discountBadgeEnabled: true,
    discountBadgeText: '',
    discountBadgeBg: '#e11d48',
    discountBadgeTextColor: '#ffffff',
    shippingBadgeEnabled: true,
    showShippingIcon: true,
    shippingBadgeText: '',
    shippingBadgeBg: '#0f172a',
    shippingBadgeTextColor: '#ffffff',
    shippingIcon: 'truck',
    ratingEnabled: true,
    starsCount: 5,
    showReviewCount: true,
    reviewCount: '',
  }
}

export function createEmptyPrismCustomization(): PrismCustomization {
  return {
    version: 1,
    initialized: false,
    showStoreName: true,
    storeName: '',
    storeNameColor: '',
    storeNameStyle: 'plain',
    pageBgMode: 'solid',
    pageBgColor1: '#f8fafc',
    pageBgColor2: '#f1f5f9',
    buttonColor: '#0f172a',
    buttonTextColor: '#ffffff',
    accentColor: '#2563eb',
    showDealsBadge: true,
    dealsBadgeText: '',
    showCountdown: true,
    countdownEndsAt: 0,
    countdownHours: 5,
    countdownMinutes: 42,
    countdownSeconds: 19,
    showCoupon: true,
    couponLabel: '',
    couponCode: 'WELCOME15',
    hero: createEmptyPrismHeroProduct(),
    mini1: createEmptyPrismProduct(),
    mini2: createEmptyPrismProduct(),
  }
}

/**
 * The values shown the very first time (and the PHP default payload):
 * the editable text fields stay empty on purpose so the component can use the
 * translated fallbacks (Arabic/English) from the locales; the images are the
 * showcase defaults from the approved design.
 */
export function getDefaultPrismCustomization(): PrismCustomization {
  const base = createEmptyPrismCustomization()
  return {
    ...base,
    initialized: true,
    hero: {
      ...base.hero,
      image: DEFAULT_HERO_IMAGE,
      showOldPrice: true,
    },
    mini1: {
      ...base.mini1,
      image: DEFAULT_MINI1_IMAGE,
    },
    mini2: {
      ...base.mini2,
      image: DEFAULT_MINI2_IMAGE,
    },
  }
}

export function normalizePrismProduct(raw: unknown): PrismProduct {
  const base = createEmptyPrismProduct()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  return {
    enabled: boolOr(r.enabled, base.enabled),
    productId: clampInt(r.productId, 0, 999999999, 0),
    image: typeof r.image === 'string' ? r.image.trim() : '',
    name: cleanText(r.name, 120),
    price: cleanText(r.price, 40),
    oldPrice: cleanText(r.oldPrice, 40),
    showOldPrice: boolOr(r.showOldPrice, base.showOldPrice),
    badgeEnabled: boolOr(r.badgeEnabled, base.badgeEnabled),
    badgeText: cleanText(r.badgeText, 40),
    badgeBgColor: sanitizeHex(r.badgeBgColor),
    badgeTextColor: sanitizeHex(r.badgeTextColor),
  }
}

export function normalizePrismHeroProduct(raw: unknown): PrismHeroProduct {
  const base = createEmptyPrismHeroProduct()
  const product = normalizePrismProduct(raw)
  if (!raw || typeof raw !== 'object') return { ...base, ...product }
  const r = raw as Record<string, unknown>
  const icon = typeof r.shippingIcon === 'string' ? r.shippingIcon : ''
  return {
    ...product,
    showPrice: boolOr(r.showPrice, base.showPrice),
    discountBadgeEnabled: boolOr(r.discountBadgeEnabled, base.discountBadgeEnabled),
    discountBadgeText: cleanText(r.discountBadgeText, 40),
    discountBadgeBg: sanitizeHex(r.discountBadgeBg),
    discountBadgeTextColor: sanitizeHex(r.discountBadgeTextColor),
    shippingBadgeEnabled: boolOr(r.shippingBadgeEnabled, base.shippingBadgeEnabled),
    showShippingIcon: boolOr(r.showShippingIcon, base.showShippingIcon),
    shippingBadgeText: cleanText(r.shippingBadgeText, 60),
    shippingBadgeBg: sanitizeHex(r.shippingBadgeBg),
    shippingBadgeTextColor: sanitizeHex(r.shippingBadgeTextColor),
    shippingIcon: (PRISM_SHIPPING_ICONS as readonly string[]).includes(icon)
      ? (icon as PrismShippingIcon)
      : base.shippingIcon,
    ratingEnabled: boolOr(r.ratingEnabled, base.ratingEnabled),
    starsCount: clampInt(r.starsCount, 0, 5, base.starsCount),
    showReviewCount: boolOr(r.showReviewCount, base.showReviewCount),
    reviewCount: cleanText(r.reviewCount, 20),
  }
}

export function normalizePrismCustomization(raw: unknown): PrismCustomization {
  // No saved row, an unreadable one, or the `{version:1}` stub returned when the
  // paid editor provider is absent => the design defaults.
  if (!raw || typeof raw !== 'object') return getDefaultPrismCustomization()
  const r = raw as Record<string, unknown>
  if (!r.hero || !r.mini1 || !r.mini2) return getDefaultPrismCustomization()
  const base = createEmptyPrismCustomization()
  const rawStyle = typeof r.storeNameStyle === 'string' ? r.storeNameStyle : ''
  const rawPageBg = typeof r.pageBgMode === 'string' ? r.pageBgMode : ''
  const hasNewCountdown =
    typeof r.countdownHours === 'number' || typeof r.countdownSeconds === 'number'
  let countdownHours = base.countdownHours
  let countdownMinutes = base.countdownMinutes
  let countdownSeconds = base.countdownSeconds
  if (hasNewCountdown) {
    countdownHours = clampInt(r.countdownHours, 0, 99, base.countdownHours)
    countdownMinutes = clampInt(r.countdownMinutes, 0, 59, base.countdownMinutes)
    countdownSeconds = clampInt(r.countdownSeconds, 0, 59, base.countdownSeconds)
  } else if (typeof r.countdownMinutes === 'number') {
    // Legacy row: `countdownMinutes` used to be the total duration.
    const legacyTotal = clampInt(r.countdownMinutes, 0, 99 * 60 + 59, 0)
    countdownHours = Math.floor(legacyTotal / 60)
    countdownMinutes = legacyTotal % 60
    countdownSeconds = 0
  }
  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: boolOr(r.initialized, true),
    showStoreName: boolOr(r.showStoreName, base.showStoreName),
    storeName: cleanText(r.storeName, 60),
    storeNameColor: sanitizeHex(r.storeNameColor),
    storeNameStyle: (PRISM_STORE_NAME_STYLES as readonly string[]).includes(rawStyle)
      ? (rawStyle as PrismStoreNameStyle)
      : base.storeNameStyle,
    pageBgMode:
      rawPageBg === 'gradient' || rawPageBg === 'solid' || rawPageBg === 'transparent'
        ? (rawPageBg as PrismPageBgMode)
        : base.pageBgMode,
    pageBgColor1: sanitizeHex(r.pageBgColor1),
    pageBgColor2: sanitizeHex(r.pageBgColor2),
    buttonColor: sanitizeHex(r.buttonColor),
    buttonTextColor: sanitizeHex(r.buttonTextColor),
    accentColor: sanitizeHex(r.accentColor),
    showDealsBadge: boolOr(r.showDealsBadge, base.showDealsBadge),
    dealsBadgeText: cleanText(r.dealsBadgeText, 40),
    showCountdown: boolOr(r.showCountdown, base.showCountdown),
    countdownEndsAt: clampInt(r.countdownEndsAt, 0, 9999999999, 0),
    countdownHours,
    countdownMinutes,
    countdownSeconds,
    showCoupon: boolOr(r.showCoupon, base.showCoupon),
    couponLabel: cleanText(r.couponLabel, 60),
    couponCode: cleanText(r.couponCode, 40),
    hero: normalizePrismHeroProduct(r.hero),
    mini1: normalizePrismProduct(r.mini1),
    mini2: normalizePrismProduct(r.mini2),
  }
}
