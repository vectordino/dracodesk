/**
 * useFavorites — المفضلة + إضافة/إزالة + سلة الشراء
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب المفضلة (GET /customer/favorites)
 * - إزالة عنصر (POST /customer/favorites/remove)
 * - تفريغ الكل (POST /customer/favorites/clear)
 * - إضافة للسلة (POST /customer/favorites/add_to_cart)
 * - فتح صفحة المنتج (permalink)
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { FavoriteItem } from '../types'

export type FavoritesHookResult = {
  items: FavoriteItem[]
  loading: boolean
  error: string | null
  notice: string | null
  fetched: boolean
  refresh: () => Promise<void>
  remove: (id: number) => Promise<{ ok: boolean; error?: string }>
  clear: () => Promise<{ ok: boolean; error?: string }>
  addToCart: (item: FavoriteItem) => Promise<{ ok: boolean; error?: string; redirect?: string }>
  openProduct: (item: FavoriteItem) => void
  setItems: React.Dispatch<React.SetStateAction<FavoriteItem[]>>
  setError: React.Dispatch<React.SetStateAction<string | null>>
  setNotice: React.Dispatch<React.SetStateAction<string | null>>
}

// Module-level cache — persists across component mount/unmount (tab switches)
const cache = { fetched: false, data: [] as FavoriteItem[] }

export function useFavorites(base: string, token: string): FavoritesHookResult {
  const [items, setItems] = useState<FavoriteItem[]>(cache.data)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fetchedRef = useRef(cache.fetched)

  const refresh = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError(null)
    setNotice(null)
    const res = await apiRequest<{ items?: FavoriteItem[] }>(base, token, 'dracodesk/v1/customer/favorites', {
      query: { page: 1, per_page: 100 },
    })
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const newData = res.data.items as FavoriteItem[]
      setItems(newData)
      cache.data = newData
    } else {
      setItems([])
      setError(res.ok ? 'invalid_response' : res.code)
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

  const remove = useCallback(
    async (id: number) => {
      if (loading) return { ok: false, error: 'busy' }
      setLoading(true)
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/favorites/remove', {
        method: 'POST',
        body: { item_id: id },
      })
      setLoading(false)
      if (res.ok) {
        setItems((prev) => {
          const updated = prev.filter((p) => p.id !== id)
          cache.data = updated
          return updated
        })
        return { ok: true }
      }
      setError(res.code)
      return { ok: false, error: res.code }
    },
    [base, token, loading],
  )

  const clear = useCallback(async () => {
    if (loading) return { ok: false, error: 'busy' }
    setLoading(true)
    const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/favorites/clear', {
      method: 'POST',
      body: {},
    })
    setLoading(false)
    if (res.ok) {
      setItems([])
      cache.data = []
      return { ok: true }
    }
    setError(res.code)
    return { ok: false, error: res.code }
  }, [base, token, loading])

  const addToCart = useCallback(
    async (item: FavoriteItem) => {
      setError(null)
      setNotice(null)

      const type = String(item?.type || '')
      const url = String(item?.permalink || '')
      if (type && type !== 'simple') {
        return { ok: false, redirect: url }
      }

      if (!item?.inStock || item?.purchasable === false) {
        return { ok: false, error: 'not_purchasable' }
      }

      if (loading) return { ok: false, error: 'busy' }
      setLoading(true)
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/favorites/add_to_cart', {
        method: 'POST',
        body: { item_id: item.id, qty: 1 },
      })
      setLoading(false)

      if (res.ok) {
        return { ok: true }
      }
      const err = res.code
      if (err === 'product_requires_options') {
        return { ok: false, redirect: url }
      }
      return { ok: false, error: err }
    },
    [base, token, loading],
  )

  const openProduct = useCallback((item: FavoriteItem) => {
    const url = String(item?.permalink || '')
    if (url) window.location.href = url
  }, [])

  return {
    items,
    loading,
    error,
    notice,
    fetched: fetchedRef.current,
    refresh,
    remove,
    clear,
    addToCart,
    openProduct,
    setItems,
    setError,
    setNotice,
  }
}
