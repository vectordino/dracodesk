import sneakerRed from '../../assets/previews/dashboard-sneakers.webp'
import sneakerStreet from '../../assets/previews/productflow-sneaker-1.webp'
import sneakerElite from '../../assets/previews/productflow-sneaker-2.webp'

export type ProductFlowSlide = {
  enabled: boolean
  name: string
  price: string
  priceColor: string
  image: string
  badgeText: string
  badgeColor: string
  badgeBackground: string
  features: string[]
  gradientFrom: string
  gradientTo: string
  glowOpacity: number | undefined
  showRating: boolean
  ratingValue: string
  salesCount: string
}

export type ProductFlowCustomization = {
  version: number
  initialized: boolean
  // Page background (the soft stone page behind the card)
  pageBgMode: 'gradient' | 'solid' | 'transparent'
  pageBgColor1: string
  pageBgColor2: string
  brandTitle: string
  brandSubtitle: string
  brandTitleColor: string
  brandSubtitleColor: string
  brandIcon: string
  badgeNewText: string
  badgeNewColor: string
  freeShippingText: string
  warrantyText: string
  returnsText: string
  buttonColor: string
  buttonTextColor: string
  slides: [ProductFlowSlide, ProductFlowSlide, ProductFlowSlide]
}

const DEFAULT_GRADIENTS = [
  { from: 'orange-500', to: 'red-600', accent: 'text-orange-500' },
  { from: 'blue-500', to: 'cyan-600', accent: 'text-blue-500' },
  { from: 'purple-500', to: 'pink-600', accent: 'text-purple-500' },
] as const

export function createEmptyProductFlowSlide(index: number): ProductFlowSlide {
  return {
    enabled: true,
    name: '',
    price: '',
    priceColor: '',
    image: '',
    badgeText: '',
    badgeColor: '',
    badgeBackground: '',
    features: ['', '', ''],
    gradientFrom: '',
    gradientTo: '',
    glowOpacity: undefined,
    showRating: false,
    ratingValue: '',
    salesCount: '',
  }
}

export function createEmptyProductFlowCustomization(): ProductFlowCustomization {
  return {
    version: 1,
    initialized: false,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    brandTitle: '',
    brandSubtitle: '',
    brandTitleColor: '',
    brandSubtitleColor: '',
    brandIcon: '',
    badgeNewText: '',
    badgeNewColor: '',
    freeShippingText: '',
    warrantyText: '',
    returnsText: '',
    buttonColor: '',
    buttonTextColor: '',
    slides: [
      createEmptyProductFlowSlide(0),
      createEmptyProductFlowSlide(1),
      createEmptyProductFlowSlide(2),
    ],
  }
}

export function normalizeProductFlowSlide(raw: unknown, index: number): ProductFlowSlide {
  if (!raw || typeof raw !== 'object') return createEmptyProductFlowSlide(index)
  const r = raw as Record<string, unknown>
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
    name: typeof r.name === 'string' ? r.name : '',
    price: typeof r.price === 'string' ? r.price : '',
    priceColor: typeof r.priceColor === 'string' ? r.priceColor : '',
    image: typeof r.image === 'string' ? r.image : '',
    badgeText: typeof r.badgeText === 'string' ? r.badgeText : '',
    badgeColor: typeof r.badgeColor === 'string' ? r.badgeColor : '',
    badgeBackground: typeof r.badgeBackground === 'string' ? r.badgeBackground : '',
    features: Array.isArray(r.features)
      ? r.features.map((f) => (typeof f === 'string' ? f : '')).slice(0, 3)
      : ['', '', ''],
    gradientFrom: typeof r.gradientFrom === 'string' ? r.gradientFrom : '',
    gradientTo: typeof r.gradientTo === 'string' ? r.gradientTo : '',
    glowOpacity: typeof r.glowOpacity === 'number' && Number.isFinite(r.glowOpacity) ? Math.max(0, Math.min(100, Math.round(r.glowOpacity))) : undefined,
    showRating: typeof r.showRating === 'boolean' ? r.showRating : false,
    ratingValue: typeof r.ratingValue === 'string' ? r.ratingValue : '',
    salesCount: typeof r.salesCount === 'string' ? r.salesCount : '',
  }
}

export function normalizeProductFlowCustomization(raw: unknown): ProductFlowCustomization {
  if (!raw || typeof raw !== 'object') return createEmptyProductFlowCustomization()
  const r = raw as Record<string, unknown>
  const rawSlides = Array.isArray(r.slides) ? r.slides : []
  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: typeof r.initialized === 'boolean' ? r.initialized : false,
    pageBgMode:
      r.pageBgMode === 'solid' || r.pageBgMode === 'transparent' ? r.pageBgMode : 'gradient',
    pageBgColor1: typeof r.pageBgColor1 === 'string' ? r.pageBgColor1 : '',
    pageBgColor2: typeof r.pageBgColor2 === 'string' ? r.pageBgColor2 : '',
    brandTitle: typeof r.brandTitle === 'string' ? r.brandTitle : '',
    brandSubtitle: typeof r.brandSubtitle === 'string' ? r.brandSubtitle : '',
    brandTitleColor: typeof r.brandTitleColor === 'string' ? r.brandTitleColor : '',
    brandSubtitleColor: typeof r.brandSubtitleColor === 'string' ? r.brandSubtitleColor : '',
    brandIcon: typeof r.brandIcon === 'string' ? r.brandIcon : '',
    badgeNewText: typeof r.badgeNewText === 'string' ? r.badgeNewText : '',
    badgeNewColor: typeof r.badgeNewColor === 'string' ? r.badgeNewColor : '',
    freeShippingText: typeof r.freeShippingText === 'string' ? r.freeShippingText : '',
    warrantyText: typeof r.warrantyText === 'string' ? r.warrantyText : '',
    returnsText: typeof r.returnsText === 'string' ? r.returnsText : '',
    buttonColor: typeof r.buttonColor === 'string' ? r.buttonColor : '',
    buttonTextColor: typeof r.buttonTextColor === 'string' ? r.buttonTextColor : '',
    slides: [
      normalizeProductFlowSlide(rawSlides[0], 0),
      normalizeProductFlowSlide(rawSlides[1], 1),
      normalizeProductFlowSlide(rawSlides[2], 2),
    ],
  }
}

export function mergeProductFlowSlide(base: ProductFlowSlide, override: ProductFlowSlide): ProductFlowSlide {
  return {
    enabled: override.enabled !== undefined ? override.enabled : base.enabled,
    name: override.name || base.name,
    price: override.price || base.price,
    priceColor: override.priceColor || base.priceColor,
    image: override.image || base.image,
    badgeText: override.badgeText || base.badgeText,
    badgeColor: override.badgeColor || base.badgeColor,
    badgeBackground: override.badgeBackground || base.badgeBackground,
    features: override.features.map((f, i) => f || base.features[i] || ''),
    gradientFrom: override.gradientFrom || base.gradientFrom,
    gradientTo: override.gradientTo || base.gradientTo,
    glowOpacity: override.glowOpacity !== undefined ? override.glowOpacity : base.glowOpacity,
    showRating: override.showRating !== undefined ? override.showRating : base.showRating,
    ratingValue: override.ratingValue || base.ratingValue,
    salesCount: override.salesCount || base.salesCount,
  }
}

export function mergeProductFlowCustomization(
  base: ProductFlowCustomization,
  override: ProductFlowCustomization
): ProductFlowCustomization {
  return {
    version: override.version || base.version,
    initialized: override.initialized !== undefined ? override.initialized : base.initialized,
    pageBgMode:
      override.pageBgMode === 'solid' || override.pageBgMode === 'transparent'
        ? override.pageBgMode
        : (base.pageBgMode === 'solid' || base.pageBgMode === 'transparent' ? base.pageBgMode : 'gradient'),
    pageBgColor1: override.pageBgColor1 || base.pageBgColor1,
    pageBgColor2: override.pageBgColor2 || base.pageBgColor2,
    brandTitle: override.brandTitle || base.brandTitle,
    brandSubtitle: override.brandSubtitle || base.brandSubtitle,
    brandTitleColor: override.brandTitleColor || base.brandTitleColor,
    brandSubtitleColor: override.brandSubtitleColor || base.brandSubtitleColor,
    brandIcon: override.brandIcon || base.brandIcon,
    badgeNewText: override.badgeNewText || base.badgeNewText,
    badgeNewColor: override.badgeNewColor || base.badgeNewColor,
    freeShippingText: override.freeShippingText || base.freeShippingText,
    warrantyText: override.warrantyText || base.warrantyText,
    returnsText: override.returnsText || base.returnsText,
    buttonColor: override.buttonColor || base.buttonColor,
    buttonTextColor: override.buttonTextColor || base.buttonTextColor,
    slides: [
      mergeProductFlowSlide(base.slides[0], override.slides[0]),
      mergeProductFlowSlide(base.slides[1], override.slides[1]),
      mergeProductFlowSlide(base.slides[2], override.slides[2]),
    ],
  }
}

export function getDefaultProductFlowCustomization(): ProductFlowCustomization {
  return {
    version: 1,
    initialized: true,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    brandTitle: 'KICKS',
    brandSubtitle: 'Premium Footwear',
    brandTitleColor: '',
    brandSubtitleColor: '',
    brandIcon: 'shoppingBag',
    badgeNewText: '',
    badgeNewColor: '',
    freeShippingText: 'Free Shipping',
    warrantyText: '1 Year Warranty',
    returnsText: '30 Days Returns',
    buttonColor: '',
    buttonTextColor: '',
    slides: [
      {
        enabled: true,
        name: 'Air Velocity',
        price: '$189',
        priceColor: '#f97316',
        image: sneakerRed,
        badgeText: 'NEW',
        badgeColor: '',
        badgeBackground: '',
        features: ['Air Technology', 'Lightweight', 'Shock Resistant'],
        gradientFrom: '#f97316',
        gradientTo: '#dc2626',
        glowOpacity: 30,
        showRating: false,
        ratingValue: '4.9',
        salesCount: '2.4k',
      },
      {
        enabled: true,
        name: 'Street Runner',
        price: '$159',
        priceColor: '#3b82f6',
        image: sneakerStreet,
        badgeText: 'NEW',
        badgeColor: '',
        badgeBackground: '',
        features: ['Urban Design', 'All Day Comfort', 'Breathable'],
        gradientFrom: '#3b82f6',
        gradientTo: '#06b6d4',
        glowOpacity: 30,
        showRating: false,
        ratingValue: '4.9',
        salesCount: '2.4k',
      },
      {
        enabled: true,
        name: 'Elite Pro',
        price: '$249',
        priceColor: '#a855f7',
        image: sneakerElite,
        badgeText: 'NEW',
        badgeColor: '',
        badgeBackground: '',
        features: ['Pro Performance', 'Advanced Tech', 'Super Durable'],
        gradientFrom: '#a855f7',
        gradientTo: '#ec4899',
        glowOpacity: 30,
        showRating: false,
        ratingValue: '4.9',
        salesCount: '2.4k',
      },
    ],
  }
}
