import React from 'react'
import { t } from '../i18n'

type Props = React.PropsWithChildren<{ scope?: string }>
type State = { hasError: boolean }

/**
 * Last-resort guard for render/commit crashes (e.g. a browser translator or an
 * extension mutating React-managed nodes). Without this, a single failed DOM
 * mutation unmounts the whole admin app and leaves a blank page.
 */
export class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Keep the technical detail in the console for support; the UI stays calm.
    console.error('[DracoDesk] render crashed:', error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div
        role="alert"
        dir="rtl"
        style={{
          minHeight: '60vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          fontFamily: "'Cairo', system-ui, sans-serif",
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 620,
            border: '1px solid #f1c27d',
            background: '#fff8ec',
            color: '#7a4a12',
            borderRadius: 14,
            padding: 24,
            boxShadow: '0 18px 40px -24px rgba(90, 50, 20, .35)',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
            حدث خطأ غير متوقع في هذه الصفحة
          </h2>
          <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.8 }}>
            Something went wrong while rendering this page.
            <br />
            If this keeps happening, turn off the browser translator for this page and reload.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: 16,
              border: 0,
              borderRadius: 10,
              background: '#b45309',
              color: '#fff',
              padding: '9px 18px',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {t('common.retry', 'Retry')}
          </button>
        </div>
      </div>
    )
  }
}
