import type { ExportTable, PrintSection } from './exportBridge'

/**
 * Stats export providers — generic seam for paid extensions of the Statistics
 * page's report exports.
 *
 * The free Statistics screen owns the export buttons, permissions and the
 * report tables for the core analytics. Paid feature modules (for example the
 * loyalty chart) register a provider here to contribute their own CSV part to
 * "Download all" (ZIP) and their own section to the print/PDF document,
 * without the free screen knowing anything about those features.
 *
 * The registry lives on globalThis so every lazily-loaded chunk and every
 * separately built add-on bundle shares the same store.
 */

export type StatsExportContext = {
  /** Raw `/admin/stats` payload already loaded by the free screen. */
  stats: any
  /** Raw period token used in file names (e.g. this_month / custom). */
  period: string
  interval: string
  isAllTimeMonthly: boolean
  isAllTimeYearly: boolean
  uiDateLocale: string
  /** Generic date label formatter used by the core CSV tables. */
  formatCsvDate: (row: any) => string
}

export type StatsExportProvider = {
  id: string
  getCsvParts: (ctx: StatsExportContext) => Array<{ report: string; table: ExportTable }>
  getPrintSections: (ctx: StatsExportContext) => PrintSection[]
}

type Store = {
  providers: Map<string, StatsExportProvider>
  version: number
}

const STORE_KEY = '__dracodeskStatsExportStore'

function resolveStore(): Store {
  const scope = globalThis as unknown as Record<string, unknown>
  const existing = scope[STORE_KEY] as Store | undefined
  if (existing && existing.providers instanceof Map) {
    return existing
  }
  const created: Store = { providers: new Map<string, StatsExportProvider>(), version: 0 }
  scope[STORE_KEY] = created
  return created
}

const store = resolveStore()

function cleanId(value: string): string {
  return String(value || '').trim()
}

export function registerStatsExportProvider(provider: unknown): boolean {
  if (!provider || typeof provider !== 'object') return false
  const candidate = provider as Partial<StatsExportProvider>
  const id = cleanId(String(candidate.id || ''))
  if (!id || typeof candidate.getCsvParts !== 'function' || typeof candidate.getPrintSections !== 'function') {
    return false
  }
  store.providers.set(id, candidate as StatsExportProvider)
  store.version += 1
  return true
}

export function unregisterStatsExportProvider(id: string): boolean {
  const key = cleanId(id)
  if (!key) return false
  const removed = store.providers.delete(key)
  if (removed) store.version += 1
  return removed
}

export function getStatsExportProviders(): StatsExportProvider[] {
  return Array.from(store.providers.values())
}

export function hasStatsExportProvider(id: string): boolean {
  const key = cleanId(id)
  return key !== '' && store.providers.has(key)
}

export function attachStatsExportProviders(bridge: Record<string, unknown>): void {
  const target = bridge && typeof bridge === 'object' ? bridge : {}
  target.registerStatsExportProvider = registerStatsExportProvider
  target.unregisterStatsExportProvider = unregisterStatsExportProvider
  target.getStatsExportProviders = getStatsExportProviders
  target.hasStatsExportProvider = hasStatsExportProvider
  target.__dracodeskStatsExportProviders = true
  target.__dracodeskStatsExportStore = store
}

if (typeof window !== 'undefined') {
  const cfg = (window as unknown as { DracoDeskPro?: Record<string, unknown> }).DracoDeskPro
  const bridge = cfg && typeof cfg === 'object' ? cfg : {}
  ;(window as unknown as Record<string, unknown>).DracoDeskPro = bridge
  attachStatsExportProviders(bridge)
}
