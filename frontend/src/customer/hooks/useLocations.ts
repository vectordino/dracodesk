/**
 * useLocations — الدول والولايات/المناطق من WooCommerce
 *
 * يجلب فقط الدول المسموح بها في المتجر (Allowed Countries) من إعدادات WooCommerce،
 * وعند اختيار دولة يجلب الولايات/المناطق المدعومة لها.
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX).
 */

import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { CountryOption, StateOption } from '../types'

export type LocationsHookResult = {
  countries: CountryOption[]
  states: StateOption[]
  hasStates: boolean
  loadingCountries: boolean
  loadingStates: boolean
  error: string | null
  loadStates: (countryCode: string) => Promise<void>
}

export function useLocations(base: string, token: string): LocationsHookResult {
  const [countries, setCountries] = useState<CountryOption[]>([])
  const [states, setStates] = useState<StateOption[]>([])
  const [hasStates, setHasStates] = useState(false)
  const [loadingCountries, setLoadingCountries] = useState(false)
  const [loadingStates, setLoadingStates] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadCountries = useCallback(async () => {
    setLoadingCountries(true)
    setError(null)
    const res = await apiRequest<{ countries?: Record<string, string> }>(base, token, 'dracodesk/v1/customer/locations')
    setLoadingCountries(false)
    if (res.ok && res.data && res.data.countries) {
      const list: CountryOption[] = Object.entries(res.data.countries).map(([code, name]) => ({
        code,
        name: String(name),
      }))
      setCountries(list)
    } else {
      setError(res.ok ? 'no_countries' : res.code)
    }
  }, [base, token])

  const loadStates = useCallback(
    async (countryCode: string) => {
      const cc = String(countryCode || '').trim()
      if (!cc) {
        setStates([])
        setHasStates(false)
        return
      }
      setLoadingStates(true)
      setError(null)
      const res = await apiRequest<{ states?: StateOption[]; has_states?: boolean }>(
        base,
        token,
        'dracodesk/v1/customer/locations',
        { query: { country: cc } },
      )
      setLoadingStates(false)
      if (res.ok && res.data) {
        const st = Array.isArray(res.data.states) ? res.data.states : []
        setStates(st)
        setHasStates(res.data.has_states === true)
      } else {
        setStates([])
        setHasStates(false)
        setError(res.ok ? 'invalid_response' : res.code)
      }
    },
    [base, token],
  )

  useEffect(() => {
    loadCountries()
  }, [loadCountries])

  return {
    countries,
    states,
    hasStates,
    loadingCountries,
    loadingStates,
    error,
    loadStates,
  }
}