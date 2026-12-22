import React from 'react'
import { createRoot } from 'react-dom/client'
import '../../styles/base.css'
import '../../styles/settings.css'
import { t } from '../../shared/i18n'
import VitrineTemplateEditor from '../components/VitrineTemplateEditor'

type ErrorBoundaryState = {
  error: Error | null
}

class EditorErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    error: null,
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'sans-serif', color: '#991b1b' }}>
          <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>{t('admin.template_editor.crashed', 'Template editor crashed')}</div>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 12, padding: 16 }}>
            {String(this.state.error?.message || this.state.error)}
          </pre>
        </div>
      )
    }

    return this.props.children
  }
}

const mountNode = document.getElementById('dracodesk-vitrine-editor-app')

if (mountNode) {
  const root = createRoot(mountNode)
  root.render(
    <EditorErrorBoundary>
      <VitrineTemplateEditor />
    </EditorErrorBoundary>,
  )
} else {
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div style="padding:16px;font:14px sans-serif;color:#b91c1c;">${t('admin.template_editor.mount_missing_named', '{name} editor mount node was not found.').replace('{name}', 'Vitrine')}</div>`,
  )
}
