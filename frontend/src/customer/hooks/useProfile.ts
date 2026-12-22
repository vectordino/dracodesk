/**
 * useProfile — الملف الشخصي + العنوان + كلمة المرور + الصورة الرمزية + تسجيل الخروج
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب الملف الشخصي (GET /customer/profile)
 * - جلب/حفظ العنوان (GET/POST /customer/shipping)
 * - تحديث الملف الشخصي (POST /customer/profile)
 * - تغيير كلمة المرور (POST /customer/change_password)
 * - رفع الصورة الرمزية + حفظها في الملف
 * - تسجيل الخروج (POST /customer/logout)
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest, apiUpload, apiFireAndForget } from '../lib/api'
import type { CustomerProfile, WcShipping } from '../types'

export type ProfileData = {
  name: string
  email: string
  phone: string
  language: string
  avatar: string
  registered_at: string
}

export type AddressForm = {
  name: string
  phone: string
  country: string
  stateCode: string
  region: string
  city: string
  street: string
}

export type ProfileHookResult = {
  profileData: ProfileData
  setProfileData: React.Dispatch<React.SetStateAction<ProfileData>>
  addressForm: AddressForm
  setAddressForm: React.Dispatch<React.SetStateAction<AddressForm>>
  loading: boolean
  fetchProfile: () => Promise<void>
  fetchShipping: () => Promise<void>
  updateProfile: (data: Partial<{ name: string; language: string; avatar: string }>) => Promise<{ ok: boolean; error?: string; avatar?: string }>
  saveShipping: (form: AddressForm) => Promise<{ ok: boolean; error?: string }>
  changePassword: (oldPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>
  uploadAvatar: (file: File) => Promise<{ ok: boolean; url?: string; error?: string }>
  logout: () => Promise<void>
  deletionStatus: { requested: boolean; requestedAt: string | null; scheduledAt: string | null }
  requestDeletion: (password: string) => Promise<{ ok: boolean; error?: string; scheduledAt?: string }>
  cancelDeletion: () => Promise<{ ok: boolean; error?: string }>
  fetchDeletionStatus: () => Promise<void>
}

export function useProfile(base: string, token: string): ProfileHookResult {
  const cfg = (window as any).DracoDeskPro || {}
  const [profileData, setProfileData] = useState<ProfileData>({
    name: '',
    email: '',
    phone: '',
    language: String(cfg.locale || 'en'),
    avatar: '',
    registered_at: '',
  })
  const [addressForm, setAddressForm] = useState<AddressForm>({
    name: '',
    phone: '',
    country: '',
    stateCode: '',
    region: '',
    city: '',
    street: '',
  })
  const [loading, setLoading] = useState(true)
  const [deletionStatus, setDeletionStatus] = useState<{ requested: boolean; requestedAt: string | null; scheduledAt: string | null }>({
    requested: false,
    requestedAt: null,
    scheduledAt: null,
  })
  const initializedRef = useRef(false)

  const fetchProfile = useCallback(async () => {
    const res = await apiRequest<CustomerProfile>(base, token, 'dracodesk/v1/customer/profile')
    if (res.ok && res.data) {
      const data = res.data
      setProfileData({
        name: String(data.name || ''),
        email: data.email ? String(data.email) : '',
        phone: data.phone ? String(data.phone) : '',
        language: String(data.language || 'en'),
        avatar: data.avatar ? String(data.avatar) : '',
        registered_at: data.registered_at ? String(data.registered_at) : '',
      })
    }
    setLoading(false)
  }, [base, token])

  const fetchShipping = useCallback(async () => {
    const res = await apiRequest<{ shipping?: WcShipping }>(base, token, 'dracodesk/v1/customer/shipping')
    if (res.ok && res.data && res.data.shipping) {
      const s = res.data.shipping
      const fullName = String(`${String(s.first_name || '').trim()} ${String(s.last_name || '').trim()}`).trim()
      const countryCode = String(s.country || '')
      const stateCode = String(s.state || '')
      setAddressForm((prev) => ({
        ...prev,
        name: fullName,
        country: countryCode,
        stateCode: stateCode,
        region: stateCode,
        city: String(s.city || ''),
        street: String(s.address_1 || ''),
      }))
    }
  }, [base, token])

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true
    fetchProfile()
    fetchShipping()
  }, [fetchProfile, fetchShipping])

  const updateProfile = useCallback(
    async (data: Partial<{ name: string; language: string; avatar: string }>) => {
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/profile', {
        method: 'POST',
        body: data,
      })
      if (res.ok) {
        const serverAvatar = res.raw?.data?.avatar ? String(res.raw.data.avatar) : ''
        if (serverAvatar) {
          setProfileData((prev) => ({ ...prev, avatar: serverAvatar }))
        }
        return { ok: true, avatar: serverAvatar }
      }
      return { ok: false, error: res.code }
    },
    [base, token],
  )

  const saveShipping = useCallback(
    async (form: AddressForm) => {
      const parts = String(form.name || '').trim().split(/\s+/).filter(Boolean)
      const shipping: WcShipping = {
        first_name: parts[0] || '',
        last_name: parts.length > 1 ? parts.slice(1).join(' ') : '',
        company: '',
        address_1: String(form.street || '').trim(),
        address_2: '',
        city: String(form.city || '').trim(),
        state: String(form.stateCode || form.region || '').trim(),
        postcode: '',
        country: String(form.country || '').trim(),
      }
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/shipping', {
        method: 'POST',
        body: { shipping },
      })
      if (res.ok) {
        await fetchShipping()
        return { ok: true }
      }
      return { ok: false, error: res.code }
    },
    [base, token, fetchShipping],
  )

  const changePassword = useCallback(
    async (oldPassword: string, newPassword: string) => {
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/change_password', {
        method: 'POST',
        body: { old_password: oldPassword, new_password: newPassword },
      })
      if (res.ok) {
        // The server re-issues the WordPress cookie after syncing wp_users, so
        // the REST nonce changed. Refresh it in the live runtime object so the
        // next admin/nonce-dependent call is not rejected.
        try {
          const fresh = res.data?.nonce || res.raw?.data?.nonce
          const w = window as any
          const live = (w.DracoDeskPro && typeof w.DracoDeskPro === 'object') ? w.DracoDeskPro : null
          if (live && typeof fresh === 'string' && fresh !== '') {
            live.nonce = fresh
          } else {
            const r = await fetch(`${base}dracodesk/v1/nonce`, { credentials: 'include', cache: 'no-store' })
            const j = await r.json().catch(() => null)
            if (live && j && j.success && typeof j.nonce === 'string') live.nonce = j.nonce
          }
        } catch {
          /* nonce refresh is best-effort */
        }
        return { ok: true }
      }
      return { ok: false, error: res.code }
    },
    [base, token],
  )

  const uploadAvatar = useCallback(
    async (file: File) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp']
      const maxSize = 2 * 1024 * 1024
      if (!allowed.includes(file.type)) {
        return { ok: false, error: 'invalid_type' }
      }
      if (file.size > maxSize) {
        return { ok: false, error: 'too_large' }
      }

      const fd = new FormData()
      fd.append('file', file)
      const res = await apiUpload(base, token, 'dracodesk/v1/customer/upload_attachment', fd, {
        query: { purpose: 'avatar' },
      })

      if (res.ok && res.raw && Array.isArray(res.raw.attachments) && res.raw.attachments[0]) {
        const url = String(res.raw.attachments[0].url || '')
        if (url) return { ok: true, url }
      }
      return { ok: false, error: res.ok ? 'upload_failed' : (res.code || 'upload_failed') }
    },
    [base, token],
  )

  const logout = useCallback(async () => {
    await apiFireAndForget(base, token, 'dracodesk/v1/customer/logout', { method: 'POST' })
    localStorage.removeItem('dracodesk_token')
    localStorage.removeItem('dracodesk_google_auth')
    window.location.reload()
  }, [base, token])

  const fetchDeletionStatus = useCallback(async () => {
    const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/deletion-status')
    if (res.ok && res.data) {
      setDeletionStatus({
        requested: !!res.data.requested,
        requestedAt: res.data.requested_at ? String(res.data.requested_at) : null,
        scheduledAt: res.data.scheduled_at ? String(res.data.scheduled_at) : null,
      })
    }
  }, [base, token])

  const requestDeletion = useCallback(
    async (password: string) => {
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/request-deletion', {
        method: 'POST',
        body: { password },
      })
      if (res.ok) {
        const scheduledAt = res.raw?.scheduled_at ? String(res.raw.scheduled_at) : undefined
        setDeletionStatus((p) => ({ ...p, requested: true, requestedAt: null, scheduledAt: scheduledAt || p.scheduledAt }))
        return { ok: true, scheduledAt }
      }
      return { ok: false, error: res.code }
    },
    [base, token],
  )

  const cancelDeletion = useCallback(async () => {
    const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/cancel-deletion', {
      method: 'POST',
    })
    if (res.ok) {
      setDeletionStatus({ requested: false, requestedAt: null, scheduledAt: null })
      return { ok: true }
    }
    return { ok: false, error: res.code }
  }, [base, token])

  return {
    profileData,
    setProfileData,
    addressForm,
    setAddressForm,
    loading,
    fetchProfile,
    fetchShipping,
    updateProfile,
    saveShipping,
    changePassword,
    uploadAvatar,
    logout,
    deletionStatus,
    requestDeletion,
    cancelDeletion,
    fetchDeletionStatus,
  }
}