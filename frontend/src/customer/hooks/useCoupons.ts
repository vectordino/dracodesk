/**
 * useCoupons — كوبونات العميل المتاحة
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب كوبونات العميل (GET /customer/coupons)
 * - دعم تنسيقات الاستجابة المختلفة (data array أو data.items)
 * - ترتيب الكوبونات من الأحدث للأقدم
 * - نسخ كود الكوبون للحافظة
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import { sortCouponsNewestFirst } from '../lib/utils'
import type { Coupon } from '../types'

export type CouponsHookResult = {
  coupons: Coupon[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  copyCode: (code: string) => Promise<boolean>
  setCoupons: React.Dispatch<React.SetStateAction<Coupon[]>>
}

// Module-level cache — persists across component mount/unmount (tab switches)
const cache = { fetched: false, data: [] as Coupon[] }

export function useCoupons(base: string, token: string): CouponsHookResult {
  const [coupons, setCoupons] = useState<Coupon[]>(cache.data)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fetchedRef = useRef(cache.fetched)

  const refresh = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/coupons')

    if (res.ok) {
      const dataArray = Array.isArray(res.data)
        ? (res.data as Coupon[])
        : res.data && Array.isArray(res.data.items)
          ? (res.data.items as Coupon[])
          : null
      if (dataArray) {
        const sorted = sortCouponsNewestFirst(dataArray)
        setCoupons(sorted)
        cache.data = sorted
      } else {
        setCoupons([])
        setError('invalid_response')
        cache.data = []
      }
    } else {
      setCoupons([])
      setError(res.code)
      cache.data = []
    }
    fetchedRef.current = true
    cache.fetched = true
    setLoading(false)
  }, [base, token, loading])

  useEffect(() => {
    if (!fetchedRef.current && !loading) {
      refresh()
    }
  }, [fetchedRef, loading, refresh])

  const copyCode = useCallback(async (code: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(String(code || ''))
      return true
    } catch {
      return false
    }
  }, [])

  return { coupons, loading, error, refresh, copyCode, setCoupons }
}
