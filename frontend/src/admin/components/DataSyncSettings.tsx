import React, { useState, useCallback } from 'react'
import {
  RefreshCw, Users, TrendingUp, CheckCircle, AlertCircle,
  Loader2, Play, RotateCcw, Info, HelpCircle,
  Zap, Package, Calculator, Award, CheckSquare
} from 'lucide-react'
import { t, getUiDir } from '../../shared/i18n'
import { useModules } from '../../shared/ModulesContext'
import { useLoyaltyStatus } from '../context/LoyaltyStatusContext'
import { ProLockNotice } from './ProLockNotice'


type SyncStatus = 'idle' | 'running' | 'completed' | 'error'
type SyncTone = 'coral' | 'mint' | 'honey' | 'ink' | 'berry'

interface SyncResult {
  success: boolean
  processed: number
  created: number
  updated: number
  errors: number
  message?: string
}

interface SyncOperation {
  id: string
  step: number
  title: string
  description: string
  why: string
  icon: React.ElementType
  tone: SyncTone
  status: SyncStatus
  result: SyncResult | null
  progress: number
}

interface DataSyncSettingsProps {
  onToast: (message: string) => void
  onError: (message: string) => void
}

const SYNC_ORDER = ['customers', 'orders', 'orders_count', 'orders_total', 'loyalty_points']

// Translatable sync details - keys for t() function.
// Tones are Editorial Swiss × Joyful Magazine palette slots (view layer only).
const SYNC_DETAILS: Record<string, {
  step: number
  titleKey: string
  descKey: string
  whyKey: string
  icon: React.ElementType
  tone: SyncTone
}> = {
  customers: {
    step: 1,
    titleKey: 'admin.data_sync.customers.title',
    descKey: 'admin.data_sync.customers.desc',
    whyKey: 'admin.data_sync.customers.why',
    icon: Users,
    tone: 'coral'
  },
  orders: {
    step: 2,
    titleKey: 'admin.data_sync.orders.title',
    descKey: 'admin.data_sync.orders.desc',
    whyKey: 'admin.data_sync.orders.why',
    icon: Package,
    tone: 'mint'
  },
  orders_count: {
    step: 3,
    titleKey: 'admin.data_sync.orders_count.title',
    descKey: 'admin.data_sync.orders_count.desc',
    whyKey: 'admin.data_sync.orders_count.why',
    icon: Calculator,
    tone: 'honey'
  },
  orders_total: {
    step: 4,
    titleKey: 'admin.data_sync.orders_total.title',
    descKey: 'admin.data_sync.orders_total.desc',
    whyKey: 'admin.data_sync.orders_total.why',
    icon: TrendingUp,
    tone: 'ink'
  },
  loyalty_points: {
    step: 5,
    titleKey: 'admin.data_sync.loyalty.title',
    descKey: 'admin.data_sync.loyalty.desc',
    whyKey: 'admin.data_sync.loyalty.why',
    icon: Award,
    tone: 'berry'
  }
}

const WHY_Q: Record<number, string> = {
  1: 'admin.data_sync.why_first',
  2: 'admin.data_sync.why_second',
  3: 'admin.data_sync.why_third',
  4: 'admin.data_sync.why_fourth',
  5: 'admin.data_sync.why_last'
}

// Small inline glyph: flow arrow (points toward the visual "next" node).
const ArrowIcon: React.FC = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15, flex: '0 0 auto' }}>
    <path d="M4 12h16" />
    <path d="M14 6l6 6-6 6" transform="scale(-1,1) translate(-24,0)" />
  </svg>
)

const fmt = (n: number) => new Intl.NumberFormat('en-US').format(n)

const DataSyncSettings: React.FC<DataSyncSettingsProps> = ({ onToast, onError }) => {
  const base = (window as any).DracoDeskPro?.restUrl || ''
  const nonce = (window as any).DracoDeskPro?.nonce || ''
  const dir = getUiDir()

  const [operations, setOperations] = useState<SyncOperation[]>(
    SYNC_ORDER.map(id => {
      const details = SYNC_DETAILS[id]
      return {
        id,
        step: details.step,
        title: t(details.titleKey, id),
        description: t(details.descKey, id),
        why: t(details.whyKey, ''),
        icon: details.icon,
        tone: details.tone,
        status: 'idle',
        result: null,
        progress: 0
      }
    })
  )

  const [isRunningAll, setIsRunningAll] = useState(false)
  const [overallProgress, setOverallProgress] = useState(0)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [includeLoyalty, setIncludeLoyalty] = useState(true)

  const updateOperation = useCallback((id: string, updates: Partial<SyncOperation>) => {
    setOperations(prev => prev.map(op => op.id === id ? { ...op, ...updates } : op))
  }, [])

  // Loyalty gating reads the two shared stores instead of its own fetch.
  // Before: this component called dracodesk/v1/loyalty/settings, which no route
  // serves (rest/loyalty.php registers /admin/loyalty/settings, permission
  // settings.edit_loyalty, plus the public /loyalty/enabled boolean). The fetch
  // 404'd, so `loyaltyEnabled` stayed null for the life of the component and
  // every guard below was dead code:
  //   - runSync's `loyaltyEnabled === false` early return could never fire
  //   - the modal's Run button was disabled by `loyaltyEnabled === false && includeLoyalty`
  //   - nothing consulted the module lock, so a locked module surfaced as a raw 403
  // Now: isLocked('loyalty') is the authoritative gate for the 403 case
  // (admin.php:3711-3718 module_locked), and useLoyaltyStatus() supplies the
  // enabled flag from the route that actually exists (rest/loyalty.php:241).
  // null means "not resolved yet" and is treated as not runnable, so we never
  // offer a step whose outcome is a 403 or a silent processed=0.
  const { isLocked } = useModules()
  const { loyaltyEnabled } = useLoyaltyStatus()
  const loyaltyLocked = isLocked('loyalty')
  const loyaltyRunnable = !loyaltyLocked && loyaltyEnabled === true

  const runSync = useCallback(async (operationId: string, isPartOfAll: boolean = false) => {
    const operation = operations.find(op => op.id === operationId)
    if (!operation || operation.status === 'running') return

    // Guard the loyalty step against the two real failure modes the backend has:
    // locked module -> 403 module_locked (admin.php:3711-3718)
    // disabled system -> HTTP 200 with processed=0 (admin.php:3723-3734)
    // Neither is worth firing: the user gets no data either way.
    if (operationId === 'loyalty_points' && !loyaltyRunnable) {
      onError(
        loyaltyLocked
          ? t('admin.data_sync.loyalty.locked_desc', 'Cannot calculate loyalty points because the Loyalty module is locked. Activate it first, then try again.')
          : loyaltyEnabled === false
            ? t('admin.data_sync.loyalty.disabled_desc', 'Cannot calculate loyalty points because the system is disabled in loyalty points settings. Please enable it first then try again.')
            : t('admin.data_sync.loyalty.status_unknown_desc', 'Cannot run the loyalty points step because the loyalty status could not be confirmed. Try again in a moment.')
      )
      return
    }

    updateOperation(operationId, { status: 'running', progress: 0, result: null })

    // Every sync step is resumable: the backend processes a bounded batch and
    // returns { done, next_offset, total }. Looping here keeps each HTTP request
    // short enough for shared hosting, no matter how many records exist.
    const totals = { processed: 0, created: 0, updated: 0, errors: 0 }
    let offset = 0
    let totalCount = 0
    let done = false
    let batches = 0
    let lastMessage = ''

    try {
      while (!done) {
        batches++
        if (batches > 1000) break // hard stop; never spin forever

        const response = await fetch(`${base}dracodesk/v1/admin/sync/${operationId}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-WP-Nonce': nonce
          },
          body: JSON.stringify({ offset })
        })

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`)
        }

        const data = await response.json()

        if (!data.success) {
          throw new Error(data.message || t('admin.data_sync.error', 'Sync failed'))
        }

        totals.processed += Number(data.processed) || 0
        totals.created += Number(data.created) || 0
        totals.updated += Number(data.updated) || 0
        totals.errors += Number(data.errors) || 0
        if (data.total) totalCount = Number(data.total)
        if (data.message) lastMessage = String(data.message)

        const nextOffset = typeof data.next_offset === 'number'
          ? Number(data.next_offset)
          : offset + (Number(data.processed) || 0)
        done = data.done !== false
        if (nextOffset <= offset && !done) done = true
        offset = nextOffset

        const progress = totalCount > 0
          ? Math.min(99, Math.round((offset / totalCount) * 100))
          : Math.min(95, batches * 10)
        updateOperation(operationId, { status: 'running', progress })
      }

      updateOperation(operationId, {
        status: 'completed',
        progress: 100,
        result: {
          success: true,
          processed: totals.processed,
          created: totals.created,
          updated: totals.updated,
          errors: totals.errors,
          message: lastMessage
        }
      })
      if (!isPartOfAll) {
        onToast(batches > 1
          ? t('admin.data_sync.success', 'Sync completed successfully')
          : (lastMessage || t('admin.data_sync.success', 'Sync completed successfully')))
      }
    } catch (error) {
      updateOperation(operationId, {
        status: 'error',
        progress: 0,
        result: {
          success: false,
          processed: 0,
          created: 0,
          updated: 0,
          errors: 1,
          message: error instanceof Error ? error.message : t('admin.data_sync.error', 'Sync failed')
        }
      })
      if (!isPartOfAll) {
        onError(error instanceof Error ? error.message : t('admin.data_sync.error', 'Sync failed'))
      }
      throw error
    }
  }, [base, nonce, operations, updateOperation, onToast, onError, loyaltyRunnable, loyaltyLocked, loyaltyEnabled])

  // Open confirmation modal before running all
  const openRunAllConfirm = useCallback(() => {
    // use shared loyalty state; do not force-refetch old endpoint
    setIncludeLoyalty(loyaltyRunnable)
    setShowConfirmModal(true)
  }, [loyaltyRunnable])

  const runAllSyncs = useCallback(async () => {
    setShowConfirmModal(false)
    setIsRunningAll(true)
    setOverallProgress(0)

    let completedCount = 0
    let failed = false
    const stepsToRun = loyaltyRunnable && includeLoyalty
      ? SYNC_ORDER
      : SYNC_ORDER.filter(id => id !== 'loyalty_points')

    for (const operationId of stepsToRun) {
      const op = operations.find(o => o.id === operationId)
      if (op?.status === 'running') continue

      try {
        await runSync(operationId, true)
        completedCount++
        setOverallProgress(Math.round((completedCount / stepsToRun.length) * 100))
      } catch (error) {
        failed = true
        break
      }
    }

    setIsRunningAll(false)
    if (failed) {
      // The failed step already shows its own error message; do not claim that
      // "all operations completed" when the sequence stopped early.
      onError(t('admin.data_sync.error', 'Sync failed'))
    } else {
      onToast(t('admin.data_sync.all_completed', 'All sync operations completed'))
    }
  }, [operations, runSync, onToast, onError, includeLoyalty, loyaltyRunnable])

  // Reset: يُعيد الحالة لكل العمليات للبدء من جديد (للاختبار أو إعادة المحاولة)
  const resetAll = useCallback(() => {
    setOperations(prev => prev.map(op => ({
      ...op,
      status: 'idle',
      result: null,
      progress: 0
    })))
    setOverallProgress(0)
    setIsRunningAll(false)
    onToast(t('admin.data_sync.reset_done', 'Status reset - you can start again'))
  }, [onToast])

  // The loyalty step is part of SYNC_ORDER but may not be runnable: locked module,
  // disabled system, or status not yet resolved. Hide it entirely rather than
  // offering a button that can only fail or return processed=0.
  const visibleOperations = loyaltyRunnable
    ? operations
    : operations.filter(op => op.id !== 'loyalty_points')

  const completedCount = visibleOperations.filter(op => op.status === 'completed').length
  const allCompleted = completedCount === visibleOperations.length && visibleOperations.length > 0
  const overallPct = visibleOperations.length ? Math.round((completedCount / visibleOperations.length) * 100) : 0

  const totalStepsLabel = t('admin.data_sync.total_steps', '{completed}/{total} steps')
    .replace('{completed}', String(completedCount))
    .replace('{total}', String(visibleOperations.length))

  const runAllPercent = t('admin.data_sync.running_progress', 'Running... {percent}%')
    .replace('{percent}', String(overallProgress))

  return (
    <div className="dd-datasync-root" dir={dir}>
      {/* ============ Hero ============ */}
      <div className="dd-ds-hero">
        <div className="dd-ds-hero-main">
          <span className="dd-ds-eyebrow">
            <i />
            <span>{t('admin.data_sync.import_center')}</span>
          </span>
          <h2 className="dd-ds-hero-title">
            {t('admin.data_sync.import_customers_orders')}{' '}
            <em className="dd-ds-ser dd-ds-ltr">WooCommerce</em>
            <span className="dd-ds-h2dot">.</span>
          </h2>
          <p className="dd-ds-lead">{t('admin.data_sync.description')}</p>

          <div className="dd-ds-prog">
            <div className="dd-ds-prog-top">
              <b>{t('admin.data_sync.progress')}</b>
              <span className="dd-ds-prog-num dd-ds-mono">{totalStepsLabel}</span>
            </div>
            <div className="dd-ds-track">
              <i className="dd-ds-fill" style={{ width: `${overallPct}%` }} />
            </div>
          </div>

          <div className="dd-ds-hchips">
            <span className="dd-ds-hchip dd-ds-hchip--mint">
              <i className="dot" />
              {t('admin.data_sync.data_safe')}
            </span>
          </div>
        </div>
      </div>

      {/* ============ Recommended order ============ */}
      <div className="dd-ds-flowcard">
        <div className="dd-ds-flow-head">
          <span className="dd-ds-flow-ic"><Info size={15} /></span>
          <b>{t('admin.data_sync.order_guide_title')}</b>
          <small className="dd-ds-mono">{t('admin.data_sync.order_matters')}</small>
        </div>
        <div className="dd-ds-flow">
          {visibleOperations.map((op, i) => (
            <React.Fragment key={op.id}>
              {i > 0 ? <span className="dd-ds-farrow"><ArrowIcon /></span> : null}
              <span className={`dd-ds-fnode${op.tone === 'berry' ? ' dd-ds-fnode--points' : ''}`}>
                <span className="dd-ds-fno">{String(op.step).padStart(2, '0')}</span>
                {op.title}
                {op.tone === 'berry' && op.id === 'loyalty_points' ? (
                  <b className="dd-ds-fno-opt">{t('admin.data_sync.optional')}</b>
                ) : null}
              </span>
            </React.Fragment>
          ))}
        </div>
        <p className="dd-ds-flow-foot">{t('admin.data_sync.order_guide_desc')}</p>
      </div>

      {/* ============ Manual option ============ */}
      <div className="dd-ds-note dd-ds-note--zap">
        <Zap size={15} strokeWidth={1.9} />
        <p>{t('admin.data_sync.manual_option')}</p>
      </div>

      {/* ============ Actions ============ */}
      <div className="dd-ds-actions">
        <button
          type="button"
          onClick={openRunAllConfirm}
          disabled={isRunningAll || allCompleted}
          className="dd-ds-btn dd-ds-btn--coral"
        >
          {isRunningAll ? (
            <>
              <Loader2 size={15} strokeWidth={2.2} className="dd-ds-spin" />
              {runAllPercent}
            </>
          ) : allCompleted ? (
            <>
              <CheckSquare size={15} strokeWidth={2.1} />
              {t('admin.data_sync.all_done', 'All syncs completed!')}
            </>
          ) : (
            <>
              <Play size={15} strokeWidth={2.1} />
              {t('admin.data_sync.run_all_btn', 'Run All in Order')}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={resetAll}
          disabled={isRunningAll}
          className="dd-ds-btn dd-ds-btn--ghost dd-border"
        >
          <RotateCcw size={14} strokeWidth={2} />
          {t('common.reset', 'Reset')}
        </button>

        <span className="dd-ds-mini" title={t('admin.data_sync.reset_help')}>
          <HelpCircle size={13} strokeWidth={2} />
          {t('common.reset', 'Reset')} {t('admin.data_sync.keeps_synced_data')}
        </span>
      </div>

      {/* ============ Important notice ============ */}
      <div className="dd-ds-note dd-ds-note--warn">
        <AlertCircle size={15} strokeWidth={1.9} />
        <p>
          <b>{t('admin.data_sync.important_notice')}:</b> {t('admin.data_sync.dont_close')}
        </p>
      </div>

      {/* ============ Steps ============ */}
      <div className="dd-ds-steps">
        {visibleOperations.map(operation => {
          const Icon = operation.icon
          const isError = operation.status === 'error'

          return (
            <article
              key={operation.id}
              className={`dd-ds-step${operation.status === 'running' ? ' dd-ds-step--run' : ''}`}
              data-st={operation.status}
            >
              <span className="dd-ds-no">
                {String(operation.step).padStart(2, '0')}
              </span>

              <div className={`dd-ds-card${operation.status === 'running' ? ' dd-ds-card--run' : ''}${operation.status === 'completed' ? ' dd-ds-card--done' : ''}${isError ? ' dd-ds-card--err' : ''}`}>
                <div className="dd-ds-card-top">
                  <span className={`dd-ds-icon dd-ds-icon--${operation.status === 'completed' ? 'done' : operation.status === 'running' ? 'run' : isError ? 'err' : operation.tone}`}>
                    {operation.status === 'completed' ? (
                      <CheckCircle size={21} strokeWidth={1.9} />
                    ) : operation.status === 'running' ? (
                      <Loader2 size={21} strokeWidth={2} className="dd-ds-spin" />
                    ) : isError ? (
                      <AlertCircle size={21} strokeWidth={1.9} />
                    ) : (
                      <Icon size={21} strokeWidth={1.9} />
                    )}
                  </span>

                  <div className="dd-ds-card-tx">
                    <div className="dd-ds-card-line">
                      <h3>{operation.title}</h3>
                      {operation.status === 'completed' ? (
                        <span className="dd-ds-stpill dd-ds-stpill--done">
                          <CheckCircle size={10} strokeWidth={2.4} />
                          {t('common.completed')}
                        </span>
                      ) : operation.status === 'running' ? (
                        <span className="dd-ds-stpill dd-ds-stpill--run">
                          <Loader2 size={10} strokeWidth={2.4} className="dd-ds-spin" />
                          {t('admin.data_sync.running_status')}
                        </span>
                      ) : isError ? (
                        <span className="dd-ds-stpill dd-ds-stpill--err">
                          <AlertCircle size={10} strokeWidth={2.4} />
                          {t('admin.data_sync.failed')}
                        </span>
                      ) : (
                        <span className="dd-ds-stpill dd-ds-stpill--idle">{t('admin.data_sync.pending')}</span>
                      )}
                    </div>

                    <p className="dd-ds-card-desc">{operation.description}</p>

                    <span className="dd-ds-why">
                      <Zap size={12} strokeWidth={2} />
                      <span>
                        <b>{t(WHY_Q[operation.step] || 'admin.data_sync.why_first')}</b> {operation.why}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Loyalty Points Warning - Only for Step 5 */}
                {operation.id === 'loyalty_points' && loyaltyLocked && (
                  <ProLockNotice
                    compact
                    title={t('admin.data_sync.loyalty.locked_title', 'Loyalty points sync is a Pro feature')}
                  />
                )}
                {operation.id === 'loyalty_points' && (
                  <div className="dd-ds-pointswarn">
                    <AlertCircle size={14} strokeWidth={1.9} />
                    <span>
                      <b>{t('admin.data_sync.loyalty.warning_title')}</b>
                      <small>{t('admin.data_sync.loyalty.warning_desc')}</small>
                    </span>
                  </div>
                )}

                {/* Progress Bar */}
                {operation.status === 'running' && (
                  <div className="dd-ds-sbar"><i /></div>
                )}

                {/* Results */}
                {operation.result && operation.result.success && (
                  <div className="dd-ds-res">
                    <span className="dd-ds-res-vm">
                      <b className="dd-ds-num">{fmt(operation.result.processed)}</b>
                      <small>{t('admin.data_sync.processed_label')}</small>
                    </span>
                    <span className="dd-ds-res-vm dd-ds-res-vm--ok">
                      <b className="dd-ds-num">{fmt(operation.result.created)}</b>
                      <small>{t('admin.data_sync.new')}</small>
                    </span>
                    <span className="dd-ds-res-vm dd-ds-res-vm--up">
                      <b className="dd-ds-num">{fmt(operation.result.updated)}</b>
                      <small>{t('admin.data_sync.updated_label')}</small>
                    </span>
                    <span className={`dd-ds-res-vm dd-ds-res-vm--bad${operation.result.errors > 0 ? '' : ' dd-ds-res-vm--zero'}`}>
                      <b className="dd-ds-num">{fmt(operation.result.errors)}</b>
                      <small>{t('admin.data_sync.errors_label')}</small>
                    </span>
                  </div>
                )}

                {/* Error box */}
                {isError && (
                  <div className="dd-ds-err">
                    <AlertCircle size={14} strokeWidth={1.9} />
                    <span>
                      <b>{t('admin.data_sync.error')}</b>
                      <small>{operation.result?.message || t('admin.data_sync.error')}</small>
                    </span>
                  </div>
                )}

                {/* Action Button */}
                <div className="dd-ds-card-foot">
                  {operation.status === 'running' ? (
                    <button
                      type="button"
                      disabled
                      className="dd-ds-btn dd-ds-btn--ghost dd-border"
                    >
                      <Loader2 size={14} strokeWidth={2.2} className="dd-ds-spin" />
                      {t('admin.data_sync.running_status')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => runSync(operation.id)}
                      disabled={isRunningAll}
                      className={`dd-ds-btn${operation.status === 'completed' ? ' dd-ds-btn--ghost dd-border' : ' dd-ds-btn--dark'}`}
                    >
                      {operation.status === 'completed' ? (
                        <>
                          <RefreshCw size={14} strokeWidth={2} />
                          {t('admin.data_sync.run_again_btn')}
                        </>
                      ) : (
                        <>
                          <Play size={14} strokeWidth={2.1} />
                          {t('admin.data_sync.run_now')}
                        </>
                      )}
                    </button>
                  )}

                  <span className="dd-ds-dotrow dd-ds-mono">
                    <i />
                    {operation.id}
                  </span>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* ============ Footer note ============ */}
      <div className="dd-ds-foot">
        <i />
        <span>{t('admin.data_sync.no_data_deleted_during_sync')}</span>
      </div>

      {/* ============ Confirmation Modal ============ */}
      {showConfirmModal && (
        <div className="dd-ds-modal" role="dialog" aria-modal="true" aria-label={t('admin.data_sync.confirm.title')}>
          <div className="dd-ds-modal-card">
            <div className="dd-ds-modal-top">
              <span className="dd-ds-modal-ic"><Play size={26} strokeWidth={1.9} /></span>
              <h3>{t('admin.data_sync.confirm.title')}<span className="dd-ds-h2dot">.</span></h3>
              <p>{t('admin.data_sync.confirm.desc')}</p>
            </div>

            <div className="dd-ds-modal-order" aria-hidden="true">
              {visibleOperations.map((op, i) => (
                <React.Fragment key={op.id}>
                  {i > 0 ? <i /> : null}
                  <span>{op.title}</span>
                </React.Fragment>
              ))}
            </div>

            {/* Loyalty Points Toggle - only offered when the step can actually run */}
            {loyaltyRunnable && (
              <div className="dd-ds-loyro">
                <span className="dd-ds-lr-ic"><Award size={16} strokeWidth={1.9} /></span>
                <span className="dd-ds-lr-tx">
                  <b>{t('admin.data_sync.confirm.include_loyalty')}</b>
                  <small>{t('admin.data_sync.confirm.loyalty_warning')}</small>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={includeLoyalty}
                  aria-label={t('admin.data_sync.confirm.include_loyalty')}
                  onClick={() => setIncludeLoyalty(!includeLoyalty)}
                  className={`dd-ds-switch${includeLoyalty ? ' is-on' : ''}`}
                >
                  <span className="dd-ds-switch-knob" />
                </button>
              </div>
            )}

            {/* Skip Info - only when the toggle is actually offered (runnable) and the user opted out.
                When the module is unavailable (locked/disabled/unresolved) the toggle is hidden above,
                so an explanation tied to it must hide too instead of dangling under a missing control. */}
            {loyaltyRunnable && !includeLoyalty && (
              <div className="dd-ds-loyskip">
                <Info size={14} strokeWidth={1.9} />
                <span>{t('admin.data_sync.confirm.loyalty_skip')}</span>
              </div>
            )}

            <div className="dd-ds-modal-btns">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="dd-ds-btn dd-ds-btn--ghost dd-border"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={runAllSyncs}
                className="dd-ds-btn dd-ds-btn--coral"
              >
                {t('admin.data_sync.confirm.run')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default DataSyncSettings
