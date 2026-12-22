/**
 * getPortalTarget — يحصل على عنصر حاوية Portals داخل الـ Shadow Root
 *
 * كل المكونات التي تستخدم createPortal (مثل Modal) يجب أن توجّه Portal
 * إلى هذا العنصر بدلاً من document.body، لكي تبقى داخل الـ Shadow Root
 * وتحافظ على تصميم Tailwind المعزول.
 *
 * @returns HTMLElement — عنصر #portal-host داخل الـ Shadow Root
 * @throws Error إذا لم يُعثر على الحاوية
 */
export function getPortalTarget(): HTMLElement {
  const host = document.getElementById('dracodesk-customer-app')
  if (!host) {
    throw new Error('Shadow host #dracodesk-customer-app not found')
  }
  const shadowRoot = host.shadowRoot
  if (shadowRoot) {
    const portalHost = shadowRoot.getElementById('portal-host')
    if (portalHost) return portalHost
  }
  return host
}