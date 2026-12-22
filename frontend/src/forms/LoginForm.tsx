import React, { useState } from 'react'
import { t } from '../shared/i18n'

export default function LoginForm() {
  const [useEmail, setUseEmail] = useState(true)
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const mapLoginError = (code: any) => {
    const c = String(code || '').trim()
    if (c === 'banned') return t('auth.error.banned', 'Your account is blocked, please contact support.')
    return c || 'error'
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)
    try {
      const res = await fetch(`${(window as any).DracoDeskPro.restUrl}dracodesk/v1/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-WP-Nonce': (window as any).DracoDeskPro.nonce,
        },
        body: JSON.stringify({
          email: useEmail ? email : '',
          phone: useEmail ? '' : phone,
          password,
          remember,
          n: (window as any).DracoDeskPro.loginNonce,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setError(mapLoginError(data.error))
      } else {
        setSuccess(t('auth.login.success', 'Logged in successfully'))
        setEmail('')
        setPhone('')
        setPassword('')
      }
    } catch {
      setError('network_error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="dd-space-y-4">
      <div className="dd-flex dd-items-center dd-gap-2">
        <button type="button" onClick={() => setUseEmail(true)} className={`dd-px-3 dd-py-1 dd-rounded ${useEmail ? 'dd-bg-blue-600 dd-text-white' : 'dd-bg-gray-200'}`}>
          {t('common.email', 'Email')}
        </button>
        <button type="button" onClick={() => setUseEmail(false)} className={`dd-px-3 dd-py-1 dd-rounded ${!useEmail ? 'dd-bg-blue-600 dd-text-white' : 'dd-bg-gray-200'}`}>
          {t('common.phone', 'Phone')}
        </button>
      </div>
      {useEmail ? (
        <div>
          <label className="dd-block dd-text-sm">{t('auth.email', 'Email Address')}</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="dd-w-full dd-border dd-rounded dd-px-3 dd-py-2" />
        </div>
      ) : (
        <div>
          <label className="dd-block dd-text-sm">{t('auth.phone', 'Phone Number')}</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="dd-w-full dd-border dd-rounded dd-px-3 dd-py-2" />
        </div>
      )}
      <div>
        <label className="dd-block dd-text-sm">{t('common.password', 'Password')}</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="dd-w-full dd-border dd-rounded dd-px-3 dd-py-2" />
      </div>
      <label className="dd-inline-flex dd-items-center dd-gap-2">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span className="dd-text-sm">{t('auth.remember_me', 'Remember me')}</span>
      </label>
      {error && <div className="dd-text-red-600 dd-text-sm">{error}</div>}
      {success && <div className="dd-text-green-600 dd-text-sm">{success}</div>}
      <button disabled={loading} className="dd-bg-blue-600 dd-text-white dd-px-4 dd-py-2 dd-rounded">
        {loading ? t('common.loading', 'Loading...') : t('auth.login.button', 'Login')}
      </button>
    </form>
  )
}
