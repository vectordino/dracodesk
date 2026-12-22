import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  clampCodeLength,
  filterCode,
  type ForgotPasswordCodeType,
  type ForgotPasswordStep,
  STEP_ORDER,
} from './shared'
import {
  buildPasswordPolicyHint,
  buildPasswordRequirements,
  defaultPasswordPolicySettings,
  type PasswordPolicy,
  type RequirementItem,
} from '../../shared/passwordPolicy'

// مُدخلات الـ Hook — كلها قيم محضة (لا JSX، لا عناصر تصميم)
export type ForgotPasswordLogicInput = {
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
  passwordPolicy?: PasswordPolicy
  passwordCustomMinLength?: number
  passwordRequireNumbers?: number
  passwordRequireLetters?: number
  passwordRequireSymbols?: number
  passwordRequireMixedCase?: number
  onCodeValueChange: (value: string) => void
  onResendCode: () => void
}

// مُخرجات الـ Hook — بيانات + حالة + دوال فقط (لا JSX)
export type ForgotPasswordLogicOutput = {
  // حالة محلية للواجهة (يستخدمها التصميم)
  showPassword: boolean
  setShowPassword: (value: boolean | ((prev: boolean) => boolean)) => void
  showConfirmPassword: boolean
  setShowConfirmPassword: (value: boolean | ((prev: boolean) => boolean)) => void
  countdown: number
  focusedOtpIndex: number
  setFocusedOtpIndex: (index: number) => void

  // مراجع DOM (يستخدمها التصميم لربط الـ inputs)
  emailRef: React.MutableRefObject<HTMLInputElement | null>
  otpRefs: React.MutableRefObject<(HTMLInputElement | null)[]>

  // قيم مشتقّة للعرض
  normalizedCodeValue: string
  codeChars: string[]
  midpoint: number
  normalizedCodeLength: number
  normalizedCodeType: ForgotPasswordCodeType
  activeStepIndex: number

  // متطلبات كلمة المرور
  requirements: RequirementItem[]
  passwordPolicyHint: string
  baseRequirementsMet: boolean
  resetReady: boolean

  // دوال التحكم في OTP
  focusOtpCell: (index: number) => void
  handleOtpCellChange: (index: number, value: string) => void
  handleOtpKeyDown: (index: number, e: React.KeyboardEvent<HTMLInputElement>) => void
  handleOtpPaste: (e: React.ClipboardEvent<HTMLInputElement>) => void
  handleResendClick: () => void
}

/**
 * useForgotPasswordLogic — العقل المشترك لنافذة "نسيت كلمة المرور".
 *
 * يحتوي على كل المنطق النقي:
 *  - معالجة إدخال رمز التحقق (OTP): فلترة، تنقّل، لصق، Backspace
 *  - حساب متطلبات كلمة المرور حسب السياسة (simple/medium/strong/custom)
 *  - تلميح سياسة كلمة المرور
 *  - العدّ التنازلي لإعادة إرسال الرمز
 *  - تأثيرات التركيز عند فتح النافذة / تغيير الخطوة
 *
 * لا يحتوي على أي JSX أو Tailwind. حسابات كلمة المرور مفوَّضة إلى
 * shared/passwordPolicy (المصدر الوحيد للحقيقة في الواجهة).
 */
export function useForgotPasswordLogic(input: ForgotPasswordLogicInput): ForgotPasswordLogicOutput {
  const {
    open,
    loading,
    step,
    email: _email,
    codeValue,
    codeLength,
    codeType,
    password,
    confirmPassword,
    notice,
    passwordPolicy = 'medium',
    passwordCustomMinLength,
    passwordRequireNumbers = 0,
    passwordRequireLetters = 0,
    passwordRequireSymbols = 0,
    passwordRequireMixedCase = 0,
    onCodeValueChange,
    onResendCode,
  } = input

  const emailRef = useRef<HTMLInputElement | null>(null)
  const otpRefs = useRef<(HTMLInputElement | null)[]>([])
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [focusedOtpIndex, setFocusedOtpIndex] = useState(-1)

  const normalizedCodeLength = clampCodeLength(codeLength)
  const normalizedCodeType: ForgotPasswordCodeType = codeType || 'numeric'

  const normalizedCodeValue = useMemo(
    () => filterCode(codeValue, normalizedCodeType).slice(0, normalizedCodeLength),
    [normalizedCodeLength, normalizedCodeType, codeValue],
  )
  const codeRef = useRef(normalizedCodeValue)
  codeRef.current = normalizedCodeValue

  const codeChars = useMemo(() => {
    const chars = normalizedCodeValue.split('')
    while (chars.length < normalizedCodeLength) chars.push('')
    return chars
  }, [normalizedCodeValue, normalizedCodeLength])

  const midpoint = Math.floor(normalizedCodeLength / 2)

  const focusOtpCell = useCallback((index: number) => {
    window.setTimeout(() => {
      const el = otpRefs.current[index]
      if (el) {
        el.focus()
        el.select()
      }
    }, 0)
  }, [])

  const handleOtpCellChange = useCallback(
    (index: number, value: string) => {
      const filtered = filterCode(value, normalizedCodeType)
      if (!filtered) {
        // Some mobile keyboards report a deletion as an empty input event
        // instead of a Backspace keydown. Treat it the same way.
        const chars = codeRef.current.split('')
        if (index < chars.length) {
          chars.splice(index, 1)
          const next = chars.join('')
          codeRef.current = next
          onCodeValueChange(next)
          focusOtpCell(Math.min(index, normalizedCodeLength - 1))
        } else if (chars.length > 0) {
          chars.pop()
          const next = chars.join('')
          codeRef.current = next
          onCodeValueChange(next)
          focusOtpCell(Math.min(chars.length, normalizedCodeLength - 1))
        }
        return
      }
      const chars = codeRef.current.split('')
      // A cell can be clicked beyond the current value; append there instead of
      // padding with empty entries (padding would collapse when re-joined).
      const at = Math.min(Math.max(0, index), chars.length)
      chars[at] = filtered[0]
      const newValue = chars.join('').slice(0, normalizedCodeLength)
      codeRef.current = newValue
      onCodeValueChange(newValue)
      if (at < normalizedCodeLength - 1) focusOtpCell(at + 1)
    },
    [normalizedCodeLength, normalizedCodeType, focusOtpCell, onCodeValueChange],
  )

  const handleOtpKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Backspace') {
        e.preventDefault()
        const chars = codeRef.current.split('')
        if (index < chars.length) {
          // Remove the digit in this cell; the remaining digits stay contiguous.
          chars.splice(index, 1)
          const newValue = chars.join('')
          codeRef.current = newValue
          onCodeValueChange(newValue)
          focusOtpCell(Math.min(index, normalizedCodeLength - 1))
        } else if (chars.length > 0) {
          // Backspace on an empty cell: remove the last digit and focus the
          // cell that just became empty (works even when the user clicked a
          // cell far to the right).
          chars.pop()
          const newValue = chars.join('')
          codeRef.current = newValue
          onCodeValueChange(newValue)
          focusOtpCell(Math.min(chars.length, normalizedCodeLength - 1))
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (index > 0) focusOtpCell(index - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (index < normalizedCodeLength - 1) focusOtpCell(index + 1)
      }
    },
    [normalizedCodeLength, focusOtpCell, onCodeValueChange],
  )

  const handleOtpPaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault()
      const pasted = filterCode(e.clipboardData.getData('text'), normalizedCodeType).slice(0, normalizedCodeLength)
      if (pasted) {
        codeRef.current = pasted
        onCodeValueChange(pasted)
        focusOtpCell(Math.min(pasted.length, normalizedCodeLength - 1))
      }
    },
    [normalizedCodeLength, normalizedCodeType, focusOtpCell, onCodeValueChange],
  )

  // إعادة الضبط عند الإغلاق + التركيز التلقائي عند فتح الخطوة
  useEffect(() => {
    if (!open) {
      setShowPassword(false)
      setShowConfirmPassword(false)
      setCountdown(0)
      setFocusedOtpIndex(-1)
      return
    }
    if (step === 'email') {
      window.setTimeout(() => emailRef.current?.focus(), 30)
    }
    if (step === 'code') {
      window.setTimeout(() => focusOtpCell(0), 60)
      if (notice) setCountdown((value) => (value > 0 ? value : 60))
    }
  }, [focusOtpCell, notice, open, step])

  // العدّ التنازلي لإعادة الإرسال
  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setTimeout(() => setCountdown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  // إعدادات سياسة كلمة المرور (مجمّعة من المدخلات)
  const passwordSettings = useMemo(
    () =>
      defaultPasswordPolicySettings({
        policy: passwordPolicy,
        customMinLength: passwordCustomMinLength,
        requireNumbers: !!passwordRequireNumbers,
        requireLetters: !!passwordRequireLetters,
        requireSymbols: !!passwordRequireSymbols,
        requireMixedCase: !!passwordRequireMixedCase,
      }),
    [passwordPolicy, passwordCustomMinLength, passwordRequireNumbers, passwordRequireLetters, passwordRequireSymbols, passwordRequireMixedCase],
  )

  // متطلبات كلمة المرور حسب السياسة (مع شرط تطابق كلمتي المرور)
  const requirements = useMemo<RequirementItem[]>(
    () => buildPasswordRequirements(password, confirmPassword, passwordSettings, { includeMatch: true }),
    [password, confirmPassword, passwordSettings],
  )

  // تلميح سياسة كلمة المرور
  const passwordPolicyHint = useMemo(() => buildPasswordPolicyHint(passwordSettings), [passwordSettings])

  const baseRequirementsMet = requirements.filter((item) => item.key !== 'match').every((item) => item.met)
  const resetReady = baseRequirementsMet && password.length > 0 && confirmPassword.length > 0 && password === confirmPassword

  const activeStepIndex = Math.max(0, STEP_ORDER.indexOf(step))

  const handleResendClick = useCallback(() => {
    if (loading || countdown > 0) return
    setCountdown(60)
    onResendCode()
  }, [loading, countdown, onResendCode])

  return {
    showPassword,
    setShowPassword,
    showConfirmPassword,
    setShowConfirmPassword,
    countdown,
    focusedOtpIndex,
    setFocusedOtpIndex,
    emailRef,
    otpRefs,
    normalizedCodeValue,
    codeChars,
    midpoint,
    normalizedCodeLength,
    normalizedCodeType,
    activeStepIndex,
    requirements,
    passwordPolicyHint,
    baseRequirementsMet,
    resetReady,
    focusOtpCell,
    handleOtpCellChange,
    handleOtpKeyDown,
    handleOtpPaste,
    handleResendClick,
  }
}