import React from 'react'
import ReactDOM from 'react-dom/client'
import '../../styles/base.css'
import '../../styles/settings.css'
import { t } from '../../shared/i18n'
import BasicTemplateEditor from '../components/BasicTemplateEditor'

const mountNode = document.getElementById('dracodesk-basic-editor-app')
if (!mountNode) {
  document.body.innerHTML = `<div style="padding:20px;color:#dc2626;font-family:sans-serif;">${t('admin.template_editor.mount_point_missing', 'Error: Mount point not found. Please refresh the page.')}</div>`
  throw new Error('Mount point dracodesk-basic-editor-app not found')
}

ReactDOM.createRoot(mountNode).render(
  <React.StrictMode>
    <BasicTemplateEditor />
  </React.StrictMode>,
)
