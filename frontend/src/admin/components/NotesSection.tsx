import React, { useState } from 'react'
import { Loader2, Trash2, Plus, MessageSquare, Clock, User } from 'lucide-react'
import { getUiDir, t } from '../../shared/i18n'
import { useModules } from '../../shared/ModulesContext'
import { ProLockNotice } from './ProLockNotice'
import { formatDateTime as formatSiteDateTime } from '../../shared/datetime'

export interface NoteItem {
  id: number
  author_id: number
  author_name: string
  note: string
  created_at: string
}

interface NotesSectionProps {
  notes: NoteItem[]
  notesLoading: boolean
  /** Optional: render add-note UI (textarea + add button). If omitted, read-only. */
  onAddNote?: (text: string) => void
  /** Optional: render delete button per note. If omitted, no delete. */
  onDeleteNote?: (id: number) => void
  /** Disable add/delete actions (e.g. while a request is in-flight). */
  busy?: boolean
  /** Locale for date formatting (e.g. 'ar-SA' / 'en-US'). */
  dateLocale?: string
}


const NotesSection: React.FC<NotesSectionProps> = ({
  notes,
  notesLoading,
  onAddNote,
  onDeleteNote,
  busy = false,
  dateLocale = 'en-US',
}) => {
  const uiDir = getUiDir()
  const [noteText, setNoteText] = useState('')
  // The component knows its own feature id, so the lock is read here once instead
  // of being passed in by each of the three screens that render notes.
  // While locked we must not claim anything about the content (درس 5.3): an empty
  // list and a locked list look identical, and "no notes" would be a claim we
  // cannot make because we never asked the server.
  const notesLocked = useModules().isLocked('customer_notes')

  const canAdd = typeof onAddNote === 'function'
  const canDelete = typeof onDeleteNote === 'function'

  const formatDate = (s: string) => {
    const formatted = formatSiteDateTime(s, dateLocale, {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    })
    return formatted || s
  }

  const submitNote = () => {
    const text = noteText.trim()
    if (!text || !canAdd || busy) return
    onAddNote!(text)
    setNoteText('')
  }

  return (
    <div className="dd-animate-in dd-fade-in dd-duration-300">
      {canAdd && (
        <div className="dd-cst-note-add">
          <textarea
            rows={3}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={t('admin.notes.write_note')}
            style={{ direction: uiDir }}
          />
          <div className="dd-cst-nfoot">
            <span className="dd-cst-nby"><User size={12} /> {t('admin.notes.author_admin')}</span>
            <button
              onClick={submitNote}
              disabled={busy || noteText.trim() === ''}
              className="dd-cst-btn is-sm coraldeep dd-border"
            >
              <Plus size={15} strokeWidth={2.5} />
              {t('admin.notes.add_note')}
            </button>
          </div>
        </div>
      )}

      {notesLocked ? (
        <div className="dd-cst-notes-loading">
          <ProLockNotice
            compact
            title={t('admin.notes.locked_title', 'Customer notes are a Pro feature')}
          />
        </div>
      ) : notesLoading ? (
        <div className="dd-cst-notes-loading">
          <div className="dd-cst-spinner" style={{ width: 28, height: 28, borderWidth: 2 }}></div>
        </div>
      ) : notes.length === 0 ? (
        <div className="dd-cst-note-empty">
          <div className="dd-cst-nei"><MessageSquare size={22} strokeWidth={1.6} /></div>
          <p>{t('admin.notes.no_notes')}</p>
          <span className="dd-cst-nes">{t('admin.notes.empty_hint')}</span>
        </div>
      ) : (
        <div>
          {notes.map((n) => (
            <div key={n.id} className="dd-cst-note">
              <div className="dd-cst-note-meta">
                <span className="dd-cst-chipau"><User size={10} /> {n.author_name || t('admin.notes.author_admin')}</span>
                <span className="dd-cst-when"><Clock size={10} /> {formatDate(n.created_at)}</span>
              </div>
              <p>{n.note}</p>
              {canDelete && (
                <button
                  onClick={() => onDeleteNote!(n.id)}
                  disabled={busy}
                  className="dd-cst-del"
                  aria-label={t('common.delete')}
                  title={t('common.delete')}
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default NotesSection
