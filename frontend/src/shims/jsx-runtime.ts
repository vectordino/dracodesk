/**
 * Automatic JSX runtime bridge (P8).
 *
 * `@vitejs/plugin-react` compiles JSX to `react/jsx-runtime` (or
 * `react/jsx-dev-runtime`). Both aliases point here so the bundle delegates to
 * WordPress's React instead of inlining another copy.
 */
import { getWpElement } from './wp-element'

function create(type: any, props: any, key?: any): any {
  const el = getWpElement()
  if (!el || typeof el.createElement !== 'function') {
    throw new Error('[DracoDesk] wp.element is not available for JSX rendering.')
  }
  const next = props && typeof props === 'object' ? { ...props } : {}
  if (key !== undefined) next.key = key
  return el.createElement(type, next)
}

export function jsx(type: any, props: any, key?: any): any {
  return create(type, props, key)
}

export function jsxs(type: any, props: any, key?: any): any {
  return create(type, props, key)
}

// Dev transform signature: (type, props, key, isStaticChildren, source, self).
export function jsxDEV(type: any, props: any, key?: any): any {
  return create(type, props, key)
}

export function Fragment(props: any): any {
  const el = getWpElement()
  if (!el || typeof el.createElement !== 'function') {
    throw new Error('[DracoDesk] wp.element is not available for JSX rendering.')
  }
  return el.createElement(el.Fragment, props)
}
