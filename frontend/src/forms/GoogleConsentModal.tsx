import { ReactNode, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ShieldCheck, X } from 'lucide-react'
import { getPortalTarget } from '../customer/lib/portal'
import type { GoogleConsentTheme } from './google-consent-themes'

type GoogleConsentModalProps = {
  isOpen: boolean
  busy: boolean
  theme: GoogleConsentTheme
  title: string
  description: string
  cancelLabel: string
  onCancel: () => void
  /** The page's own consent control, rendered here unmodified. */
  children: ReactNode
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The auth form is rendered by src/customer/main.tsx, which mounts React into a
 * shadow root on #dracodesk-customer-app and injects the Tailwind stylesheet
 * into that shadow root (see scopeCssForShadow there). Nothing outside the
 * shadow root carries those `dd-` rules, so a portal into document.body lands
 * outside every rule and the dialog renders completely unstyled -- it mounts,
 * but nothing appears on screen.
 *
 * #portal-host exists inside that shadow root for exactly this purpose and is
 * what the other customer modals use. getPortalTarget() resolves it, but throws
 * when #dracodesk-customer-app is missing, which is the case in the admin
 * template preview where AuthTemplatePreview / AdsPanelTemplateEditor render
 * <Auth> without the customer shell. Fall back to document.body there.
 */
function resolvePortalTarget(): HTMLElement {
  try {
    return getPortalTarget()
  } catch (_) {
    return document.body
  }
}

/**
 * document.activeElement stops at a shadow host, so comparing it against the
 * dialog's own controls would never match and the trap could not tell whether
 * focus had left the dialog. Descend through nested roots first.
 */
function getDeepActiveElement(): Element | null {
  let active: Element | null = document.activeElement
  while (active && active.shadowRoot && active.shadowRoot.activeElement) {
    active = active.shadowRoot.activeElement
  }
  return active
}

/**
 * The customer shell makes the host itself the scroller (position: fixed, inset
 * 0, overflow: auto, height 100vh) and never scrolls the document, so locking
 * body alone would lock nothing while the dialog is open.
 */
function getScrollLockTargets(): HTMLElement[] {
  const targets: HTMLElement[] = []
  const host = document.getElementById('dracodesk-customer-app')
  if (host) targets.push(host)
  if (document.documentElement) targets.push(document.documentElement)
  if (document.body) targets.push(document.body)
  return targets
}

/**
 * Asks for explicit consent after the visitor has already picked a Google
 * account that is not registered yet.
 *
 * Two rules drive the shape of this component:
 *
 * 1. The legal text and its links arrive as `children` from Auth.tsx -- the same
 *    node the signup form uses. It is never re-implemented here, so the
 *    merchant's configured agreement text has exactly one source and the dialog
 *    cannot drift away from the form.
 * 2. Accepting is the checkbox itself. There is deliberately no separate
 *    "continue" button: it would reintroduce the second confirmation click this
 *    flow exists to remove.
 *
 * Accessibility: focus moves to the dialog panel on open and returns to the
 * control that had it on close, Tab is trapped inside, Escape and the backdrop
 * cancel, and aria-modal hides the rest of the form from screen readers.
 */
export default function GoogleConsentModal({
  isOpen,
  busy,
  theme,
  title,
  description,
  cancelLabel,
  onCancel,
  children,
}: GoogleConsentModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)

  // Read inside the keydown handler without re-subscribing the listener on every
  // render -- re-subscribing would drop the captured pre-dialog focus element.
  const busyRef = useRef(busy)
  busyRef.current = busy
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel

  useEffect(() => {
    if (!isOpen) return
    const previouslyFocused = getDeepActiveElement() as HTMLElement | null

    // Focus the panel rather than the first control: aria-labelledby and
    // aria-describedby are then announced as the dialog opens, and Tab moves to
    // the controls from there.
    const focusPanel = () => {
      const panel = panelRef.current
      if (panel) panel.focus()
    }
    focusPanel()
    // The panel animates in over ~180ms; focusing before that lands on a node
    // whose transform is still moving. One frame is enough and avoids the flash.
    const raf = window.requestAnimationFrame(focusPanel)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!busyRef.current) onCancelRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const active = getDeepActiveElement()
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === active
      )
      if (!items.length) {
        event.preventDefault()
        panel.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey) {
        if (active === first || active === panel) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      if (raf) window.cancelAnimationFrame(raf)
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus()
      }
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const targets = getScrollLockTargets()
    const previous = targets.map((el) => el.style.overflow)
    targets.forEach((el) => {
      el.style.overflow = 'hidden'
    })
    return () => {
      targets.forEach((el, index) => {
        el.style.overflow = previous[index]
      })
    }
  }, [isOpen])

  if (typeof window === 'undefined') return null

  // Resolved during render on purpose: the shadow root and its #portal-host are
  // created by the customer entry before React renders, so the host already
  // exists by the time this first runs.
  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="dd-fixed dd-inset-0 dd-z-[120] dd-flex dd-items-end sm:dd-items-center sm:dd-justify-center sm:dd-p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!busy) onCancel()
            }}
            className="dd-fixed dd-inset-0 dd-bg-slate-900/50 dd-backdrop-blur-sm"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dracodesk-google-consent-title"
            aria-describedby="dracodesk-google-consent-desc"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 24 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className={`dd-relative dd-z-10 dd-w-full dd-max-h-[90vh] dd-overflow-y-auto dd-shadow-2xl dd-outline-none ${theme.panelBg} sm:dd-max-w-md dd-rounded-t-2xl sm:dd-rounded-2xl`}
          >
            <div className={`dd-flex dd-items-start dd-gap-3 dd-p-5 dd-border-b ${theme.dividerColor}`}>
              <div className={`dd-flex dd-h-10 dd-w-10 dd-shrink-0 dd-items-center dd-justify-center dd-rounded-full ${theme.iconBg}`}>
                <ShieldCheck className={`dd-h-5 dd-w-5 ${theme.iconColor}`} aria-hidden="true" />
              </div>
              <div className="dd-min-w-0 dd-flex-1">
                <h2
                  id="dracodesk-google-consent-title"
                  className={`${theme.titleSize} ${theme.titleWeight} ${theme.titleColor}`}
                >
                  {title}
                </h2>
                <p id="dracodesk-google-consent-desc" className={`dd-mt-1 dd-text-sm ${theme.bodyColor}`}>
                  {description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!busy) onCancel()
                }}
                disabled={busy}
                aria-label={cancelLabel}
                className={`dd-rounded-full dd-p-1.5 dd-transition-colors disabled:dd-opacity-40 ${theme.closeColor} ${theme.closeHoverBg} ${theme.closeHoverColor}`}
              >
                <X className="dd-h-5 dd-w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="dd-p-5">
              {children}

              <div className="dd-mt-5 dd-flex dd-justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!busy) onCancel()
                  }}
                  disabled={busy}
                  className={`dd-border dd-rounded-lg dd-px-4 dd-py-2 dd-text-sm dd-font-semibold dd-transition-colors disabled:dd-opacity-50 ${theme.cancelBg} ${theme.cancelText} ${theme.cancelBorder} ${theme.cancelHoverBg}`}
                >
                  {cancelLabel}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    resolvePortalTarget()
  )
}