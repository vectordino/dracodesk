import { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getPortalTarget } from '../../../lib/portal';
import { t } from '../../../../shared/i18n';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

function resolvePortalTarget(): Element {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null as unknown as Element;
  }
  try {
    const target = getPortalTarget?.();
    if (target && typeof target === 'object' && target instanceof Element) {
      return target;
    }
  } catch {
    // Protect against getPortalTarget reading properties from uninitialized container/context
  }
  return document.body;
}

export function Modal({ isOpen, onClose, title, children }: ModalProps) {
  if (typeof window === 'undefined') return null;

  const portalTarget = resolvePortalTarget();
  if (!portalTarget) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="dd-fixed dd-inset-0 dd-z-[100] dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="dd-fixed dd-inset-0 dd-bg-slate-900/40 dd-backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="dd-relative dd-w-full dd-max-w-lg dd-bg-white dd-rounded-2xl dd-shadow-[0_20px_50px_rgba(15,23,42,0.15)] dd-border dd-border-slate-200/80 dd-z-10 dd-overflow-hidden dd-flex dd-flex-col dd-max-h-[88vh]"
          >
            <div className="dd-flex dd-items-center dd-justify-between dd-px-6 dd-py-4 dd-border-b dd-border-slate-100 dd-bg-slate-50/60 dd-shrink-0">
              <h2 className="dd-text-base dd-font-bold dd-text-slate-900 dd-tracking-tight">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                className="dd-w-8 dd-h-8 dd-rounded-lg dd-flex dd-items-center dd-justify-center dd-text-slate-400 hover:dd-text-slate-700 hover:dd-bg-slate-200/70 dd-transition-colors"
                aria-label={t('common.close_modal', 'Close modal')}
              >
                <X className="dd-w-4 dd-h-4" />
              </button>
            </div>
            <div className="dd-p-6 dd-overflow-y-auto dd-overscroll-contain">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    portalTarget
  );
}
