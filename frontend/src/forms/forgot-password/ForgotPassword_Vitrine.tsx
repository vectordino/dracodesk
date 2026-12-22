import React, { useState } from 'react'
import { ArrowLeft, ArrowRight, Mail, ShieldCheck, KeyRound, CheckCircle2, Eye, EyeOff, Lock, Check, X, RefreshCcw, Loader2 } from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import { getUiDir, t } from '../../shared/i18n'
import { useForgotPasswordLogic } from './useForgotPasswordLogic'
import { STEP_ORDER, type ForgotPasswordCodeType, type ForgotPasswordStep } from './shared'

export type { ForgotPasswordCodeType, ForgotPasswordStep }

type Props = {
  open: boolean
  loading: boolean
  step: ForgotPasswordStep
  email: string
  codeValue: string
  codeLength: number
  codeType: ForgotPasswordCodeType
  password: string
  confirmPassword: string
  error: string
  notice: string
  passwordPolicy?: 'simple' | 'medium' | 'strong' | 'custom'
  passwordCustomMinLength?: number
  passwordRequireNumbers?: number
  passwordRequireLetters?: number
  passwordRequireSymbols?: number
  passwordRequireMixedCase?: number
  onClose: () => void
  onEmailChange: (value: string) => void
  onCodeValueChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onConfirmPasswordChange: (value: string) => void
  onSubmitEmail: () => void
  onSubmitCode: () => void
  onSubmitReset: () => void
  onBackToEmail: () => void
  onResendCode: () => void
}

// ====== أدوات عزل الأنماط داخل Shadow DOM ======

const BTN_RESET_CSS = [
  'appearance:none!important',
  '-webkit-appearance:none!important',
  '-webkit-tap-highlight-color:transparent!important',
  'background:transparent!important',
  'background-color:transparent!important',
  'background-image:none!important',
  'border:none!important',
  'border-width:0!important',
  'outline:none!important',
  'box-shadow:none!important',
  'color:inherit!important',
  'text-decoration:none!important',
  'text-shadow:none!important',
  'filter:none!important',
  '-webkit-filter:none!important',
  'padding:0!important',
  'margin:0!important',
  'cursor:pointer!important',
  'line-height:inherit!important',
  'font-family:inherit!important',
  'opacity:1!important',
].join(';')

const applyBtnReset = (el: HTMLButtonElement | null) => {
  if (el) el.style.cssText = BTN_RESET_CSS
}

const inputResetStyle: React.CSSProperties = {
  appearance: 'none',
  WebkitAppearance: 'none',
  backgroundImage: 'none',
  WebkitTextFillColor: 'currentColor',
}

const splitVariantSegments = (token: string) => {
  const segments: string[] = []
  let current = ''
  let bracketDepth = 0
  for (let i = 0; i < token.length; i++) {
    const char = token[i]
    if (char === '[') bracketDepth += 1
    if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    if (char === ':' && bracketDepth === 0) {
      segments.push(current)
      current = ''
      continue
    }
    current += char
  }
  if (current) segments.push(current)
  return segments
}

const prefixUtility = (utility: string): string => {
  if (!utility) return utility
  if (utility.startsWith('dd-') || utility.startsWith('!dd-') || utility.startsWith('-dd-')) return utility
  if (utility.startsWith('!')) return `!${prefixUtility(utility.slice(1))}`
  if (utility.startsWith('-')) return `-${prefixUtility(utility.slice(1))}`
  return `dd-${utility}`
}

const prefixTailwindClasses = (value: string): string => {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const parts = splitVariantSegments(token)
      if (parts.length === 1) return prefixUtility(parts[0])
      const utility = parts.pop() || ''
      return [...parts, prefixUtility(utility)].join(':')
    })
    .join(' ')
}

const tw = (value: string) => prefixTailwindClasses(value)

// ====== لوحة ألوان قالب Vitrine (ثابتة، مطابقة لهوية القالب) ======
// مستخرجة من القالب: gradientFrom #3b82f6 → gradientTo #6366f1
//   الخلفية: bg-slate-50 | البطاقة: bg-white + rounded-[2rem] + border-slate-200/80
//   الحقول: rounded-2xl + border-slate-200 + bg-slate-50 + focus:border-blue-500 + focus:shadow-[0_0_0_4px_rgba(59,130,246,0.08)]
//   الزر الأساسي: bg-blue-600 | النصوص المميزة: text-blue-600
//   الإشعارات: rounded-2xl (مطابقة لأسلوب القالب)

const ACCENT = '#2563eb'
const ACCENT_DARK = '#1d4ed8'
const BUTTON_BG = '#2563eb'
const FOCUS_RING = 'rgba(59,130,246,0.08)'
const FOCUS_BORDER = '#3b82f6'

const PasswordRequirement = ({ met, text }: { met: boolean; text: string }) => (
  <motion.div
    initial={{ opacity: 0, x: -10 }}
    animate={{ opacity: 1, x: 0 }}
    className={tw(`dd-flex dd-items-center dd-gap-2 dd-text-sm ${met ? 'text-emerald-600' : 'text-slate-400'}`)}
  >
    {met ? (
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={tw('dd-w-4 dd-h-4 dd-rounded-full dd-bg-emerald-500/15 dd-flex dd-items-center dd-justify-center dd-flex-none')}
      >
        <Check className={tw('dd-w-3 dd-h-3 dd-text-emerald-600')} />
      </motion.div>
    ) : (
      <div className={tw('dd-w-4 dd-h-4 dd-rounded-full dd-border dd-border-slate-300 dd-flex-none')} />
    )}
    <span>{text}</span>
  </motion.div>
)

export default function ForgotPasswordVitrine(props: Props) {
  const {
    open,
    loading,
    step,
    email,
    password,
    confirmPassword,
    error: errorProp,
    notice,
    passwordPolicy,
    passwordCustomMinLength,
    passwordRequireNumbers,
    passwordRequireLetters,
    passwordRequireSymbols,
    passwordRequireMixedCase,
    onClose,
    onEmailChange,
    onCodeValueChange,
    onPasswordChange,
    onConfirmPasswordChange,
    onSubmitEmail,
    onSubmitCode,
    onSubmitReset,
    onBackToEmail,
    onResendCode,
  } = props

  const dir = getUiDir() === 'rtl' ? 'rtl' : 'ltr'
  const isRtl = dir === 'rtl'

  const [localError, setLocalError] = useState('')
  const error = errorProp || localError

  const logic = useForgotPasswordLogic({
    open, loading, step, email,
    codeValue: props.codeValue, codeLength: props.codeLength, codeType: props.codeType,
    password, confirmPassword, error, notice,
    passwordPolicy, passwordCustomMinLength, passwordRequireNumbers, passwordRequireLetters, passwordRequireSymbols, passwordRequireMixedCase,
    onCodeValueChange, onResendCode,
  })

  const {
    showPassword, setShowPassword, showConfirmPassword, setShowConfirmPassword,
    countdown, focusedOtpIndex, setFocusedOtpIndex, emailRef, otpRefs,
    codeChars, midpoint, normalizedCodeLength, activeStepIndex,
    requirements, passwordPolicyHint, resetReady,
    focusOtpCell, handleOtpCellChange, handleOtpKeyDown, handleOtpPaste, handleResendClick,
  } = logic

  const wrappedOnPasswordChange = (v: string) => {
    if (localError) setLocalError('')
    onPasswordChange(v)
  }
  const wrappedOnConfirmPasswordChange = (v: string) => {
    if (localError) setLocalError('')
    onConfirmPasswordChange(v)
  }

  const handleResetSubmit = () => {
    if (!resetReady) {
      if (!password) {
        setLocalError(t('auth.forgotPassword.error.passwordRequired', 'Please enter a new password.'))
      } else if (!confirmPassword) {
        setLocalError(t('auth.forgotPassword.error.confirmRequired', 'Please confirm your new password.'))
      } else if (password !== confirmPassword) {
        setLocalError(t('auth.error.passwordMismatch', 'Passwords do not match.'))
      } else {
        setLocalError(t('auth.forgotPassword.error.requirementsNotMet', 'Please meet all password requirements.'))
      }
      return
    }
    setLocalError('')
    onSubmitReset()
  }

  const floatingAnimation = { y: [-4, 4, -4], transition: { duration: 5, repeat: Infinity, ease: 'easeInOut' as const } }
  const pulseAnimation = { scale: [1, 1.04, 1], transition: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' as const } }
  const slideVariants = {
    enter: (direction: number) => ({ x: direction > 0 ? 300 : -300, opacity: 0, scale: 0.96 }),
    center: { x: 0, opacity: 1, scale: 1, transition: { duration: 0.35, ease: 'easeInOut' as const } },
    exit: (direction: number) => ({ x: direction < 0 ? 300 : -300, opacity: 0, scale: 0.96, transition: { duration: 0.25, ease: 'easeInOut' as const } }),
  }

  return (
    <AnimatePresence>
      {open && (
        <div className={tw('dd-fixed dd-inset-0 dd-z-[9999] dd-flex dd-items-center dd-justify-center dd-p-4 sm:dd-p-6')} dir={dir}>
          <motion.button
            type="button"
            ref={(el: HTMLButtonElement | null) => { if (el) el.style.cssText = BTN_RESET_CSS + ';cursor:default!important' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={tw('dd-absolute dd-inset-0 dd-bg-slate-900/40 dd-backdrop-blur-sm')}
            onClick={onClose}
          />

          {/* بطاقة بيضاء بأسلوب Vitrine: rounded-[2rem] + border-slate-200/80 + shadow قوية */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className={tw('dd-relative dd-w-full dd-max-w-[480px] dd-overflow-hidden dd-rounded-[2rem] dd-border dd-border-slate-200/80 dd-bg-white dd-shadow-[0_20px_80px_rgba(15,23,42,0.08)]')}
          >
            {/* توهجات بنفسجية/زرقاء خلفية لطيفة (مطابقة للوحة Vitrine الجانبية) */}
            <motion.div animate={floatingAnimation} className={tw('dd-absolute -dd-top-16 dd-right-0 dd-h-56 dd-w-56 dd-rounded-full dd-bg-blue-200/55 dd-blur-3xl dd-pointer-events-none')} />
            <motion.div animate={{ ...floatingAnimation, transition: { ...floatingAnimation.transition, delay: 1.5 } }} className={tw('dd-absolute dd-bottom-0 -dd-left-12 dd-h-48 dd-w-48 dd-rounded-full dd-bg-indigo-200/45 dd-blur-3xl dd-pointer-events-none')} />

            <div className={tw('dd-relative dd-z-10 dd-p-7 sm:dd-p-8')}>
              <button
                type="button"
                onClick={onClose}
                ref={(el) => { if (el) el.style.cssText = BTN_RESET_CSS + `;color:${ACCENT}!important` }}
                className={tw(`dd-absolute dd-top-4 ${isRtl ? 'left-4' : 'right-4'} dd-flex dd-h-8 dd-w-8 dd-items-center dd-justify-center dd-rounded-full dd-bg-slate-100 dd-text-slate-500 dd-transition-colors hover:dd-bg-slate-200 hover:dd-text-slate-700`)}
              >
                <X className={tw('dd-h-4 dd-w-4')} />
              </button>

              {/* مؤشر الخطوات — كبسولات زرقاء (مطابقة لنقاط شرائح Vitrine) */}
              <div className={tw('dd-mb-7 dd-flex dd-items-center dd-justify-center dd-gap-2')}>
                {STEP_ORDER.map((item, index) => (
                  <div key={item} className={tw('dd-flex dd-items-center dd-gap-2')}>
                    <motion.div
                      initial={false}
                      animate={{ backgroundColor: activeStepIndex >= index ? ACCENT_DARK : 'rgba(37,99,235,0.2)', width: activeStepIndex === index ? 32 : 8, height: 8, borderRadius: 999 }}
                      className={tw('dd-h-2 dd-rounded-full dd-transition-all dd-duration-300')}
                    />
                    {index < STEP_ORDER.length - 1 ? (
                      <div className={tw(`dd-h-0.5 dd-w-4 dd-rounded-full ${activeStepIndex > index ? 'dd-bg-blue-600' : 'dd-bg-blue-200'}`)} />
                    ) : null}
                  </div>
                ))}
              </div>

              {(notice && step !== 'success') ? <div className={tw('dd-mb-5 dd-rounded-2xl dd-border dd-border-emerald-200 dd-bg-emerald-50 dd-p-4 dd-text-sm dd-font-medium dd-text-emerald-700')}>{notice}</div> : null}
              {(error && step !== 'success') ? <div className={tw('dd-mb-5 dd-rounded-2xl dd-border dd-border-rose-200 dd-bg-rose-50 dd-p-4 dd-text-sm dd-font-medium dd-text-rose-600')}>{error}</div> : null}

              <div className={tw('dd-overflow-hidden')}>
                <AnimatePresence mode="wait" custom={step === 'email' ? -1 : 1}>
                  {step === 'email' && (
                    <motion.div key="email" custom={-1} variants={slideVariants} initial="enter" animate="center" exit="exit" className={tw('dd-space-y-6')}>
                      <motion.div animate={pulseAnimation} className={tw('dd-mx-auto dd-flex dd-h-20 dd-w-20 dd-items-center dd-justify-center dd-rounded-2xl dd-bg-gradient-to-br dd-from-blue-500 dd-to-indigo-500 dd-shadow-lg dd-shadow-blue-600/20')}>
                        <KeyRound className={tw('dd-h-10 dd-w-10 dd-text-white')} />
                      </motion.div>
                      <div className={tw('dd-space-y-3 dd-text-center')}>
                        <h2 className={tw('dd-text-2xl dd-font-bold dd-text-slate-900')}>{t('common.forgot_password', 'Forgot password?')}</h2>
                        <p className={tw('dd-text-sm dd-leading-7 dd-text-slate-500')}>{t('auth.forgotPassword.subtitle', 'No worries, we\'ll send you reset instructions.')}</p>
                      </div>
                      <div className={tw('dd-space-y-4 dd-pt-2')}>
                        <div className={tw('dd-relative dd-group')}>
                          <Mail className={tw(`dd-absolute dd-top-1/2 dd-h-5 dd-w-5 -dd-translate-y-1/2 dd-text-slate-400 group-focus-within:dd-text-blue-600 dd-transition-colors ${isRtl ? 'right-4' : 'left-4'}`)} />
                          <input
                            ref={emailRef}
                            type="email"
                            value={email}
                            onChange={(e) => onEmailChange(e.target.value)}
                            placeholder={t('auth.forgotPassword.emailLabel', 'Email address')}
                            autoComplete="email"
                            dir="ltr"
                            style={inputResetStyle}
                            className={tw(`dd-h-14 dd-w-full dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-text-base dd-text-slate-900 dd-font-medium dd-placeholder:text-slate-400 focus:dd-border-blue-500 focus:dd-bg-white focus:dd-outline-none focus:dd-shadow-[0_0_0_4px_rgba(59,130,246,0.08)] dd-transition-all ${isRtl ? 'pr-12 text-right' : 'pl-12 text-left'}`)}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={onSubmitEmail}
                          disabled={!String(email || '').trim() || loading}
                          ref={applyBtnReset}
                          style={{ backgroundColor: BUTTON_BG, color: '#ffffff' }}
                          className={tw('dd-flex dd-h-14 dd-w-full dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-px-5 dd-text-base dd-font-bold dd-transition-colors active:dd-scale-[0.98] disabled:dd-cursor-not-allowed disabled:dd-opacity-70 hover:dd-bg-blue-700')}
                        >
                          {loading ? (
                            <>
                              <Loader2 className={tw('dd-h-5 dd-w-5 dd-animate-spin')} />
                              <span>{t('auth.loading.processing', 'Processing...')}</span>
                            </>
                          ) : (
                            <>
                              <span>{t('auth.forgotPassword.sendCode', 'Send code')}</span>
                              {isRtl ? <ArrowLeft className={tw('dd-h-5 dd-w-5')} /> : <ArrowRight className={tw('dd-h-5 dd-w-5')} />}
                            </>
                          )}
                        </button>
                        <div className={tw('dd-pt-1 dd-text-center')}>
                          <button type="button" onClick={onClose} ref={applyBtnReset} style={{ color: ACCENT }} className={tw('dd-text-sm dd-font-semibold dd-transition-colors hover:dd-underline')}>
                            {t('common.back_sign', 'Back to log in')}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {step === 'code' && (
                    <motion.div key="code" custom={1} variants={slideVariants} initial="enter" animate="center" exit="exit" className={tw('dd-space-y-6')}>
                      <motion.div animate={pulseAnimation} className={tw('dd-mx-auto dd-flex dd-h-20 dd-w-20 dd-items-center dd-justify-center dd-rounded-2xl dd-bg-gradient-to-br dd-from-cyan-500 dd-to-blue-500 dd-shadow-lg dd-shadow-blue-500/20')}>
                        <ShieldCheck className={tw('dd-h-10 dd-w-10 dd-text-white')} />
                      </motion.div>
                      <div className={tw('dd-space-y-3 dd-text-center')}>
                        <h2 className={tw('dd-text-2xl dd-font-bold dd-text-slate-900')}>{t('auth.forgotPassword.title.code', 'Check your email')}</h2>
                        <p className={tw('dd-text-sm dd-leading-7 dd-text-slate-500')}>
                          {t('auth.forgotPassword.verifySubtitle', 'We sent a verification code to your email.')}
                          <br />
                          <span className={tw('dd-font-semibold dd-text-blue-600')} dir="ltr">{email}</span>
                        </p>
                      </div>
                      <div className={tw('dd-space-y-5 dd-pt-2')}>
                        <div className={tw('dd-flex dd-items-center dd-justify-center dd-gap-1.5 sm:dd-gap-2')} dir="ltr">
                          {codeChars.map((char, index) => (
                            <React.Fragment key={index}>
                              {index === midpoint && <div className={tw('dd-mx-0.5 sm:dd-mx-1 dd-w-1')} />}
                              <div
                                className={tw('dd-relative dd-flex dd-items-center dd-justify-center dd-rounded-2xl dd-border dd-overflow-hidden dd-transition-all dd-duration-150')}
                                style={{
                                  width: normalizedCodeLength <= 4 ? 52 : normalizedCodeLength <= 6 ? 44 : 36,
                                  height: normalizedCodeLength <= 4 ? 56 : normalizedCodeLength <= 6 ? 48 : 42,
                                  borderColor: focusedOtpIndex === index ? FOCUS_BORDER : char ? 'rgba(59,130,246,0.5)' : 'rgba(203,213,225,1)',
                                  backgroundColor: focusedOtpIndex === index ? 'rgba(59,130,246,0.08)' : char ? 'rgba(59,130,246,0.05)' : '#f8fafc',
                                  transform: focusedOtpIndex === index ? 'scale(1.05)' : 'scale(1)',
                                  boxShadow: focusedOtpIndex === index
                                    ? `0 0 0 4px ${FOCUS_RING}`
                                    : char ? '0 4px 12px rgba(59,130,246,0.08)' : 'none',
                                }}
                              >
                                <input
                                  ref={(el) => {
                                    otpRefs.current[index] = el
                                    if (el) {
                                      const fs = normalizedCodeLength <= 4 ? 22 : normalizedCodeLength <= 6 ? 18 : 16
                                      el.style.cssText = [
                                        `width:100%!important`,`height:100%!important`,`appearance:none!important`,
                                        `-webkit-appearance:none!important`,`background:transparent!important`,
                                        `background-color:transparent!important`,`background-image:none!important`,
                                        `color:#334155!important`,`-webkit-text-fill-color:#334155!important`,
                                        `caret-color:${FOCUS_BORDER}!important`,`font-size:${fs}px!important`,
                                        `font-weight:700!important`,`text-align:center!important`,`text-transform:uppercase!important`,
                                        `text-indent:0!important`,`line-height:1!important`,`letter-spacing:0!important`,
                                        `padding:0!important`,`margin:0!important`,`border:none!important`,
                                        `border-width:0!important`,`outline:none!important`,`box-shadow:none!important`,
                                        `text-shadow:none!important`,`filter:none!important`,`-webkit-filter:none!important`,
                                        `opacity:1!important`,`transform:none!important`,`text-decoration:none!important`,
                                        `min-height:0!important`,`max-height:none!important`,
                                      ].join(';')
                                    }
                                  }}
                                  type={logic.normalizedCodeType === 'numeric' ? 'tel' : 'text'}
                                  inputMode={logic.normalizedCodeType === 'numeric' ? 'numeric' : 'text'}
                                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                                  dir="ltr" spellCheck={false} maxLength={1} value={char}
                                  aria-label={`${t('auth.forgotPassword.verifyCode', 'Verify code')} ${index + 1}`}
                                  onFocus={() => setFocusedOtpIndex(index)}
                                  onBlur={() => setFocusedOtpIndex(-1)}
                                  onChange={(e) => handleOtpCellChange(index, e.target.value)}
                                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                                  onPaste={handleOtpPaste}
                                />
                              </div>
                            </React.Fragment>
                          ))}
                        </div>
                        <p className={tw('dd-text-center dd-text-sm dd-text-slate-500')}>
                          {t('auth.forgotPassword.codeHintGeneric', 'Enter the verification code correctly.')}
                        </p>
                        <div className={tw('dd-flex dd-gap-3')}>
                          <button type="button" onClick={onBackToEmail} disabled={loading} ref={applyBtnReset}
                            className={tw('dd-flex dd-h-12 dd-flex-1 dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-px-4 dd-text-sm dd-font-semibold dd-text-slate-700 dd-transition-colors hover:dd-bg-slate-100 disabled:dd-cursor-not-allowed disabled:dd-opacity-50')}>
                            {isRtl ? <ArrowRight className={tw('dd-h-4 dd-w-4')} /> : <ArrowLeft className={tw('dd-h-4 dd-w-4')} />}
                            <span>{t('auth.forgotPassword.changeEmail', 'Change email')}</span>
                          </button>
                          <button type="button" onClick={onSubmitCode} disabled={logic.normalizedCodeValue.length !== normalizedCodeLength || loading} ref={applyBtnReset}
                            style={{ backgroundColor: BUTTON_BG, color: '#ffffff' }}
                            className={tw('dd-flex dd-h-12 dd-flex-[2] dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-px-4 dd-text-sm dd-font-bold dd-transition-colors active:dd-scale-[0.98] hover:dd-bg-blue-700 disabled:dd-cursor-not-allowed disabled:dd-opacity-70')}>
                            {loading ? (
                              <>
                                <Loader2 className={tw('dd-h-5 dd-w-5 dd-animate-spin')} />
                                <span>{t('auth.loading.processing', 'Processing...')}</span>
                              </>
                            ) : (
                              <>
                                <span>{t('auth.forgotPassword.verifyCode', 'Verify code')}</span>
                                {isRtl ? <ArrowLeft className={tw('dd-h-5 dd-w-5')} /> : <ArrowRight className={tw('dd-h-5 dd-w-5')} />}
                              </>
                            )}
                          </button>
                        </div>
                        <div className={tw('dd-pt-2 dd-text-center dd-text-sm dd-text-slate-500')}>
                          <span>{t('auth.forgotPassword.resend.prompt', 'Didn\'t receive the code?')}</span>
                          {' '}
                          {countdown > 0 ? (
                            <span className={tw('dd-font-semibold dd-text-blue-600')}>{t('auth.forgotPassword.resendIn', 'Resend in {seconds}s').replace('{seconds}', String(countdown))}</span>
                          ) : (
                            <button type="button" onClick={handleResendClick} disabled={loading} ref={applyBtnReset} style={{ color: ACCENT }}
                              className={tw('dd-inline-flex dd-items-center dd-gap-1 dd-font-semibold dd-transition-colors hover:dd-underline disabled:dd-cursor-not-allowed disabled:dd-opacity-50')}>
                              <RefreshCcw className={tw('dd-h-4 dd-w-4')} />
                              <span>{t('auth.forgotPassword.resendCode', 'Resend code')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {step === 'reset' && (
                    <motion.div key="reset" custom={1} variants={slideVariants} initial="enter" animate="center" exit="exit" className={tw('dd-space-y-6')}>
                      <motion.div animate={pulseAnimation} className={tw('dd-mx-auto dd-flex dd-h-20 dd-w-20 dd-items-center dd-justify-center dd-rounded-2xl dd-bg-gradient-to-br dd-from-violet-500 dd-to-indigo-500 dd-shadow-lg dd-shadow-violet-500/20')}>
                        <Lock className={tw('dd-h-10 dd-w-10 dd-text-white')} />
                      </motion.div>
                      <div className={tw('dd-space-y-3 dd-text-center')}>
                        <h2 className={tw('dd-text-2xl dd-font-bold dd-text-slate-900')}>{t('auth.forgotPassword.resetTitle', 'Set new password')}</h2>
                        <p className={tw('dd-text-sm dd-leading-7 dd-text-slate-500')}>{t('auth.forgotPassword.resetSubtitle', 'Your new password must be different from previously used passwords.')}</p>
                      </div>
                      <div className={tw('dd-space-y-4 dd-pt-2')}>
                        <div className={tw('dd-relative dd-group')}>
                          <Lock className={tw(`dd-absolute dd-top-1/2 dd-h-5 dd-w-5 -dd-translate-y-1/2 dd-text-slate-400 group-focus-within:dd-text-blue-600 dd-transition-colors ${isRtl ? 'right-4' : 'left-4'}`)} />
                          <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => wrappedOnPasswordChange(e.target.value)}
                            placeholder={t('common.password', 'Password')} autoComplete="new-password" dir="ltr" style={inputResetStyle}
                            className={tw(`dd-h-14 dd-w-full dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-text-base dd-text-slate-900 dd-font-medium dd-placeholder:text-slate-400 focus:dd-border-blue-500 focus:dd-bg-white focus:dd-outline-none focus:dd-shadow-[0_0_0_4px_rgba(59,130,246,0.08)] dd-transition-all ${isRtl ? 'pr-12 pl-12 text-right' : 'pl-12 pr-12 text-left'}`)} />
                          <button type="button" onClick={() => setShowPassword((v) => !v)} ref={applyBtnReset} style={{ color: ACCENT }}
                            className={tw(`dd-absolute dd-top-1/2 -dd-translate-y-1/2 dd-transition-colors hover:dd-text-blue-700 ${isRtl ? 'left-4' : 'right-4'}`)}>
                            {showPassword ? <EyeOff className={tw('dd-h-5 dd-w-5')} /> : <Eye className={tw('dd-h-5 dd-w-5')} />}
                          </button>
                        </div>
                        <div className={tw('dd-relative dd-group')}>
                          <KeyRound className={tw(`dd-absolute dd-top-1/2 dd-h-5 dd-w-5 -dd-translate-y-1/2 dd-text-slate-400 group-focus-within:dd-text-blue-600 dd-transition-colors ${isRtl ? 'right-4' : 'left-4'}`)} />
                          <input type={showConfirmPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => wrappedOnConfirmPasswordChange(e.target.value)}
                            placeholder={t('auth.password.confirmLabel', 'Confirm password')} autoComplete="new-password" dir="ltr" style={inputResetStyle}
                            className={tw(`dd-h-14 dd-w-full dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-text-base dd-text-slate-900 dd-font-medium dd-placeholder:text-slate-400 focus:dd-border-blue-500 focus:dd-bg-white focus:dd-outline-none focus:dd-shadow-[0_0_0_4px_rgba(59,130,246,0.08)] dd-transition-all ${isRtl ? 'pr-12 pl-12 text-right' : 'pl-12 pr-12 text-left'}`)} />
                          <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} ref={applyBtnReset} style={{ color: ACCENT }}
                            className={tw(`dd-absolute dd-top-1/2 -dd-translate-y-1/2 dd-transition-colors hover:dd-text-blue-700 ${isRtl ? 'left-4' : 'right-4'}`)}>
                            {showConfirmPassword ? <EyeOff className={tw('dd-h-5 dd-w-5')} /> : <Eye className={tw('dd-h-5 dd-w-5')} />}
                          </button>
                        </div>
                        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={tw('dd-space-y-3 dd-rounded-2xl dd-bg-slate-50 dd-p-4 dd-border dd-border-slate-200')}>
                          <p className={tw('dd-text-sm dd-text-slate-600')}>{passwordPolicyHint}</p>
                          <div className={tw('dd-space-y-2')}>
                            {requirements.map((item) => <PasswordRequirement key={item.key} met={item.met} text={item.label} />)}
                          </div>
                        </motion.div>
                        <div className={tw('dd-flex dd-gap-3')}>
                          <button type="button" onClick={onBackToEmail} disabled={loading} ref={applyBtnReset}
                            className={tw('dd-flex dd-h-12 dd-flex-1 dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-border dd-border-slate-200 dd-bg-slate-50 dd-px-4 dd-text-sm dd-font-semibold dd-text-slate-700 dd-transition-colors hover:dd-bg-slate-100 disabled:dd-cursor-not-allowed disabled:dd-opacity-50')}>
                            {isRtl ? <ArrowRight className={tw('dd-h-4 dd-w-4')} /> : <ArrowLeft className={tw('dd-h-4 dd-w-4')} />}
                            <span>{t('common.back', 'Back')}</span>
                          </button>
                          <button type="button" onClick={handleResetSubmit} disabled={!resetReady || loading} ref={applyBtnReset}
                            style={{ backgroundColor: BUTTON_BG, color: '#ffffff' }}
                            className={tw('dd-flex dd-h-12 dd-flex-[2] dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-px-4 dd-text-sm dd-font-bold dd-transition-colors active:dd-scale-[0.98] hover:dd-bg-blue-700 disabled:dd-cursor-not-allowed disabled:dd-opacity-70')}>
                            {loading ? (
                              <>
                                <Loader2 className={tw('dd-h-5 dd-w-5 dd-animate-spin')} />
                                <span>{t('auth.loading.processing', 'Processing...')}</span>
                              </>
                            ) : (
                              <>
                                <span>{t('auth.forgotPassword.resetButton', 'Reset password')}</span>
                                {isRtl ? <ArrowLeft className={tw('dd-h-5 dd-w-5')} /> : <ArrowRight className={tw('dd-h-5 dd-w-5')} />}
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {step === 'success' && (
                    <motion.div key="success" custom={1} variants={slideVariants} initial="enter" animate="center" exit="exit" className={tw('dd-space-y-6')}>
                      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}
                        className={tw('dd-mx-auto dd-flex dd-h-24 dd-w-24 dd-items-center dd-justify-center dd-rounded-2xl dd-bg-gradient-to-br dd-from-emerald-400 dd-to-green-500 dd-shadow-lg dd-shadow-emerald-500/25')}>
                        <CheckCircle2 className={tw('dd-h-12 dd-w-12 dd-text-white')} />
                      </motion.div>
                      <div className={tw('dd-space-y-3 dd-text-center')}>
                        <h2 className={tw('dd-text-2xl dd-font-bold dd-text-slate-900')}>{t('auth.forgotPassword.title.done', 'Password changed successfully!')}</h2>
                        <p className={tw('dd-text-sm dd-leading-7 dd-text-slate-500')}>{t('auth.forgotPassword.success.reset', 'Your password has been reset successfully. You can now sign in.')}</p>
                      </div>
                      <div className={tw('dd-pt-2')}>
                        <button type="button" onClick={onClose} ref={applyBtnReset} style={{ backgroundColor: BUTTON_BG, color: '#ffffff' }}
                          className={tw('dd-flex dd-h-14 dd-w-full dd-items-center dd-justify-center dd-gap-2 dd-rounded-2xl dd-px-5 dd-text-base dd-font-bold dd-transition-colors hover:dd-bg-blue-700 active:dd-scale-[0.98]')}>
                          <span>{t('common.back_sign', 'Back to log in')}</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}