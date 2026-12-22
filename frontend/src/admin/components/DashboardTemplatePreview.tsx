import React, { useCallback, useEffect, useRef, useState } from 'react'
import { getUiLang, t } from '../../shared/i18n'

// Use Vite's import.meta.glob to load all dashboard preview images
// Priority: WebP > PNG > SVG
const previewModules = import.meta.glob(
  [
    '../../customer/templates/*/preview.webp',
    '../../customer/templates/*/preview.png',
    '../../customer/templates/*/preview.svg',
    '../../customer/templates/*/preview_en.webp',
  ],
  { eager: true, query: '?url', import: 'default' }
)

// Map folder names to template IDs
// Dashboard preview images are mapped from their template folders.
const FOLDER_TO_TEMPLATE_MAP: Record<string, string> = {
  'default': 'default_dashboard',
  'Lumina_Client_Hub': 'lumina_client_hub',
  'Glass_UI': 'glass_ui',
  'Vellum': 'vellum',
  'Porcelain': 'porcelain',
}

// Build reverse mappings: templateId -> image URL (with priority WebP > PNG > SVG)
// TEMPLATE_PREVIEW_MAP: default image (Arabic)
// TEMPLATE_PREVIEW_EN_MAP: English image (used for non-Arabic UI languages)
const TEMPLATE_PREVIEW_MAP: Record<string, string> = {}
const TEMPLATE_PREVIEW_EN_MAP: Record<string, string> = {}

const priorityOrder: Record<string, number> = { 'webp': 3, 'png': 2, 'svg': 1 }

Object.entries(previewModules).forEach(([path, url]) => {
  // Path format: ../../customer/templates/FolderName/preview.webp (Arabic) or preview_en.webp (English)
  const matchAr = path.match(/templates\/([^/]+)\/preview\.(webp|png|svg)$/)
  const matchEn = path.match(/templates\/([^/]+)\/preview_en\.(webp|png|svg)$/)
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
      if (currentPriority > existingPriority) {
        targetMap[templateId] = url as string
      }
    }
  }
})

export function getPreviewImageUrl(templateId: string): string | null {
  const isArabicUi = getUiLang() === 'ar'
  const arUrl = TEMPLATE_PREVIEW_MAP[templateId]
  const enUrl = TEMPLATE_PREVIEW_EN_MAP[templateId]
  return isArabicUi ? (arUrl || enUrl) : (enUrl || arUrl) || null
}

function buildDashboardTemplatePreviewUrl(templateId: string, previewLocale?: string) {
  const cfg = (window as any).DracoDeskPro || {}
  const baseUrl = String(cfg.siteUrl || window.location.origin || '/')
  const previewUrl = new URL(baseUrl, window.location.origin)
  previewUrl.searchParams.set('dracodesk_preview_dashboard', '1')
  previewUrl.searchParams.set('template_id', templateId)
  if (previewLocale) {
    previewUrl.searchParams.set('preview_locale', previewLocale)
  }
  return previewUrl.toString()
}

export function openDashboardTemplatePreviewInNewTab(templateId: string, templateName: string, previewLocale?: string) {
  void templateName
  const previewUrl = buildDashboardTemplatePreviewUrl(templateId, previewLocale)
  window.open(previewUrl.toString(), '_blank', 'noopener')
}

type DashboardStaticPreviewVariant = 'library' | 'thumbnail'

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

// Main static preview component with image-first approach - memoized for performance
export const DashboardTemplateStaticPreview: React.FC<{
  templateId: string
  locale?: string
  variant?: DashboardStaticPreviewVariant
}> = React.memo(({ templateId }) => {
  const { ref, inView } = useInView()
  const [imageFailed, setImageFailed] = useState(false)
  const imageUrl = getPreviewImageUrl(templateId)

  const handleImageError = useCallback(() => {
    setImageFailed(true)
  }, [])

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
  return prevProps.templateId === nextProps.templateId &&
    prevProps.locale === nextProps.locale &&
    prevProps.variant === nextProps.variant
})