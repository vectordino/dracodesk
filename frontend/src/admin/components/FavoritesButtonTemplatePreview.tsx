import React, { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../../shared/i18n'

const previewModules = import.meta.glob(
  [
    '../../favorites/default/preview.webp',
    '../../favorites/default/preview.png',
    '../../favorites/default/preview.svg',
    '../../favorites/brutalist_check/preview.webp',
    '../../favorites/brutalist_check/preview.png',
    '../../favorites/brutalist_check/preview.svg',
    '../../favorites/floating_label/preview.webp',
    '../../favorites/floating_label/preview.png',
    '../../favorites/floating_label/preview.svg',
    '../../favorites/glowing_gradient/preview.webp',
    '../../favorites/glowing_gradient/preview.png',
    '../../favorites/glowing_gradient/preview.svg',
    '../../favorites/liquid_fill/preview.webp',
    '../../favorites/liquid_fill/preview.png',
    '../../favorites/liquid_fill/preview.svg',
    '../../favorites/particle_pop/preview.webp',
    '../../favorites/particle_pop/preview.png',
    '../../favorites/particle_pop/preview.svg',
    '../../favorites/sky_heart/preview.webp',
    '../../favorites/sky_heart/preview.png',
    '../../favorites/sky_heart/preview.svg',
    '../../favorites/morph_heart/preview.webp',
    '../../favorites/morph_heart/preview.png',
    '../../favorites/morph_heart/preview.svg',
    '../../favorites/flaming_heart/preview.webp',
    '../../favorites/flaming_heart/preview.png',
    '../../favorites/flaming_heart/preview.svg',
    '../../favorites/brutalist_check/preview-anim.gif',
    '../../favorites/brutalist_check/preview_en-anim.gif',
    '../../favorites/floating_label/preview-anim.gif',
    '../../favorites/floating_label/preview_en-anim.gif',
    '../../favorites/glowing_gradient/preview-anim.gif',
    '../../favorites/glowing_gradient/preview_en-anim.gif',
    '../../favorites/liquid_fill/preview-anim.gif',
    '../../favorites/liquid_fill/preview_en-anim.gif',
    '../../favorites/particle_pop/preview-anim.gif',
    '../../favorites/particle_pop/preview_en-anim.gif',
    '../../favorites/sky_heart/preview-anim.gif',
    '../../favorites/sky_heart/preview_en-anim.gif',
    '../../favorites/morph_heart/preview-anim.gif',
    '../../favorites/morph_heart/preview_en-anim.gif',
    '../../favorites/flaming_heart/preview-anim.gif',
    '../../favorites/flaming_heart/preview_en-anim.gif',
    '../../favorites/brutalist_check/preview_en-anim.mp4',
    '../../favorites/floating_label/preview_en-anim.mp4',
    '../../favorites/glowing_gradient/preview_en-anim.mp4',
    '../../favorites/liquid_fill/preview_en-anim.mp4',
    '../../favorites/particle_pop/preview_en-anim.mp4',
    '../../favorites/sky_heart/preview_en-anim.mp4',
    '../../favorites/morph_heart/preview_en-anim.mp4',
    '../../favorites/flaming_heart/preview_en-anim.mp4',
    '../../favorites/default/preview_en-anim.mp4',
  ],
  { eager: true, query: '?url', import: 'default' }
)

const FOLDER_TO_TEMPLATE_MAP: Record<string, string> = {
  'default': 'default',
  'brutalist_check': 'brutalist_check',
  'floating_label': 'floating_label',
  'glowing_gradient': 'glowing_gradient',
  'liquid_fill': 'liquid_fill',
  'particle_pop': 'particle_pop',
  'sky_heart': 'sky_heart',
  'morph_heart': 'morph_heart',
  'flaming_heart': 'flaming_heart',
}

// 11.2-مفضلة: GIF المقفل بجانب القالب (لا مجلد مشترك — توحيداً مع بقية
// المرحلة: كل أصل بجانب قالبه). preview-anim.gif (عربي) وpreview_en-anim.gif.
const TEMPLATE_ANIM_MAP: Record<string, string> = {}
const TEMPLATE_ANIM_EN_MAP: Record<string, string> = {}
// Animated previews are shipped as MP4 (smooth 30fps, small) and played by the
// lightbox; the GIF maps stay as a fallback for anything not converted yet.
const TEMPLATE_VIDEO_EN_MAP: Record<string, string> = {}
const TEMPLATE_PREVIEW_MAP: Record<string, string> = {}

const priorityOrder: Record<string, number> = { 'webp': 3, 'png': 2, 'svg': 1 }

Object.entries(previewModules).forEach(([path, url]) => {
  const videoEn = path.match(/favorites\/([^/]+)\/preview_en-anim\.mp4$/)
  if (videoEn) {
    const templateId = FOLDER_TO_TEMPLATE_MAP[videoEn[1]]
    if (templateId) TEMPLATE_VIDEO_EN_MAP[templateId] = url as string
    return
  }
  const animAr = path.match(/favorites\/([^/]+)\/preview-anim\.gif$/)
  const animEn = path.match(/favorites\/([^/]+)\/preview_en-anim\.gif$/)
  const animMatch = animAr || animEn
  if (animMatch) {
    const templateId = FOLDER_TO_TEMPLATE_MAP[animMatch[1]]
    if (templateId) {
      const targetMap = animEn ? TEMPLATE_ANIM_EN_MAP : TEMPLATE_ANIM_MAP
      targetMap[templateId] = url as string
    }
    return
  }
  const subfolderMatch = path.match(/favorites\/([^/]+)\/preview\.(webp|png|svg)$/)
  const rootMatch = path.match(/\/(default)\/preview\.(webp|png|svg)$/)

  if (rootMatch) {
    const folderName = rootMatch[1]
    const extension = rootMatch[2]
    const templateId = FOLDER_TO_TEMPLATE_MAP[folderName]
    if (templateId) {
      const currentPriority = priorityOrder[extension] || 0
      const existingPriority = TEMPLATE_PREVIEW_MAP[templateId] ?
        priorityOrder[(TEMPLATE_PREVIEW_MAP[templateId].match(/\.(webp|png|svg)$/) || [])[1] || ''] || 0 : 0
      if (currentPriority > existingPriority) {
        TEMPLATE_PREVIEW_MAP[templateId] = url as string
      }
    }
  } else if (subfolderMatch) {
    const folderName = subfolderMatch[1]
    const extension = subfolderMatch[2]
    const templateId = FOLDER_TO_TEMPLATE_MAP[folderName]
    if (templateId) {
      const currentPriority = priorityOrder[extension] || 0
      const existingPriority = TEMPLATE_PREVIEW_MAP[templateId] ?
        priorityOrder[(TEMPLATE_PREVIEW_MAP[templateId].match(/\.(webp|png|svg)$/) || [])[1] || ''] || 0 : 0
      if (currentPriority > existingPriority) {
        TEMPLATE_PREVIEW_MAP[templateId] = url as string
      }
    }
  }
})

function getPreviewImageUrl(templateId: string): string | null {
  const url = TEMPLATE_PREVIEW_MAP[templateId]
  return url || null
}

function getUiLangLocal(): string {
  try {
    const cfg = (window as any).DracoDeskPro || {}
    const raw = String(cfg.lang || cfg.locale || '')
    if (raw) return raw.toLowerCase().startsWith('ar') ? 'ar' : 'en'
  } catch {
    /* ignore */
  }
  return 'en'
}

export function getFavoritesAnimUrl(templateId: string): string | null {
  const isArabic = getUiLangLocal() === 'ar'
  const arUrl = TEMPLATE_ANIM_MAP[templateId]
  const enUrl = TEMPLATE_ANIM_EN_MAP[templateId]
  return (isArabic ? (arUrl || enUrl) : (enUrl || arUrl)) || null
}

export type FavoritesAnimSources = { video: string | null; gif: string | null }

/**
 * Animated preview sources for a template: MP4 first (the lightbox plays it as
 * a muted looping video), GIF as the fallback for templates not converted yet.
 */
export function getFavoritesAnimSources(templateId: string): FavoritesAnimSources {
  return {
    video: TEMPLATE_VIDEO_EN_MAP[templateId] || null,
    gif: getFavoritesAnimUrl(templateId),
  }
}

const SkeletonLoader: React.FC = () => (
  <div className="dd-absolute dd-inset-0 dd-bg-slate-200">
    <div className="dd-absolute dd-inset-0 dd-bg-gradient-to-r dd-from-slate-200 dd-via-slate-300 dd-to-slate-200 dd-animate-pulse dd-will-change-transform" style={{ backgroundSize: '200% 100%' }} />
  </div>
)

const ImageBasedPreview: React.FC<{
  templateId: string
  onLoad?: () => void
  onError?: () => void
}> = ({ templateId, onLoad, onError }) => {
  const [loaded, setLoaded] = useState(false)
  const [hasError, setHasError] = useState(false)
  const imageUrl = getPreviewImageUrl(templateId)

  const onLoadRef = useRef(onLoad)
  const onErrorRef = useRef(onError)
  onLoadRef.current = onLoad
  onErrorRef.current = onError

  useEffect(() => {
    if (!imageUrl) {
      setHasError(true)
      onErrorRef.current?.()
      return
    }
    if (loaded || hasError) return

    const img = new Image()
    img.onload = () => {
      setLoaded(true)
      onLoadRef.current?.()
    }
    img.onerror = () => {
      setHasError(true)
      onErrorRef.current?.()
    }
    img.src = imageUrl
  }, [imageUrl, templateId])

  if (!imageUrl || hasError) {
    return null
  }

  return (
    <div className="dd-relative dd-w-full dd-h-full">
      {!loaded && <SkeletonLoader />}
      {loaded && (
        <img
          src={imageUrl}
          alt={t('admin.template_preview.alt', 'Preview of {name}').replace('{name}', templateId)}
          loading="lazy"
          className="dd-w-full dd-h-full dd-object-contain dd-transition-opacity dd-duration-300 dd-opacity-100"
        />
      )}
    </div>
  )
}

function useInView(options?: IntersectionObserverInit) {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          observer.disconnect()
        }
      },
      { rootMargin: '100px', threshold: 0.1, ...options }
    )

    observer.observe(element)
    return () => observer.disconnect()
  }, [options])

  return { ref, inView }
}

export const FavoritesButtonTemplateStaticPreview: React.FC<{
  templateId: string
  previewLocale?: string
  variant?: 'library' | 'thumbnail'
}> = React.memo(({ templateId, variant = 'library' }) => {
  const { ref, inView } = useInView()
  const [imageFailed, setImageFailed] = useState(false)
  const imageUrl = getPreviewImageUrl(templateId)

  const handleImageError = useCallback(() => {
    setImageFailed(true)
  }, [])

  if (!imageUrl) {
    return (
      <div ref={ref} className="dd-relative dd-w-full dd-h-full dd-overflow-hidden dd-bg-slate-100 dd-flex dd-items-center dd-justify-center">
        <svg className="dd-w-8 dd-h-8 dd-text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
      </div>
    )
  }

  return (
    <div ref={ref} className="dd-relative dd-w-full dd-h-full dd-overflow-hidden dd-bg-white dd-rounded-lg">
      {inView ? (
        imageFailed ? (
          <div className="dd-w-full dd-h-full dd-flex dd-items-center dd-justify-center dd-text-slate-400 dd-text-sm">
            Preview unavailable
          </div>
        ) : (
          <ImageBasedPreview
            templateId={templateId}
            onError={handleImageError}
          />
        )
      ) : (
        <SkeletonLoader />
      )}
    </div>
  )
}, (prevProps, nextProps) => {
  return prevProps.templateId === nextProps.templateId &&
         prevProps.variant === nextProps.variant
})

export { getPreviewImageUrl }