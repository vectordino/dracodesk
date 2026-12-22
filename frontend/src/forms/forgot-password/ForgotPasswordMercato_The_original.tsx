import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { t } from '../../shared/i18n';

type Step = 'email' | 'code' | 'password' | 'done';

interface ForgotPasswordMercatoProps {
  open: boolean;
  onClose: () => void;
}

export default function ForgotPasswordMercato({ open, onClose }: ForgotPasswordMercatoProps) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSending, setEmailSending] = useState(false);

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeChecking, setCodeChecking] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const pwChecks = useMemo(() => ({
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  }), [password]);

  useEffect(() => {
    if (open) {
      inputRefs.current[0]?.focus();
    }
  }, [open, step]);

  if (!open) return null;

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  function handleEmailSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim()) {
      setEmailError(t('auth.forgotPassword.error.emailRequired', 'Enter your email address.'));
      return;
    }
    if (!emailValid) {
      setEmailError(t('auth.forgotPassword.error.invalidEmail', "That doesn't look like a valid email."));
      return;
    }
    setEmailError(null);
    setEmailSending(true);
    setTimeout(() => {
      setEmailSending(false);
      setStep('code');
      setResendCooldown(30);
      setDigits(['', '', '', '', '', '']);
      setTimeout(() => inputRefs.current[0]?.focus(), 50);
    }, 700);
  }

  function setDigit(i: number, v: string) {
    const clean = v.replace(/\D/g, '').slice(0, 1);
    setDigits((prev) => {
      const next = [...prev];
      next[i] = clean;
      return next;
    });
    if (clean && i < inputRefs.current.length - 1) {
      inputRefs.current[i + 1]?.focus();
    }
  }

  function onDigitKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      inputRefs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && i > 0) {
      inputRefs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowRight' && i < inputRefs.current.length - 1) {
      inputRefs.current[i + 1]?.focus();
    }
  }

  function onDigitPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, digits.length);
    if (!text) return;
    e.preventDefault();
    const next = [...digits];
    for (let i = 0; i < next.length; i++) next[i] = text[i] ?? '';
    setDigits(next);
    const last = Math.min(text.length, next.length) - 1;
    inputRefs.current[last]?.focus();
  }

  function handleCodeSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (digits.some((d) => d === '')) {
      setCodeError(t('auth.forgotPassword.error.codeLength', 'Please enter the full verification code of {length} characters.').replace('{length}', '6'));
      return;
    }
    setCodeError(null);
    setCodeChecking(true);
    setTimeout(() => {
      setCodeChecking(false);
      setStep('password');
    }, 700);
  }

  function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password.length < 8) return setPwError(t('auth.forgotPassword.error.minLength8', 'Password must be at least 8 characters.'));
    if (!Object.values(pwChecks).every(Boolean)) return setPwError(t('auth.forgotPassword.error.requirementsNotMet', 'Please meet all password requirements.'));
    if (password !== confirm) return setPwError(t('auth.error.passwordMismatch', 'The passwords do not match.'));
    setPwError(null);
    setPwSaving(true);
    setTimeout(() => {
      setPwSaving(false);
      setStep('done');
    }, 800);
  }

  function handleBack() {
    if (step === 'code') {
      setStep('email');
      setCodeError(null);
    } else if (step === 'password') {
      setStep('code');
      setPwError(null);
    }
  }

  const stepIndex = step === 'email' ? 0 : step === 'code' ? 1 : step === 'password' ? 2 : 3;
  const steps = [
    t('auth.forgotPassword.step.email', 'Email'),
    t('auth.forgotPassword.step.verify', 'Verify'),
    t('auth.forgotPassword.step.password', 'New password'),
    t('auth.forgotPassword.step.done', 'Done'),
  ];

  return (
    <div className="dd-mcfp-scrim" onClick={onClose} role="presentation">
      <div
        className="dd-mcfp-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dd-mcfp-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="dd-mcfp-close"
          onClick={onClose}
          aria-label={t('auth.forgot_password.close_window', 'Close forgot password window')}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <header className="dd-mcfp-head">
          <span className="dd-mcfp-eyebrow">
            {step === 'done' ? t('auth.forgotPassword.eyebrow.done', 'All set') : t('auth.forgotPassword.eyebrow.recovery', 'Account recovery')}
          </span>
          <h2 id="dd-mcfp-title" className="dd-mcfp-title">
            {step === 'email' && t('auth.forgotPassword.title.email', 'Reset your password')}
            {step === 'code' && t('auth.forgotPassword.title.code', 'Check your email')}
            {step === 'password' && t('auth.forgotPassword.resetTitle', 'Set a new password')}
            {step === 'done' && t('auth.forgotPassword.title.done', 'Password changed successfully!')}
          </h2>
          {step !== 'done' && (
            <p className="dd-mcfp-sub">
              {step === 'email' && t('auth.forgotPassword.sub.email', "Enter the email you use to sign in and we'll send you a code.")}
              {step === 'code' && (
                <>{t('auth.forgotPassword.sub.code', 'We sent a code to')} <strong>{email}</strong>. {t('auth.forgotPassword.sub.codeSuffix', 'Enter it below to continue.')}</>
              )}
              {step === 'password' && t('auth.forgotPassword.sub.password', "Choose a strong password you don't use anywhere else.")}
            </p>
          )}
        </header>

        {step !== 'done' && (
          <ol className="dd-mcfp-steps" aria-label={t('auth.forgotPassword.progress', 'Progress')}>
            {steps.slice(0, 3).map((s, i) => (
              <li
                key={s}
                className={`dd-mcfp-step ${i < stepIndex ? 'dd-mcfp-step--done' : ''} ${i === stepIndex ? 'dd-mcfp-step--on' : ''}`}
                aria-current={i === stepIndex ? 'step' : undefined}
              >
                <span className="dd-mcfp-step-num" aria-hidden="true">{i + 1}</span>
                <span className="dd-mcfp-step-label">{s}</span>
              </li>
            ))}
          </ol>
        )}

        {step === 'email' && (
          <form className="dd-mcfp-form" onSubmit={handleEmailSubmit} noValidate>
            <div className="dd-mc-field">
              <label className="dd-mc-label" htmlFor="dd-mcfp-email">{t('common.email', 'Email')}</label>
              <input
                id="dd-mcfp-email"
                type="email"
                className={`dd-mc-input ${emailError ? 'dd-mc-input--err' : ''}`}
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(null); }}
                placeholder="you@email.com"
                autoComplete="email"
              />
              {emailError && <span className="dd-mc-err">{emailError}</span>}
            </div>
            <button
              type="submit"
              className="dd-mc-submit"
              disabled={emailSending}
              aria-busy={emailSending}
            >
              {emailSending && <span className="dd-mc-spin" aria-hidden="true" />}
              <span>{emailSending ? t('common.sending', 'Sending...') : t('auth.forgotPassword.action.sendCode', 'Send reset code')}</span>
            </button>
          </form>
        )}

        {step === 'code' && (
          <form className="dd-mcfp-form" onSubmit={handleCodeSubmit} noValidate>
            <div className="dd-mcfp-otpwrap" data-len={digits.filter((d) => d !== '').length || 0}>
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => { inputRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={1}
                  className={`dd-mcfp-otp ${d ? 'dd-mcfp-otp--filled' : ''}`}
                  value={d}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => onDigitKeyDown(i, e)}
                  onPaste={onDigitPaste}
                  aria-label={t('auth.forgotPassword.otp.digit_of', 'Digit {index} of {total}').replace('{index}', String(i + 1)).replace('{total}', '6')}
                />
              ))}
            </div>
            {codeError && <span className="dd-mc-err">{codeError}</span>}
            <div className="dd-mcfp-resend">
              {t('auth.forgotPassword.resend.prompt', "Didn't receive the code?")}{' '}
              {resendCooldown > 0 ? (
                <span>{t('auth.forgotPassword.resendIn', 'Resend in {seconds}s').replace('{seconds}', String(resendCooldown))}</span>
              ) : (
                <button
                  type="button"
                  className="dd-mcfp-linkbtn"
                  onClick={() => {
                    setResendCooldown(30);
                    setDigits(['', '', '', '', '', '']);
                    inputRefs.current[0]?.focus();
                  }}
                >
                  {t('auth.forgotPassword.resendCode', 'Resend code')}
                </button>
              )}
            </div>
            <div className="dd-mcfp-actions">
              <button type="button" className="dd-mc-linkbtn" onClick={handleBack}>
                ← {t('common.back', 'Back')}
              </button>
              <button
                type="submit"
                className="dd-mc-submit"
                disabled={codeChecking}
                aria-busy={codeChecking}
              >
                {codeChecking && <span className="dd-mc-spin" aria-hidden="true" />}
                <span>{codeChecking ? t('common.verifying', 'Verifying...') : t('auth.forgotPassword.verifyCode', 'Verify code')}</span>
              </button>
            </div>
          </form>
        )}

        {step === 'password' && (
          <form className="dd-mcfp-form" onSubmit={handlePasswordSubmit} noValidate>
            <div className="dd-mc-field">
              <div className="dd-mc-label-row">
                <label className="dd-mc-label" htmlFor="dd-mcfp-pw">{t('auth.new_password', 'New password')}</label>
                <button
                  type="button"
                  className="dd-mc-link dd-mc-link--sm"
                  onClick={() => setShowPw((s) => !s)}
                  aria-pressed={showPw}
                >
                  {showPw ? t('common.hide', 'Hide') : t('common.show', 'Show')}
                </button>
              </div>
              <div className={`dd-mc-inputwrap ${pwError ? 'dd-mc-inputwrap--err' : ''}`}>
                <input
                  id="dd-mcfp-pw"
                  type={showPw ? 'text' : 'password'}
                  className="dd-mc-input dd-mc-input--bare"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); if (pwError) setPwError(null); }}
                  autoComplete="new-password"
                />
              </div>
            </div>

            <ul className="dd-mc-pwconds" aria-label={t('auth.password.requirements', 'Password requirements')}>
              <li className={pwChecks.length ? 'dd-mc-pwcond dd-mc-pwcond--ok' : 'dd-mc-pwcond'}>
                <span className="dd-mc-pwcond-mark" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </span>
                <span>{t('auth.password.requirement.length', 'At least {min} characters').replace('{min}', '8')}</span>
              </li>
              <li className={pwChecks.upper ? 'dd-mc-pwcond dd-mc-pwcond--ok' : 'dd-mc-pwcond'}>
                <span className="dd-mc-pwcond-mark" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </span>
                <span>{t('auth.password.uppercase_letter', 'Uppercase letter')}</span>
              </li>
              <li className={pwChecks.number ? 'dd-mc-pwcond dd-mc-pwcond--ok' : 'dd-mc-pwcond'}>
                <span className="dd-mc-pwcond-mark" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </span>
                <span>{t('auth.password.requirement.number', 'Number')}</span>
              </li>
              <li className={pwChecks.symbol ? 'dd-mc-pwcond dd-mc-pwcond--ok' : 'dd-mc-pwcond'}>
                <span className="dd-mc-pwcond-mark" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5 6.5 12 13 4.5" /></svg>
                </span>
                <span>{t('auth.password.requirement.symbol', 'Symbol')}</span>
              </li>
            </ul>

            <div className="dd-mc-field">
              <label className="dd-mc-label" htmlFor="dd-mcfp-pw2">{t('auth.password.confirm_new', 'Confirm new password')}</label>
              <div className={`dd-mc-inputwrap ${pwError ? 'dd-mc-inputwrap--err' : ''}`}>
                <input
                  id="dd-mcfp-pw2"
                  type={showPw ? 'text' : 'password'}
                  className="dd-mc-input dd-mc-input--bare"
                  value={confirm}
                  onChange={(e) => { setConfirm(e.target.value); if (pwError) setPwError(null); }}
                  autoComplete="new-password"
                />
              </div>
              {pwError && <span className="dd-mc-err">{pwError}</span>}
            </div>

            <div className="dd-mcfp-actions">
              <button type="button" className="dd-mc-linkbtn" onClick={handleBack}>
                ← {t('common.back', 'Back')}
              </button>
              <button
                type="submit"
                className="dd-mc-submit"
                disabled={pwSaving}
                aria-busy={pwSaving}
              >
                {pwSaving && <span className="dd-mc-spin" aria-hidden="true" />}
                <span>{pwSaving ? t('common.saving', 'Saving...') : t('auth.forgotPassword.updatePassword', 'Update password')}</span>
              </button>
            </div>
          </form>
        )}

        {step === 'done' && (
          <div className="dd-mcfp-done">
            <div className="dd-mcfp-done-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12.5 9 17 20 6.5" />
              </svg>
            </div>
            <p className="dd-mcfp-done-text">
              {t('auth.forgotPassword.done.text', 'You can now sign in to your account with the new password.')}
            </p>
            <button type="button" className="dd-mc-submit" onClick={onClose}>
              <span>{t('auth.back_to_login', 'Back to login')}</span>
            </button>
          </div>
        )}

        {step !== 'done' && (
          <p className="dd-mcfp-foot">
            Remembered it?{' '}
            <button type="button" className="dd-mc-linkbtn" onClick={onClose}>
              Back to sign in
            </button>
          </p>
        )}
      </div>
    </div>
  );
}