/**
 * useOrders — جلب طلبات العميل + تفاصيل التتبع
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب الطلبات (GET /customer/orders)
 * - إدارة الحالة (loading, error)
 * - تحديث القائمة (refresh)
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { CustomerOrder } from '../types'

export type OrdersHookResult = {
  orders: CustomerOrder[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  setOrders: React.Dispatch<React.SetStateAction<CustomerOrder[]>>
}

// Module-level cache — persists across component mount/unmount (tab switches)
const cache = { fetched: false, data: [] as CustomerOrder[] }

export function useOrders(base: string, token: string): OrdersHookResult {
  const [orders, setOrders] = useState<CustomerOrder[]>(cache.data)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fetchedRef = useRef(cache.fetched)

  const refresh = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    const res = await apiRequest<{ orders?: CustomerOrder[] }>(base, token, 'dracodesk/v1/customer/orders', {
      query: { page: 1, per_page: 20 },
    })
    if (res.ok && res.data && Array.isArray(res.data.orders)) {
      const newData = res.data.orders as CustomerOrder[]
      setOrders(newData)
      cache.data = newData
    } else {
      setOrders([])
      setError(res.ok ? 'invalid_response' : res.code)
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

  return { orders, loading, error, refresh, setOrders }
}