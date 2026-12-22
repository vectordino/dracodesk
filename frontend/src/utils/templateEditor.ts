/**
 * Template Editor Helpers
 * مساعدات محرر القوالب
 *
 * Utilities for opening the in-admin template editor pages.
 * أدوات لفتح صفحات محرر القوالب داخل لوحة الإدارة.
 *
 * @package DracoDesk
 * @since 1.0.0
 */

function getAdminUrl(): string {
  const cfg = (window as any).DracoDeskPro || {}
  return String(cfg.adminUrl || `${window.location.origin}/wp-admin/admin.php`)
}

/**
 * Open the template editor for a given registration template in a new browser tab.
 * يفتح محرر القالب لقالب تسجيل محدد في تبويب متصفح جديد.
 *
 * Each template has its own dedicated editor page.
 * كل قالب له صفحة محرر خاصة به.
 *
 * @param templateId The registration template identifier.
 */
export function openTemplateEditorInNewTab(templateId: string) {
  const url = new URL(getAdminUrl(), window.location.origin)

  // Each template has its own dedicated editor page
  const templatePages: Record<string, string> = {
    'basic_registration': 'dracodesk-basic-editor',
    'prime_gateway_registration': 'dracodesk-prime-gateway-editor',
    'cobalt_registration': 'dracodesk-cobalt-editor',
    'aura_auth_registration': 'dracodesk-aura-auth-editor',
    'vitrine_registration': 'dracodesk-vitrine-editor',
    'ecom_ads_registration': 'dracodesk-ecom-editor',
    'productflow_registration': 'dracodeskductflow-editor',
    'mercato_registration': 'dracodesk-mercato-editor',
    'prism_registration': 'dracodesk-prism-editor',
    'porcelain': 'dracodesk-porcelain-editor',
  }

  const page = templatePages[templateId]
  if (page) {
    url.searchParams.set('page', page)
  } else {
    url.searchParams.set('page', 'dracodesk-basic-editor')
  }

  window.open(url.toString(), '_blank', 'noopener')
}
