import React, { useCallback, useEffect, useRef, useState } from 'react'
import Auth from '../../forms/Auth'
import { getUiLang, t } from '../../shared/i18n'

// Use Vite's import.meta.glob to load all preview images
// Priority: WebP > PNG > SVG
// This ensures proper URL resolution in both dev and production
const previewModules = import.meta.glob(
  [
    '../../forms/**/preview.webp',
    '../../forms/**/preview.png',
    '../../forms/**/preview.svg',
    '../../forms/**/preview_en.webp',
  ],
  { eager: true, query: '?url', import: 'default' }
)

// Map folder names to template IDs
const FOLDER_TO_TEMPLATE_MAP: Record<string, string> = {
  'AuthForm_ProductFlow': 'productflow_registration',
  'AuthForm_Vitrine': 'vitrine_registration',
  'AuthForm_E-com_Ads': 'ecom_ads_registration',
  'AuthForm_basic': 'basic_registration',
  'AuthForm_Prime_Gateway': 'prime_gateway_registration',
  'AuthForm_Cobalt': 'cobalt_registration',
  'AuthForm_Aura_Auth': 'aura_auth_registration',
  'AuthForm_Prism': 'prism_registration',
  'AuthForm_Mercato': 'mercato_registration',
}

// Build reverse mappings: templateId -> image URL (with priority WebP > PNG > SVG)
// TEMPLATE_PREVIEW_MAP: default image (Arabic)
// TEMPLATE_PREVIEW_EN_MAP: English image (used for non-Arabic UI languages)
const TEMPLATE_PREVIEW_MAP: Record<string, string> = {}
const TEMPLATE_PREVIEW_EN_MAP: Record<string, string> = {}

// Process the glob results to build the mapping with priority
const priorityOrder: Record<string, number> = { 'webp': 3, 'png': 2, 'svg': 1 }

Object.entries(previewModules).forEach(([path, url]) => {
  // Path format: ../../forms/FolderName/preview.webp (Arabic) or preview_en.webp (English)
  const matchAr = path.match(/forms\/([^/]+)\/preview\.(webp|png|svg)$/)
  const matchEn = path.match(/forms\/([^/]+)\/preview_en\.(webp|png|svg)$/)
  const match = matchAr || matchEn
  if (match) {
    const folderName = match[1]
    const extension = match[2]
    const templateId = FOLDER_TO_TEMPLATE_MAP[folderName]
    if (templateId) {
      const targetMap = matchEn ? TEMPLATE_PREVIEW_EN_MAP : TEMPLATE_PREVIEW_MAP
      const currentPriority = priorityOrder[extension] || 0
      const existing = targetMap[templateId]
      const existingPriority = existing
        ? priorityOrder[(existing.match(/\.(webp|png|svg)$/) || [])[1] || ''] || 0
        : 0

      // Only update if this format has higher priority
      if (currentPriority > existingPriority) {
        targetMap[templateId] = url as string
      }
    }
  }
})

// Animated preview images are optional; the map stays empty when a template has no GIF.
const animModules = import.meta.glob(
  [
    '../../forms/**/preview-anim.gif',
    '../../forms/**/preview_en-anim.gif',
  ],
  { eager: true, query: '?url', import: 'default' }
)

const TEMPLATE_ANIM_MAP: Record<string, string> = {}
const TEMPLATE_ANIM_EN_MAP: Record<string, string> = {}

Object.entries(animModules).forEach(([path, url]) => {
  const matchAr = path.match(/forms\/([^/]+)\/preview-anim\.gif$/)
  const matchEn = path.match(/forms\/([^/]+)\/preview_en-anim\.gif$/)
  const match = matchAr || matchEn
  if (match) {
    const templateId = FOLDER_TO_TEMPLATE_MAP[match[1]]
    if (templateId) {
      const targetMap = matchEn ? TEMPLATE_ANIM_EN_MAP : TEMPLATE_ANIM_MAP
      targetMap[templateId] = url as string
    }
  }
})

export function getAuthTemplateAnimUrl(templateId: string): string | null {
  const urlsAreArabic = getUiLang() === 'ar'
  const arUrl = TEMPLATE_ANIM_MAP[templateId]
  const enUrl = TEMPLATE_ANIM_EN_MAP[templateId]
  const url = urlsAreArabic ? (arUrl || enUrl) : (enUrl || arUrl)
  return url || null
}

export function getPreviewImageUrl(templateId: string): string | null {
  const urlsAreArabic = getUiLang() === 'ar'
  const arUrl = TEMPLATE_PREVIEW_MAP[templateId]
  const enUrl = TEMPLATE_PREVIEW_EN_MAP[templateId]
  const url = urlsAreArabic ? (arUrl || enUrl) : (enUrl || arUrl)
  if (!url) {
    console.warn(`[AuthTemplatePreview] No preview image for template: ${templateId}`)
  }
  return url || null
}

function buildAuthTemplatePreviewUrl(templateId: string, previewLocale?: string) {
  const cfg = (window as any).DracoDeskPro || {}
  const baseUrl = String(cfg.siteUrl || window.location.origin || '/')
  const previewUrl = new URL(baseUrl, window.location.origin)
  previewUrl.searchParams.set('dracodesk_preview_auth', '1')
  previewUrl.searchParams.set('template_id', templateId)
  if (previewLocale) {
    previewUrl.searchParams.set('preview_locale', previewLocale)
  }
  return previewUrl.toString()
}

export function openAuthTemplatePreviewInNewTab(templateId: string, templateName: string, previewLocale?: string) {
  void templateName
  const previewUrl = buildAuthTemplatePreviewUrl(templateId, previewLocale)
  window.open(previewUrl.toString(), '_blank', 'noopener')
}

type AuthStaticPreviewVariant = 'library' | 'thumbnail'

export const WIDE_TEMPLATES = new Set([
  'vitrine_registration',
  'ecom_ads_registration',
  'productflow_registration',
  'mercato_registration',
  'prism_registration',
])

// Simple skeleton loader component - optimized for CPU
const SkeletonLoader: React.FC = () => (
  <div className="dd-absolute dd-inset-0 dd-bg-slate-200">
    <div className="dd-absolute dd-inset-0 dd-bg-gradient-to-r dd-from-slate-200 dd-via-slate-300 dd-to-slate-200 dd-animate-pulse dd-will-change-transform" style={{ backgroundSize: '200% 100%' }} />
  </div>
)

// Image-based preview component with lazy loading - OPTIMIZED to prevent infinite loops
const ImageBasedPreview: React.FC<{
  templateId: string
  onLoad?: () => void
  onError?: () => void
}> = ({ templateId, onLoad, onError }) => {
  const [loaded, setLoaded] = useState(false)
  const [hasError, setHasError] = useState(false)
  const imageUrl = getPreviewImageUrl(templateId)
  
  // Use refs to store callbacks to avoid dependency issues
  const onLoadRef = useRef(onLoad)
  const onErrorRef = useRef(onError)
  
  // Keep refs updated without triggering re-renders
  onLoadRef.current = onLoad
  onErrorRef.current = onError

  useEffect(() => {
    if (!imageUrl) {
      setHasError(true)
      onErrorRef.current?.()
      return
    }

    // Prevent reloading if already loaded or error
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
  }, [imageUrl, templateId]) // Only reload if imageUrl or templateId changes

  if (!imageUrl || hasError) {
    return null // Will fallback to React render
  }

  return (
    <div className="dd-relative dd-w-full dd-h-full">
      {!loaded && <SkeletonLoader />}
      {loaded && (
        <img
          src={imageUrl}
          alt={t('admin.template_preview.alt', 'Preview of {name}').replace('{name}', templateId)}
          loading="lazy"
          className="dd-w-full dd-h-full dd-object-cover dd-transition-transform dd-duration-500 group-hover:dd-scale-105"
          style={{ objectPosition: 'top center' }}
        />
      )}
    </div>
  )
}

// Intersection Observer hook for lazy loading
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
          observer.disconnect() // Load once
        }
      },
      { rootMargin: '100px', threshold: 0.1, ...options }
    )

    observer.observe(element)
    return () => observer.disconnect()
  }, [options])

  return { ref, inView }
}

// Placeholder shown when a preview image is not available yet
const PreviewPlaceholder: React.FC = () => (
  <div className="dd-absolute dd-inset-0 dd-flex dd-items-center dd-justify-center dd-bg-slate-100">
    <div className="dd-flex dd-flex-col dd-items-center dd-gap-2 dd-text-slate-400">
      <svg className="dd-w-8 dd-h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
      <span className="dd-text-xs dd-font-medium">{t('admin.template_preview.unavailable', 'Preview unavailable')}</span>
    </div>
  </div>
)

// Interactive preview canvas (renders the real React auth form directly)
function AuthPreviewCanvas({
  templateId,
  scale,
  shiftYPercent,
  frameWidth,
  frameHeight,
}: {
  templateId: string
  scale: number
  shiftYPercent: number
  frameWidth: number
  frameHeight: number
}) {
  return (
    <div className="dd-auth-preview-frame dd-relative dd-w-full dd-h-full dd-overflow-hidden dd-bg-slate-100">
      <div className="dd-absolute dd-inset-0 dd-flex dd-items-center dd-justify-center">
        <div
          className="dd-origin-center"
          style={{
            width: frameWidth,
            height: frameHeight,
            transform: `translateY(${shiftYPercent}%) scale(${scale})`,
          }}
        >
          <Auth previewOptions={{ templateOverride: templateId }} />
        </div>
      </div>
    </div>
  )
}

// Main static preview component with image-first approach - memoized for performance
export const AuthTemplateStaticPreview: React.FC<{
  templateId: string
  previewLocale?: string
  variant?: AuthStaticPreviewVariant
}> = React.memo(({ templateId }) => {
  const { ref, inView } = useInView()
  const [imageFailed, setImageFailed] = useState(false)
  const imageUrl = getPreviewImageUrl(templateId)
  
  // Stable callbacks to prevent infinite loops
  const handleImageLoad = useCallback(() => {
    /* preview loaded */
  }, [templateId])

  const handleImageError = useCallback(() => {
    setImageFailed(true)
  }, [templateId])

  // If no image available, show a clean placeholder instead of a live preview
  if (!imageUrl) {
    return (
      <div ref={ref} className="dd-relative dd-w-full dd-h-full dd-overflow-hidden dd-bg-slate-100">
        {inView ? <PreviewPlaceholder /> : <SkeletonLoader />}
      </div>
    )
  }

  return (
    <div ref={ref} className="dd-relative dd-w-full dd-h-full dd-overflow-hidden dd-bg-slate-100">
      {inView ? (
        imageFailed ? (
          <PreviewPlaceholder />
        ) : (
          <div className="dd-relative dd-w-full dd-h-full">
            <ImageBasedPreview
              templateId={templateId}
              onLoad={handleImageLoad}
              onError={handleImageError}
            />
          </div>
        )
      ) : (
        <SkeletonLoader />
      )}
    </div>
  )
}, (prevProps, nextProps) => {
  // Only re-render if templateId changes
  return prevProps.templateId === nextProps.templateId &&
         prevProps.previewLocale === nextProps.previewLocale &&
         prevProps.variant === nextProps.variant
})

// Interactive preview (always uses React render for full interactivity)
export const AuthTemplateInteractivePreview: React.FC<{ templateId: string; previewLocale?: string }> = ({ templateId }) => {
  const isWideAuth = ['vitrine_registration', 'ecom_ads_registration', 'mercato_registration'].includes(templateId)
  return (
    <div className="dd-h-[500px] dd-w-full dd-rounded-xl dd-overflow-hidden dd-bg-slate-100">
      <AuthPreviewCanvas
        templateId={templateId}
        scale={isWideAuth ? 0.4 : 0.34}
        shiftYPercent={0}
        frameWidth={isWideAuth ? 1120 : 760}
        frameHeight={isWideAuth ? 760 : 1040}
      />
    </div>
  )
}
