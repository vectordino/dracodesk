/**
 * `react-dom/client` bridge (P8).
 *
 * WordPress 6.2+ (the plugin's minimum) ships React 18, so the real
 * `createRoot`/`hydrateRoot` APIs are always present through `wp.element`.
 * The previous legacy adapter called ReactDOM APIs that were removed in React
 * 19 (including the unmount-at-node helper); it is intentionally gone so the
 * bundle contains no removed ReactDOM surface.
 */
import { getWpElement } from './wp-element'

export function createRoot(container: Element | DocumentFragment, options?: any): any {
  const el = getWpElement()
  if (!el) {
    throw new Error('[DracoDesk] wp.element is not available. Enqueue the wp-element dependency before the app bundle.')
  }
  if (typeof el.createRoot !== 'function') {
    throw new Error('[DracoDesk] wp.element.createRoot() is unavailable. DracoDesk requires WordPress 6.2+.')
  }
  return el.createRoot(container, options)
}

export function hydrateRoot(container: Element | DocumentFragment, initialChildren: any, options?: any): any {
  const el = getWpElement()
  if (!el) {
    throw new Error('[DracoDesk] wp.element is not available. Enqueue the wp-element dependency before the app bundle.')
  }
  if (typeof el.hydrateRoot === 'function') {
    return el.hydrateRoot(container, initialChildren, options)
  }
  if (typeof el.createRoot === 'function') {
    return el.createRoot(container, options).render(initialChildren)
  }
  throw new Error('[DracoDesk] wp.element.hydrateRoot() is unavailable. DracoDesk requires WordPress 6.2+.')
}

export default { createRoot, hydrateRoot }
