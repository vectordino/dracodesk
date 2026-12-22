/**
 * useLoyalty — نقاط الولاء + المعاملات + الكوبونات + الاستبدال
 *
 * المنطق المشترك لكل قوالب لوحة العميل:
 * - جلب رصيد النقاط + المعاملات (GET /customer/loyalty)
 * - جلب كوبونات الولاء (GET /customer/loyalty/coupons)
 * - استبدال النقاط بكوبون (POST /customer/loyalty/redeem)
 * - تحميل المزيد من المعاملات (pagination)
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { LoyaltyCoupon, LoyaltyTxn } from '../types'

export type LoyaltyHookResult = {
  balance: number
  lifetimeEarned: number
  redeemPointsPerCurrency: number
  redeemMinPoints: number
  currencySymbol: string
  transactions: LoyaltyTxn[]
  coupons: LoyaltyCoupon[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  redeem: (points: number) => Promise<{ ok: boolean; error?: string; coupon?: LoyaltyCoupon }>
  loadMoreTransactions: (page: number, perPage?: number) => Promise<{ items: LoyaltyTxn[]; total: number; error?: string }>
}

// Module-level cache — persists across component mount/unmount (tab switches).
// It is keyed by the session token: the customer app can tear a session down and
// sign another customer in without a full page reload, and an unscoped cache would
// then show the previous account's balance, coupons and transactions.
const cache = {
  token: '',
  fetched: false,
  balance: 0,
  lifetimeEarned: 0,
  redeemPointsPerCurrency: 10,
  redeemMinPoints: 1,
  currencySymbol: '',
  transactions: [] as LoyaltyTxn[],
  coupons: [] as LoyaltyCoupon[],
}

export function useLoyalty(base: string, token: string): LoyaltyHookResult {
  const cacheHit = token !== '' && cache.token === token
  const [balance, setBalance] = useState(cacheHit ? cache.balance : 0)
  const [lifetimeEarned, setLifetimeEarned] = useState(cacheHit ? cache.lifetimeEarned : 0)
  const [redeemPointsPerCurrency, setRedeemPointsPerCurrency] = useState(cacheHit ? cache.redeemPointsPerCurrency : 10)
  const [redeemMinPoints, setRedeemMinPoints] = useState(cacheHit ? cache.redeemMinPoints : 1)
  const [currencySymbol, setCurrencySymbol] = useState(cacheHit ? cache.currencySymbol : '')
  const [transactions, setTransactions] = useState<LoyaltyTxn[]>(cacheHit ? cache.transactions : [])
  const [coupons, setCoupons] = useState<LoyaltyCoupon[]>(cacheHit ? cache.coupons : [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fetchedRef = useRef(cacheHit && cache.fetched)
  // Latest token, available to an in-flight refresh after the prop changed.
  const tokenRef = useRef(token)
  tokenRef.current = token

  const refresh = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError(null)

    const [r1, r2] = await Promise.all([
      apiRequest<any>(base, token, 'dracodesk/v1/customer/loyalty', {
        query: { page: 1, per_page: 20 },
      }),
      apiRequest<{ items?: LoyaltyCoupon[] }>(base, token, 'dracodesk/v1/customer/loyalty/coupons', {
        query: { page: 1, per_page: 50 },
      }),
    ])

    // The response belongs to the session that asked for it. After an account
    // switch it must never overwrite the new customer's state or cache.
    if (tokenRef.current !== token) {
      setLoading(false)
      return
    }

    if (r1.ok && r1.data) {
      const b = Number(r1.data.balance || 0)
      const le = Number(r1.data.lifetime_earned || 0)
      const rpc = Math.max(1, parseInt(String(r1.data.redeem_points_per_currency || 10), 10) || 10)
      const mp = Math.max(1, parseInt(String(r1.data.redeem_min_points || 1), 10) || 1)
      const cs = String(r1.data.currency_symbol || '')
      const items = r1.data.transactions && r1.data.transactions.items ? r1.data.transactions.items : []
      const txns = Array.isArray(items) ? (items as LoyaltyTxn[]) : []

      setBalance(b)
      setLifetimeEarned(le)
      setRedeemPointsPerCurrency(rpc)
      setRedeemMinPoints(mp)
      setCurrencySymbol(cs)
      setTransactions(txns)

      cache.balance = b
      cache.lifetimeEarned = le
      cache.redeemPointsPerCurrency = rpc
      cache.redeemMinPoints = mp
      cache.currencySymbol = cs
      cache.transactions = txns
      cache.token = token
      cache.fetched = true
    } else {
      setError(r1.ok ? 'invalid_response' : r1.code)
    }

    if (r2.ok && r2.data && Array.isArray(r2.data.items)) {
      const c = r2.data.items as LoyaltyCoupon[]
      setCoupons(c)
      cache.coupons = c
    } else {
      setCoupons([])
      cache.coupons = []
    }

    fetchedRef.current = true
    setLoading(false)
  }, [base, token, loading])

  // If this component is already mounted with a different session (login switch
  // without a reload), never keep showing the previous account's numbers.
  useEffect(() => {
    if (token !== '' && cache.token !== '' && cache.token !== token) {
      setBalance(0)
      setLifetimeEarned(0)
      setTransactions([])
      setCoupons([])
      setLoading(false)
      fetchedRef.current = false
      cache.fetched = false
    }
  }, [token])

  useEffect(() => {
    if (!fetchedRef.current && !loading) {
      refresh()
    }
  }, [fetchedRef, loading, refresh])

  const redeem = useCallback(
    async (points: number) => {
      setLoading(true)
      const res = await apiRequest<{ coupon?: LoyaltyCoupon }>(base, token, 'dracodesk/v1/customer/loyalty/redeem', {
        method: 'POST',
        body: { points },
      })
      setLoading(false)

      if (res.ok && res.data && res.data.coupon && res.data.coupon.code) {
        await refresh()
        return { ok: true, coupon: res.data.coupon }
      }
      return { ok: false, error: res.ok ? 'invalid_response' : res.code }
    },
    [base, token, refresh],
  )

  const loadMoreTransactions = useCallback(
    async (page: number, perPage: number = 20) => {
      const res = await apiRequest<any>(base, token, 'dracodesk/v1/customer/loyalty', {
        query: { page, per_page: perPage },
      })
      if (res.ok && res.data && res.data.transactions) {
        const items = Array.isArray(res.data.transactions.items) ? (res.data.transactions.items as LoyaltyTxn[]) : []
        const total = typeof res.data.transactions.total === 'number' ? Number(res.data.transactions.total) : items.length
        return { items, total }
      }
      return { items: [], total: 0, error: res.ok ? 'invalid_response' : res.code }
    },
    [base, token],
  )

  return {
    balance,
    lifetimeEarned,
    redeemPointsPerCurrency,
    redeemMinPoints,
    currencySymbol,
    transactions,
    coupons,
    loading,
    error,
    refresh,
    redeem,
    loadMoreTransactions,
  }
}
