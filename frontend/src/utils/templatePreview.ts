/**
 * Builds the real front-end preview URL for a registration template.
 * The preview page renders the template exactly as it appears on the live page.
 */
export function buildTemplateAuthPreviewUrl(templateId: string, previewLocale?: string): string {
  const cfg = (window as any).DracoDeskPro || {}
  const baseUrl = String(cfg.siteUrl || window.location.origin || '/')
  const previewUrl = new URL(baseUrl, window.location.origin)
  previewUrl.searchParams.set('dracodesk_preview_auth', '1')
  previewUrl.searchParams.set('template_id', templateId)
  if (previewLocale) {
    previewUrl.searchParams.set('preview_locale', previewLocale)
  }
  // Cache-busting so the preview tab always picks up the latest client config
  // instead of a cached HTML/JS bundle from a previous template.
  previewUrl.searchParams.set('_ts', String(Date.now()))
  return previewUrl.toString()
}