import { useEffect, useRef, type ReactNode } from 'react';
import { t } from '../../../shared/i18n';
import { CloseIcon } from './icons';

interface ModalShellProps {
  open: boolean;
  title: string;
  eyebrow?: string;
  tone?: 'ink' | 'accent' | 'danger';
  onClose: () => void;
  children: ReactNode;
  size?: 'sm' | 'md';
}

const RULE: Record<NonNullable<ModalShellProps['tone']>, string> = {
  ink: 'dd-lm-modal-rule',
  accent: 'dd-lm-modal-rule dd-lm-modal-rule--accent',
  danger: 'dd-lm-modal-rule dd-lm-modal-rule--danger',
};

export default function ModalShell({ open, title, eyebrow, tone = 'ink', onClose, children, size = 'md' }: ModalShellProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey, true);
    const raf = requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      document.removeEventListener('keydown', onKey, true);
      cancelAnimationFrame(raf);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="dd-lm-scrim"
      onClick={onClose}
      role="presentation"
    >
      <div
        className={`dd-lm-modal ${size === 'sm' ? 'dd-lm-modal--sm' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <span className={RULE[tone]} aria-hidden="true" />
        <header className="dd-lm-modal-head">
          <div>
            {eyebrow && <span className="dd-lm-kicker">{eyebrow}</span>}
            <h2 className="dd-lm-modal-title">{title}</h2>
          </div>
          <button ref={closeRef} type="button" className="dd-lm-ibtn" onClick={onClose} aria-label={t('common.close_dialog', 'Close dialog')}>
            <CloseIcon width={17} height={17} />
          </button>
        </header>
        <div className="dd-lm-modal-body">{children}</div>
      </div>
    </div>
  );
}
