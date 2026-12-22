/**
 * React bridge for the free core (P8).
 *
 * Every `react` import in the free bundle resolves here through the Vite alias,
 * so the free app never ships a second React runtime. The real instance is
 * WordPress's `window.wp.element` (enqueued as the `wp-element` dependency).
 *
 * Hooks/APIs are read lazily at call time: bundle evaluation order can never
 * freeze an uninitialised value, and the paid add-on can keep consuming the
 * same instance through `window.DracoDeskPro.react`.
 */

type WpElementApi = any

export function getWpElement(): WpElementApi | undefined {
  if (typeof window === 'undefined') return undefined
  const w = window as any
  const fromWp = w.wp && w.wp.element
  if (fromWp && typeof fromWp === 'object') return fromWp
  const fromBridge = w.DracoDeskPro && w.DracoDeskPro.react
  return fromBridge && typeof fromBridge === 'object' ? fromBridge : undefined
}

function need(): WpElementApi {
  const el = getWpElement()
  if (!el) {
    throw new Error('[DracoDesk] wp.element is not available. Enqueue the wp-element dependency before the app bundle.')
  }
  return el
}

function api(name: string): (...args: any[]) => any {
  return (...args: any[]) => {
    const el = need()
    const fn = el[name]
    if (typeof fn !== 'function') {
      throw new Error(`[DracoDesk] wp.element.${name}() is unavailable in this WordPress version.`)
    }
    return fn(...args)
  }
}

// Core element APIs
export const createElement = api('createElement')
export const cloneElement = api('cloneElement')
export const isValidElement = api('isValidElement')
export const createContext = api('createContext')
export const createRef = api('createRef')
export const forwardRef = api('forwardRef')
export const memo = api('memo')
export const lazy = api('lazy')
export const startTransition = api('startTransition')

// Hooks (React 18 surface used by the app + third-party libraries)
export const useState = api('useState')
export const useEffect = api('useEffect')
export const useLayoutEffect = api('useLayoutEffect')
export const useCallback = api('useCallback')
export const useMemo = api('useMemo')
export const useRef = api('useRef')
export const useContext = api('useContext')
export const useReducer = api('useReducer')
export const useImperativeHandle = api('useImperativeHandle')
export const useDebugValue = api('useDebugValue')
export const useId = api('useId')
export const useDeferredValue = api('useDeferredValue')
export const useTransition = api('useTransition')
export const useSyncExternalStore = api('useSyncExternalStore')
export const useInsertionEffect = api('useInsertionEffect')

// `Children` is a namespace object, so it needs a lazy proxy rather than a
// wrapper function.
export const Children: any = new Proxy(function () {}, {
  get(_target: object, prop: string | symbol) {
    const el = getWpElement()
    const ns = el ? el.Children : undefined
    const value = ns ? ns[prop as string] : undefined
    return typeof value === 'function' ? value.bind(ns) : value
  },
})

// Fragment as a render-time function avoids freezing a value before the bridge
// exists (same pattern as the paid add-on shims).
export function Fragment(props: any): any {
  const el = need()
  return el.createElement(el.Fragment, props)
}

// Class bases and component values must exist at module-evaluation time.
// WordPress loads `wp-element` before this bundle (PHP dependency), so this is
// populated in production. The fallbacks only keep module evaluation alive in a
// non-WordPress dev environment (the first hook call then fails loudly).
const EVAL: WpElementApi = getWpElement()
class FallbackComponent {}
function FallbackSuspense(props: any) {
  return props ? props.children : null
}

export const Component: any = (EVAL && EVAL.Component) || FallbackComponent
export const PureComponent: any = (EVAL && EVAL.PureComponent) || FallbackComponent
export const StrictMode: any = (EVAL && EVAL.StrictMode) || Fragment
export const Suspense: any = (EVAL && EVAL.Suspense) || FallbackSuspense
export const version: any = EVAL ? EVAL.version : undefined

// Default import: a live proxy so `React.xxx` resolves against the bridge at
// use time. Returns undefined (instead of throwing) when the bridge is absent,
// matching the paid add-on defensive pattern.
const ReactStub: any = new Proxy(function () {}, {
  get(_target: object, prop: string | symbol) {
    const el = getWpElement()
    if (!el) return undefined
    // Do NOT bind: `React.Component` is used as a class base, and a bound
    // function has no `prototype` (class extends would throw). React APIs do
    // not rely on `this`, so returning the original function is correct.
    return el[prop as string]
  },
})

export default ReactStub
