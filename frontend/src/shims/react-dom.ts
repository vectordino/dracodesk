/**
 * `react-dom` bridge (P8).
 *
 * Only the APIs actually consumed by the free app and its dependencies are
 * exposed. `createPortal` is essential: a second react-dom would detach
 * portals from the WordPress React tree.
 */
import { getWpElement } from './wp-element'

export function createPortal(children: any, container: Element | DocumentFragment, key?: string): any {
  const el = getWpElement()
  if (el && typeof el.createPortal === 'function') {
    return el.createPortal(children, container, key)
  }
  throw new Error('[DracoDesk] wp.element.createPortal() is unavailable in this WordPress version.')
}

export function flushSync<T>(fn: () => T): T {
  const el = getWpElement()
  if (el && typeof el.flushSync === 'function') return el.flushSync(fn) as T
  return fn()
}

export function unstable_batchedUpdates<T>(fn: (arg?: T) => any, arg?: T): any {
  const el = getWpElement()
  if (el && typeof el.unstable_batchedUpdates === 'function') {
    return el.unstable_batchedUpdates(fn, arg)
  }
  return fn(arg)
}

export function findDOMNode(node: any): any {
  const el = getWpElement()
  return el && typeof el.findDOMNode === 'function' ? el.findDOMNode(node) : null
}

export function render(children: any, container: Element | DocumentFragment, callback?: () => void): any {
  const el = getWpElement()
  if (el && typeof el.render === 'function') return el.render(children, container, callback)
  throw new Error('[DracoDesk] wp.element.render() is unavailable in this WordPress version.')
}

export function hydrate(children: any, container: Element | DocumentFragment, callback?: () => void): any {
  const el = getWpElement()
  if (el && typeof el.hydrate === 'function') return el.hydrate(children, container, callback)
  return render(children, container, callback)
}

export const version: any = (() => {
  const el = getWpElement()
  return el ? el.version : undefined
})()

export default {
  createPortal,
  flushSync,
  unstable_batchedUpdates,
  findDOMNode,
  render,
  hydrate,
  version,
}
