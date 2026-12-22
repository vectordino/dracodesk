import mercatoBag from '../../assets/previews/mercato-bag.webp'
import mercatoSunglasses from '../../assets/previews/mercato-sunglasses.webp'
import mercatoWatch from '../../assets/previews/dashboard-watch.webp'
import mercatoSneakers from '../../assets/previews/dashboard-sneakers.webp'

// Mercato template customization system.
// Mirrors the structure saved by includes/templates/customizations.php
// (dracodesk_template_customizations_empty_mercato + sanitize_mercato).

function sanitizeHex(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (!v) return ''
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(v) ? v.toLowerCase() : ''
}

export type MercatoPerk = {
  show: boolean
  icon: string
  title: string
  text: string
}

export type MercatoSlide = {
  enabled: boolean
  image: string
  name: string
  was: string
  now: string
  showOriginalPrice: boolean
  showPrice: boolean
  showBadge: boolean
  badge: string
  showDiscount: boolean
  discount: string
  showStockLabel: boolean
  stockLabel: string
  showStars: boolean
  starsCount: number
  showRatingValue: boolean
  ratingValue: string
  showRatingCount: boolean
  ratingCount: string
  // Slide-level color customization (all optional, fallback to CSS defaults)
  priceColor: string
  badgeTextColor: string
  badgeBgColor: string
  discountTextColor: string
  discountBgColor: string
  stockLabelTextColor: string
}

export type MercatoCustomization = {
  version: number
  initialized: boolean
  // Brand
  showBrand: boolean
  brandTitle: string
  showBrandIcon: boolean
  brandIcon: string
  brandTitleColor: string
  brandIconColor: string
  brandIconInkColor: string
  // Page background (the cream page behind the card)
  pageBgMode: 'gradient' | 'solid' | 'transparent'
  pageBgColor1: string
  pageBgColor2: string
  // Showcase (left cream panel) background
  panelBgMode: 'gradient' | 'solid'
  panelBgColor1: string
  panelBgColor2: string
  // Submit button (Create account / Log in)
  submitBgColor: string
  submitTextColor: string
  // Perks (shared icon background + icon color for all 3 perks)
  perkIconBgColor: string
  perkIconColor: string
  perkTextColor: string
  // Perks (3 items)
  perks: [MercatoPerk, MercatoPerk, MercatoPerk]
  // Slides (4 items)
  slides: [MercatoSlide, MercatoSlide, MercatoSlide, MercatoSlide]
}

export function createEmptyMercatoPerk(): MercatoPerk {
  return {
    show: true,
    icon: '',
    title: '',
    text: '',
  }
}

export function createEmptyMercatoSlide(): MercatoSlide {
  return {
    enabled: true,
    image: '',
    name: '',
    was: '',
    now: '',
    showOriginalPrice: true,
    showPrice: true,
    showBadge: true,
    badge: '',
    showDiscount: true,
    discount: '',
    showStockLabel: true,
    stockLabel: '',
    showStars: true,
    starsCount: 5,
    showRatingValue: true,
    ratingValue: '',
    showRatingCount: true,
    ratingCount: '',
    priceColor: '',
    badgeTextColor: '',
    badgeBgColor: '',
    discountTextColor: '',
    discountBgColor: '',
    stockLabelTextColor: '',
  }
}

export function createEmptyMercatoCustomization(): MercatoCustomization {
  return {
    version: 1,
    initialized: false,
    showBrand: true,
    brandTitle: '',
    showBrandIcon: true,
    brandIcon: '',
    brandTitleColor: '',
    brandIconColor: '',
    brandIconInkColor: '',
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    panelBgMode: 'gradient',
    panelBgColor1: '',
    panelBgColor2: '',
    submitBgColor: '',
    submitTextColor: '',
    perkIconBgColor: '',
    perkIconColor: '',
    perkTextColor: '',
    perks: [
      createEmptyMercatoPerk(),
      createEmptyMercatoPerk(),
      createEmptyMercatoPerk(),
    ],
    slides: [
      createEmptyMercatoSlide(),
      createEmptyMercatoSlide(),
      createEmptyMercatoSlide(),
      createEmptyMercatoSlide(),
    ],
  }
}

export function normalizeMercatoPerk(raw: unknown): MercatoPerk {
  const base = createEmptyMercatoPerk()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  return {
    show: typeof r.show === 'boolean' ? r.show : base.show,
    icon: typeof r.icon === 'string' ? r.icon : '',
    title: typeof r.title === 'string' ? r.title : '',
    text: typeof r.text === 'string' ? r.text : '',
  }
}

export function normalizeMercatoSlide(raw: unknown): MercatoSlide {
  const base = createEmptyMercatoSlide()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  let stars = base.starsCount
  if (typeof r.starsCount === 'number' && Number.isFinite(r.starsCount)) {
    stars = Math.max(0, Math.min(5, Math.round(r.starsCount)))
  }
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : base.enabled,
    image: typeof r.image === 'string' ? r.image : '',
    name: typeof r.name === 'string' ? r.name : '',
    was: typeof r.was === 'string' ? r.was : '',
    now: typeof r.now === 'string' ? r.now : '',
    showOriginalPrice:
      typeof r.showOriginalPrice === 'boolean' ? r.showOriginalPrice : base.showOriginalPrice,
    showPrice: typeof r.showPrice === 'boolean' ? r.showPrice : base.showPrice,
    showBadge: typeof r.showBadge === 'boolean' ? r.showBadge : base.showBadge,
    badge: typeof r.badge === 'string' ? r.badge : '',
    showDiscount: typeof r.showDiscount === 'boolean' ? r.showDiscount : base.showDiscount,
    discount: typeof r.discount === 'string' ? r.discount : '',
    showStockLabel:
      typeof r.showStockLabel === 'boolean' ? r.showStockLabel : base.showStockLabel,
    stockLabel: typeof r.stockLabel === 'string' ? r.stockLabel : '',
    showStars: typeof r.showStars === 'boolean' ? r.showStars : base.showStars,
    starsCount: stars,
    showRatingValue:
      typeof r.showRatingValue === 'boolean' ? r.showRatingValue : base.showRatingValue,
    ratingValue: typeof r.ratingValue === 'string' ? r.ratingValue : '',
    showRatingCount:
      typeof r.showRatingCount === 'boolean' ? r.showRatingCount : base.showRatingCount,
    ratingCount: typeof r.ratingCount === 'string' ? r.ratingCount : '',
    priceColor: sanitizeHex(r.priceColor),
    badgeTextColor: sanitizeHex(r.badgeTextColor),
    badgeBgColor: sanitizeHex(r.badgeBgColor),
    discountTextColor: sanitizeHex(r.discountTextColor),
    discountBgColor: sanitizeHex(r.discountBgColor),
    stockLabelTextColor: sanitizeHex(r.stockLabelTextColor),
  }
}

export function normalizeMercatoCustomization(raw: unknown): MercatoCustomization {
  const base = createEmptyMercatoCustomization()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, unknown>
  const rawPerks = Array.isArray(r.perks) ? r.perks : []
  const rawSlides = Array.isArray(r.slides) ? r.slides : []
  return {
    version: typeof r.version === 'number' ? r.version : 1,
    initialized: typeof r.initialized === 'boolean' ? r.initialized : false,
    showBrand: typeof r.showBrand === 'boolean' ? r.showBrand : true,
    brandTitle: typeof r.brandTitle === 'string' ? r.brandTitle : '',
    showBrandIcon: typeof r.showBrandIcon === 'boolean' ? r.showBrandIcon : true,
    brandIcon: typeof r.brandIcon === 'string' ? r.brandIcon : '',
    brandTitleColor: sanitizeHex(r.brandTitleColor),
    brandIconColor: sanitizeHex(r.brandIconColor),
    brandIconInkColor: sanitizeHex(r.brandIconInkColor),
    pageBgMode:
      r.pageBgMode === 'solid' || r.pageBgMode === 'transparent' ? r.pageBgMode : 'gradient',
    pageBgColor1: sanitizeHex(r.pageBgColor1),
    pageBgColor2: sanitizeHex(r.pageBgColor2),
    panelBgMode: r.panelBgMode === 'solid' ? 'solid' : 'gradient',
    panelBgColor1: sanitizeHex(r.panelBgColor1),
    panelBgColor2: sanitizeHex(r.panelBgColor2),
    submitBgColor: sanitizeHex(r.submitBgColor),
    submitTextColor: sanitizeHex(r.submitTextColor),
    perkIconBgColor: sanitizeHex(r.perkIconBgColor),
    perkIconColor: sanitizeHex(r.perkIconColor),
    perkTextColor: sanitizeHex(r.perkTextColor),
    perks: [
      normalizeMercatoPerk(rawPerks[0]),
      normalizeMercatoPerk(rawPerks[1]),
      normalizeMercatoPerk(rawPerks[2]),
    ],
    slides: [
      normalizeMercatoSlide(rawSlides[0]),
      normalizeMercatoSlide(rawSlides[1]),
      normalizeMercatoSlide(rawSlides[2]),
      normalizeMercatoSlide(rawSlides[3]),
    ],
  }
}

export function mergeMercatoPerk(base: MercatoPerk, override: MercatoPerk): MercatoPerk {
  return {
    show: override.show !== undefined ? override.show : base.show,
    icon: override.icon || base.icon,
    title: override.title || base.title,
    text: override.text || base.text,
  }
}

export function mergeMercatoSlide(base: MercatoSlide, override: MercatoSlide): MercatoSlide {
  return {
    enabled: override.enabled !== undefined ? override.enabled : base.enabled,
    image: override.image || base.image,
    name: override.name || base.name,
    was: override.was || base.was,
    now: override.now || base.now,
    showOriginalPrice:
      override.showOriginalPrice !== undefined ? override.showOriginalPrice : base.showOriginalPrice,
    showPrice: override.showPrice !== undefined ? override.showPrice : base.showPrice,
    showBadge: override.showBadge !== undefined ? override.showBadge : base.showBadge,
    badge: override.badge || base.badge,
    showDiscount: override.showDiscount !== undefined ? override.showDiscount : base.showDiscount,
    discount: override.discount || base.discount,
    showStockLabel:
      override.showStockLabel !== undefined ? override.showStockLabel : base.showStockLabel,
    stockLabel: override.stockLabel || base.stockLabel,
    showStars: override.showStars !== undefined ? override.showStars : base.showStars,
    starsCount: override.starsCount !== undefined ? override.starsCount : base.starsCount,
    showRatingValue:
      override.showRatingValue !== undefined ? override.showRatingValue : base.showRatingValue,
    ratingValue: override.ratingValue || base.ratingValue,
    showRatingCount:
      override.showRatingCount !== undefined ? override.showRatingCount : base.showRatingCount,
    ratingCount: override.ratingCount || base.ratingCount,
    priceColor: override.priceColor || base.priceColor,
    badgeTextColor: override.badgeTextColor || base.badgeTextColor,
    badgeBgColor: override.badgeBgColor || base.badgeBgColor,
    discountTextColor: override.discountTextColor || base.discountTextColor,
    discountBgColor: override.discountBgColor || base.discountBgColor,
    stockLabelTextColor: override.stockLabelTextColor || base.stockLabelTextColor,
  }
}

export function mergeMercatoCustomization(
  base: MercatoCustomization,
  override: MercatoCustomization
): MercatoCustomization {
  return {
    version: override.version || base.version,
    initialized:
      override.initialized !== undefined ? override.initialized : base.initialized,
    showBrand: override.showBrand !== undefined ? override.showBrand : base.showBrand,
    brandTitle: override.brandTitle || base.brandTitle,
    showBrandIcon: override.showBrandIcon !== undefined ? override.showBrandIcon : base.showBrandIcon,
    brandIcon: override.brandIcon || base.brandIcon,
    brandTitleColor: override.brandTitleColor || base.brandTitleColor,
    brandIconColor: override.brandIconColor || base.brandIconColor,
    brandIconInkColor: override.brandIconInkColor || base.brandIconInkColor,
    pageBgMode:
      override.pageBgMode === 'solid' || override.pageBgMode === 'transparent'
        ? override.pageBgMode
        : (base.pageBgMode === 'solid' || base.pageBgMode === 'transparent' ? base.pageBgMode : 'gradient'),
    pageBgColor1: override.pageBgColor1 || base.pageBgColor1,
    pageBgColor2: override.pageBgColor2 || base.pageBgColor2,
    panelBgMode: override.panelBgMode === 'solid' ? 'solid' : (base.panelBgMode || 'gradient'),
    panelBgColor1: override.panelBgColor1 || base.panelBgColor1,
    panelBgColor2: override.panelBgColor2 || base.panelBgColor2,
    submitBgColor: override.submitBgColor || base.submitBgColor,
    submitTextColor: override.submitTextColor || base.submitTextColor,
    perkIconBgColor: override.perkIconBgColor || base.perkIconBgColor,
    perkIconColor: override.perkIconColor || base.perkIconColor,
    perkTextColor: override.perkTextColor || base.perkTextColor,
    perks: [
      mergeMercatoPerk(base.perks[0], override.perks[0]),
      mergeMercatoPerk(base.perks[1], override.perks[1]),
      mergeMercatoPerk(base.perks[2], override.perks[2]),
    ],
    slides: [
      mergeMercatoSlide(base.slides[0], override.slides[0]),
      mergeMercatoSlide(base.slides[1], override.slides[1]),
      mergeMercatoSlide(base.slides[2], override.slides[2]),
      mergeMercatoSlide(base.slides[3], override.slides[3]),
    ],
  }
}

/**
 * The hard-coded defaults shipped with the template. These match the
 * values that were inside AuthForm_Mercato.tsx before the editor was
 * introduced, so the on-screen preview is identical whether the user
 * customized anything or not.
 */
export function getDefaultMercatoCustomization(): MercatoCustomization {
  return {
    version: 1,
    initialized: true,
    showBrand: true,
    brandTitle: 'Mercato',
    showBrandIcon: true,
    brandIcon: 'shoppingBag',
    brandTitleColor: '#2a1c12',
    brandIconColor: '#2a1c12',
    brandIconInkColor: '#f5d8b3',
    pageBgMode: 'gradient',
    pageBgColor1: '#fbf3e3',
    pageBgColor2: '#f1e4ca',
    panelBgMode: 'gradient',
    panelBgColor1: '#fbf3e3',
    panelBgColor2: '#f1e1c3',
    submitBgColor: '#a8441f',
    submitTextColor: '#ffffff',
    perkIconBgColor: '#ffffff',
    perkIconColor: '#c0532b',
    perkTextColor: '#2a1c12',
    perks: [
      { show: true, icon: 'truck', title: 'Free shipping', text: 'on your first order' },
      { show: true, icon: 'shield', title: '30-day returns', text: ', no questions asked' },
      { show: true, icon: 'shoppingBag', title: 'Members save 10%', text: 'on every order' },
    ],
    slides: [
      {
        enabled: true,
        image: mercatoBag,
        name: 'Riviera Weekend Bag',
        was: '$420',
        now: '$315',
        showOriginalPrice: true,
        showPrice: true,
        showBadge: true,
        badge: 'New',
        showDiscount: true,
        discount: '−25%',
        showStockLabel: true,
        stockLabel: '',
        showStars: true,
        starsCount: 5,
        showRatingValue: true,
        ratingValue: '4.8',
        showRatingCount: true,
        ratingCount: '2,140',
        priceColor: '#c0532b',
        badgeTextColor: '#c0532b',
        badgeBgColor: '#ffffff',
        discountTextColor: '#ffffff',
        discountBgColor: '#c0532b',
        stockLabelTextColor: '#1f7a4a',
      },
      {
        enabled: true,
        image: mercatoSunglasses,
        name: 'Aviator Sunglasses',
        was: '$180',
        now: '$135',
        showOriginalPrice: true,
        showPrice: true,
        showBadge: true,
        badge: '',
        showDiscount: true,
        discount: '−25%',
        showStockLabel: true,
        stockLabel: '',
        showStars: true,
        starsCount: 5,
        showRatingValue: true,
        ratingValue: '4.8',
        showRatingCount: true,
        ratingCount: '2,140',
        priceColor: '#c0532b',
        badgeTextColor: '#c0532b',
        badgeBgColor: '#ffffff',
        discountTextColor: '#ffffff',
        discountBgColor: '#c0532b',
        stockLabelTextColor: '#1f7a4a',
      },
      {
        enabled: true,
        image: mercatoWatch,
        name: 'Marin Watch',
        was: '$240',
        now: '$199',
        showOriginalPrice: true,
        showPrice: true,
        showBadge: true,
        badge: 'Best',
        showDiscount: true,
        discount: '',
        showStockLabel: true,
        stockLabel: '',
        showStars: true,
        starsCount: 5,
        showRatingValue: true,
        ratingValue: '4.8',
        showRatingCount: true,
        ratingCount: '2,140',
        priceColor: '#c0532b',
        badgeTextColor: '#c0532b',
        badgeBgColor: '#ffffff',
        discountTextColor: '#ffffff',
        discountBgColor: '#c0532b',
        stockLabelTextColor: '#1f7a4a',
      },
      {
        enabled: true,
        image: mercatoSneakers,
        name: 'Corsa Sneakers',
        was: '$160',
        now: '$112',
        showOriginalPrice: true,
        showPrice: true,
        showBadge: true,
        badge: '',
        showDiscount: true,
        discount: '−30%',
        showStockLabel: true,
        stockLabel: '',
        showStars: true,
        starsCount: 5,
        showRatingValue: true,
        ratingValue: '4.8',
        showRatingCount: true,
        ratingCount: '2,140',
        priceColor: '#c0532b',
        badgeTextColor: '#c0532b',
        badgeBgColor: '#ffffff',
        discountTextColor: '#ffffff',
        discountBgColor: '#c0532b',
        stockLabelTextColor: '#1f7a4a',
      },
    ],
  }
}