export type VitrineSlideCustomization = {
  enabled: boolean
  title: string
  description: string
  titleColor: string
  descriptionColor: string
  icon: string
  promoText: string
  promoColor: string
}

export type VitrineCustomization = {
  version: number
  initialized: boolean
  // Page background (the soft slate page behind the card)
  pageBgMode: 'gradient' | 'solid' | 'transparent'
  pageBgColor1: string
  pageBgColor2: string
  // Showcase (left ad panel) background
  gradientFrom: string
  gradientTo: string
  buttonColor: string
  buttonTextColor: string
  slides: VitrineSlideCustomization[]
}

export type VitrineEditorPreview = {
  forceSlideIndex?: number
  disableAutoRotate?: boolean
}

const emptySlide = (): VitrineSlideCustomization => ({
  enabled: true,
  title: '',
  description: '',
  titleColor: '',
  descriptionColor: '',
  icon: '',
  promoText: '',
  promoColor: '',
})

export const DEFAULT_VITRINE_SLIDE_ICONS: ReadonlyArray<string> = ['BadgePercent', 'Truck', 'RotateCcw']

export function createEmptyVitrineCustomization(): VitrineCustomization {
  return {
    version: 1,
    initialized: false,
    pageBgMode: 'gradient',
    pageBgColor1: '',
    pageBgColor2: '',
    gradientFrom: '',
    gradientTo: '',
    buttonColor: '',
    buttonTextColor: '',
    slides: [
      { ...emptySlide(), icon: 'BadgePercent' },
      { ...emptySlide(), icon: 'Truck' },
      { ...emptySlide(), icon: 'RotateCcw' },
    ],
  }
}

function sanitizeColor(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const normalized = raw.startsWith('#') ? raw : `#${raw}`
  return /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/.test(normalized) ? normalized.toLowerCase() : ''
}

function trimText(value: unknown, maxLength: number) {
  return String(value ?? '').trim().slice(0, maxLength)
}

export function normalizeVitrineCustomization(input: unknown): VitrineCustomization {
  const base = createEmptyVitrineCustomization()
  const source = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const slides = Array.isArray(source.slides) ? source.slides : []

  return {
    version: 1,
    initialized: source.initialized === true,
    pageBgMode:
      source.pageBgMode === 'solid' || source.pageBgMode === 'transparent' ? source.pageBgMode : 'gradient',
    pageBgColor1: sanitizeColor(source.pageBgColor1),
    pageBgColor2: sanitizeColor(source.pageBgColor2),
    gradientFrom: sanitizeColor(source.gradientFrom),
    gradientTo: sanitizeColor(source.gradientTo),
    buttonColor: sanitizeColor(source.buttonColor),
    buttonTextColor: sanitizeColor(source.buttonTextColor),
    slides: base.slides.map((_, index) => {
      const slide = slides[index] && typeof slides[index] === 'object' ? (slides[index] as Record<string, unknown>) : {}
      return {
        enabled: typeof slide.enabled === 'boolean' ? slide.enabled : true,
        title: trimText(slide.title, 120),
        description: trimText(slide.description, 280),
        titleColor: sanitizeColor(slide.titleColor),
        descriptionColor: sanitizeColor(slide.descriptionColor),
        icon: trimText(slide.icon, 40),
        promoText: trimText(slide.promoText, 160),
        promoColor: sanitizeColor(slide.promoColor),
      }
    }),
  }
}

export function mergeVitrineCustomization(base: VitrineCustomization, override: unknown): VitrineCustomization {
  const normalized = normalizeVitrineCustomization(override)
  return {
    version: 1,
    initialized: normalized.initialized === true || base.initialized === true,
    pageBgMode:
      normalized.pageBgMode === 'solid' || normalized.pageBgMode === 'transparent'
        ? normalized.pageBgMode
        : (base.pageBgMode === 'solid' || base.pageBgMode === 'transparent' ? base.pageBgMode : 'gradient'),
    pageBgColor1: normalized.pageBgColor1 || base.pageBgColor1,
    pageBgColor2: normalized.pageBgColor2 || base.pageBgColor2,
    gradientFrom: normalized.gradientFrom || base.gradientFrom,
    gradientTo: normalized.gradientTo || base.gradientTo,
    buttonColor: normalized.buttonColor || base.buttonColor,
    buttonTextColor: normalized.buttonTextColor || base.buttonTextColor,
    slides: base.slides.map((slide, index) => ({
      enabled: normalized.slides[index]?.enabled !== false ? slide.enabled : false,
      title: normalized.slides[index]?.title || slide.title,
      description: normalized.slides[index]?.description || slide.description,
      titleColor: normalized.slides[index]?.titleColor || slide.titleColor,
      descriptionColor: normalized.slides[index]?.descriptionColor || slide.descriptionColor,
      icon: normalized.slides[index]?.icon || slide.icon,
      promoText: normalized.slides[index]?.promoText || slide.promoText,
      promoColor: normalized.slides[index]?.promoColor || slide.promoColor,
    })),
  }
}
