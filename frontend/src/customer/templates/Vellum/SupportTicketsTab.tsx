import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTickets } from '../../hooks/useTickets';
import { t } from '../../../shared/i18n';
import { formatDate, formatDateTime } from '../../../shared/datetime';
import type { TicketDetail, TicketStatus, TicketCategory, TicketAttachment } from '../../hooks/useTickets';
import { PlusIcon, ChevronLeftIcon, PaperclipIcon, CloseIcon, HeadsetIcon, RefreshCwIcon, SendIcon } from './icons';
import ModalShell from './ModalShell';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 2 * 1024 * 1024;

interface Props {
  token: string;
  base: string;
}

type FilterId = 'all' | 'open' | 'in_progress' | 'resolved';

const FILTERS: { id: FilterId; key: string; fallback: string }[] = [
  { id: 'all', key: 'tickets.filterAll', fallback: 'All' },
  { id: 'open', key: 'tickets.status.open', fallback: 'Open' },
  { id: 'in_progress', key: 'tickets.status.in_progress', fallback: 'Pending' },
  { id: 'resolved', key: 'tickets.status.resolved', fallback: 'Resolved' },
];

const STATUS_TONES: Record<string, string> = {
  open: 'var(--lm-warn)',
  in_progress: '#1d5d8a',
  resolved: 'var(--lm-accent)',
  closed: 'var(--lm-ink-3)',
};

function statusLabel(s: string) {
  if (s === 'in_progress') return t('tickets.status.in_progress', 'Pending');
  if (s === 'open') return t('tickets.status.open', 'Open');
  if (s === 'resolved') return t('common.resolved', 'Resolved');
  if (s === 'closed') return t('common.closed', 'Closed');
  return s;
}

function fmtDate(dateStr: string) {
  return formatDate(dateStr, undefined, { month: 'short', day: 'numeric', year: undefined }) || dateStr;
}

function fmtTime(dateStr: string) {
  return formatDateTime(dateStr, undefined, { month: undefined, day: undefined, year: undefined }) || '';
}

export default function SupportTicketsTab({ token, base }: Props) {
  const {
    tickets, loading, error, selectedId, detail, detailLoading,
    pendingImages, openTicket, closeTicket, createTicket, reply,
    uploadImages, removePendingImage, clearPendingImages, refresh,
  } = useTickets(base, token);

  const [filter, setFilter] = useState<FilterId>('all');
  const [newOpen, setNewOpen] = useState(false);

  const list = tickets.filter((tk) => (filter === 'all' ? true : tk.status === filter));

  if (selectedId && detail) {
    return (
      <section className="dd-lm-pane dd-lm-pane--fill dd-lm-warp" style={{ display: 'flex', flexDirection: 'column' }}>
        <header className="dd-lm-pane-head dd-lm-pane-head--tight" style={{ flexShrink: 0 }}>
          <button type="button" className="dd-lm-btn dd-lm-btn--ghost dd-lm-btn--sm" onClick={closeTicket}>
            <ChevronLeftIcon width={15} height={15} />
            {t('common.back_tickets', 'Back')}
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span className="dd-lm-mono" style={{ color: 'var(--lm-ink-3)' }}>#{detail.id}</span>
            <h2 className="dd-lm-h2" style={{ marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{detail.title}</h2>
          </div>
          <span
            className="dd-lm-stamp"
            style={{ color: STATUS_TONES[detail.status] || 'var(--lm-ink-2)' }}
          >
            {statusLabel(detail.status)}
          </span>
        </header>

        <div style={{ flex: 1, minHeight: 0, padding: '14px 0 0' }}>
          <TicketThread
            ticket={detail}
            detailLoading={detailLoading}
            pendingImages={pendingImages}
            onReply={reply}
            onUpload={uploadImages}
            onRemovePending={removePendingImage}
            onClearPending={clearPendingImages}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="dd-lm-pane dd-lm-warp" aria-labelledby="dd-lm-tickets-title">
      <header className="dd-lm-pane-head">
        <div>
          <span className="dd-lm-kicker">{t('common.support', 'Tickets')}</span>
          <h2 id="dd-lm-tickets-title" className="dd-lm-h1" style={{ marginTop: 6 }}>{t('common.support_tickets', 'Support requests')}</h2>
          <p className="dd-lm-sub" style={{ marginTop: 4 }}>{t('tickets.subtitleQueue', 'Every request you have raised, in one queue.')}</p>
        </div>
        <button type="button" className="dd-lm-btn dd-lm-btn--accent" onClick={() => setNewOpen(true)}>
          <PlusIcon width={16} height={16} />
          {t('common.new_ticket', 'New ticket')}
        </button>
      </header>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="dd-lm-filters" role="tablist" aria-label={t('tickets.filterLabel', 'Filter tickets')}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`dd-lm-filter ${filter === f.id ? 'dd-lm-filter--on' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {t(f.key, f.fallback)}
            </button>
          ))}
        </div>
        <button type="button" className="dd-lm-ibtn" onClick={() => refresh()} disabled={loading} title={t('common.refresh', 'Refresh')} aria-label={t('common.refresh', 'Refresh')}>
          <RefreshCwIcon width={16} height={16} />
        </button>
      </div>

      {loading && tickets.length === 0 && (
        <div className="dd-lm-void"><p>{t('common.loading', 'Loading...')}</p></div>
      )}

      {error && tickets.length === 0 && (
        <div className="dd-lm-void">
          <p>{error}</p>
          <button type="button" className="dd-lm-btn dd-lm-btn--sm" onClick={refresh}>{t('common.retry', 'Retry')}</button>
        </div>
      )}

      {!loading && !error && list.length === 0 && (
        <div className="dd-lm-void">
          <strong>{t('common.no_tickets_yet', 'No tickets yet')}</strong>
          <p>{t('tickets.emptyDesc', 'Open a ticket and our team will respond here.')}</p>
        </div>
      )}

      {list.length > 0 && (
        <div className="dd-lm-indexlist">
          {list.map((tk) => {
            const dot = STATUS_TONES[tk.status] || 'var(--lm-ink-3)';
            return (
              <button key={tk.id} type="button" className="dd-lm-ixrow" style={{ cursor: 'pointer', textAlign: 'left', font: 'inherit', color: 'inherit', gridTemplateColumns: 'auto minmax(0,1fr) auto auto' }} onClick={() => openTicket(tk.id)}>
                <span className={`dd-lm-dot`} style={{ background: dot, marginTop: 6 }} aria-hidden="true" />
                <span style={{ minWidth: 0 }}>
                  <span className="dd-lm-ixname">{tk.title}</span>
                  <span className="dd-lm-ixcat" style={{ marginTop: 2, textTransform: 'none', letterSpacing: '0.02em', color: 'var(--lm-ink-2)' }}>
                    #{tk.id} - {statusLabel(tk.status)} - {t('tickets.replies', '${n} replies').replace('${n}', String(tk.message_count))}
                  </span>
                </span>
                <span className="dd-lm-mono" style={{ color: 'var(--lm-ink-3)', whiteSpace: 'nowrap' }}>{fmtDate(tk.updated_at)}</span>
                <span className="dd-lm-ixactions" style={{ justifyContent: 'flex-end' }}>
                  {tk.unread_count > 0 && <span className="dd-lm-unread">{tk.unread_count}</span>}
                  <span className="dd-lm-ibtn" style={{ padding: 0 }} aria-hidden="true">
                    <ChevronLeftIcon width={15} height={15} style={{ transform: 'rotate(180deg)' }} />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <NewTicketModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreate={createTicket}
        onUpload={uploadImages}
      />
    </section>
  );
}

function TicketThread({
  ticket, detailLoading, pendingImages, onReply, onUpload, onRemovePending, onClearPending,
}: {
  ticket: TicketDetail;
  detailLoading: boolean;
  pendingImages: TicketAttachment[];
  onReply: (msg: string, atts?: TicketAttachment[]) => Promise<{ ok: boolean; error?: string }>;
  onUpload: (files: File[]) => Promise<{ ok: boolean; attachments?: TicketAttachment[]; error?: string }>;
  onRemovePending: (idx: number) => void;
  onClearPending: () => void;
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
  }, [ticket.messages, detailLoading, sending]);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFileError(null);
    const picked = Array.from(files).filter((f) => {
      if (!ALLOWED.includes(f.type)) { setFileError(t('chat.invalidType', 'Only JPG, PNG, WebP allowed')); return false; }
      if (f.size > MAX_SIZE) { setFileError(t('chat.fileTooLarge', 'Max file size is 2MB')); return false; }
      return true;
    });
    if (picked.length > 0) onUpload(picked);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    if (pendingImages.length > 0) {
      setSending(true);
      await onReply(draft.trim(), pendingImages);
      onClearPending();
      setDraft('');
      setSending(false);
      return;
    }
    if (!draft.trim()) return;
    setSending(true);
    await onReply(draft);
    setDraft('');
    setSending(false);
  }

  return (
    <div className="dd-lm-thread" role="region" aria-label={t('tickets.thread', 'Conversation')}>
      <div className="dd-lm-thread-scroll" ref={scroller}>
        {detailLoading && <div className="dd-lm-void" style={{ padding: 28 }}><p>{t('common.loading', 'Loading...')}</p></div>}
        {ticket.messages.map((m) => {
          const mine = m.sender_type === 'customer';
          return (
            <div key={m.id} className={`dd-lm-post ${mine ? 'dd-lm-post--me' : 'dd-lm-post--they'}`}>
              <div className="dd-lm-post-box">
                <div className="dd-lm-post-meta">
                  <span className="dd-lm-post-author">{mine ? t('common.you', 'You') : m.sender_name || t('common.support', 'Support')}</span>
                  <span className="dd-lm-post-time">{fmtTime(m.created_at)}</span>
                </div>
                <div className="dd-lm-post-body">{m.body && <p>{m.body}</p>}</div>
                {m.attachments && m.attachments.length > 0 && (
                  <div className="dd-lm-post-atts">
                    {m.attachments.map((att) => (
                      <a key={att.id} href={att.url} target="_blank" rel="noopener noreferrer" className="dd-lm-post-att">
                        <img src={att.url} alt={t('common.attachment', 'Attachment')} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {sending && (
          <div className="dd-lm-post dd-lm-post--me">
            <div className="dd-lm-post-box">
              <span className="dd-lm-typing"><i /><i /><i /></span>
            </div>
          </div>
        )}
      </div>

      <div className="dd-lm-composer">
        {pendingImages.length > 0 && (
          <div className="dd-lm-pending">
            {pendingImages.map((att, idx) => (
              <div key={att.id || idx} className="dd-lm-pend">
                <img src={att.url} alt={t('common.preview', 'Preview')} className="dd-lm-pend-img" />
                <button type="button" className="dd-lm-pend-x" onClick={() => onRemovePending(idx)} aria-label={t('common.remove', 'Remove')}>
                  <CloseIcon width={11} height={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        {fileError && <p className="dd-lm-err" role="alert">{fileError}</p>}

        <form className="dd-lm-bar" onSubmit={handleSend}>
          <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="image/jpeg,image/png,image/webp" className="dd-lm-sronly" />
          <button type="button" className="dd-lm-ibtn" onClick={() => fileInputRef.current?.click()} aria-label={t('common.attach_image', 'Attach image')} style={{ flex: '0 0 auto' }}>
            <PaperclipIcon width={16} height={16} />
          </button>
          <label htmlFor="dd-lm-tpage-reply" className="dd-lm-sronly">{t('chat.typeMessage', 'Type your message')}</label>
          <input
            id="dd-lm-tpage-reply"
            type="text"
            className="dd-lm-field-chat"
            placeholder={t('tickets.replyPlaceholder', 'Type your reply...')}
            value={draft}
            onChange={(e) => { setDraft(e.target.value); if (fileError) setFileError(null); }}
            autoComplete="off"
          />
          <button type="submit" className="dd-lm-send" disabled={!draft.trim() && pendingImages.length === 0} aria-label={t('common.send', 'Send message')}>
            <SendIcon />
          </button>
        </form>
      </div>
    </div>
  );
}

function NewTicketModal({
  open, onClose, onCreate, onUpload,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (data: { title: string; category: TicketCategory; message: string; attachments?: TicketAttachment[] }) => Promise<{ ok: boolean; error?: string; id?: number }>;
  onUpload: (files: File[]) => Promise<{ ok: boolean; attachments?: TicketAttachment[]; error?: string }>;
}) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFileError(null);
    const picked = Array.from(files).filter((f) => {
      if (!ALLOWED.includes(f.type)) { setFileError(t('chat.invalidType', 'Only JPG, PNG, WebP allowed')); return false; }
      if (f.size > MAX_SIZE) { setFileError(t('chat.fileTooLarge', 'Max file size is 2MB')); return false; }
      return true;
    });
    const limit = Math.max(0, 5 - pendingFiles.length);
    const toAdd = picked.slice(0, limit);
    if (toAdd.length === 0) return;
    const previews = toAdd.map((f) => URL.createObjectURL(f));
    setPendingFiles((prev) => [...prev, ...toAdd]);
    setPendingPreviews((prev) => [...prev, ...previews]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeFile(idx: number) {
    URL.revokeObjectURL(pendingPreviews[idx]);
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
    setPendingPreviews((prev) => prev.filter((_, i) => i !== idx));
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!subject.trim() || !message.trim()) return;
    setBusy(true);

    let atts: TicketAttachment[] = [];
    if (pendingFiles.length > 0) {
      const res = await onUpload(pendingFiles);
      if (res.ok && res.attachments) atts = res.attachments;
    }

    const res = await onCreate({
      title: subject.trim(),
      category: 'general',
      message: message.trim(),
      attachments: atts.length > 0 ? atts : undefined,
    });
    setBusy(false);
    if (res.ok) {
      reset();
      onClose();
    }
  }

  function reset() {
    setSubject('');
    setMessage('');
    pendingPreviews.forEach((u) => URL.revokeObjectURL(u));
    setPendingFiles([]);
    setPendingPreviews([]);
    setFileError(null);
  }

  function handleClose() {
    if (busy) return;
    reset();
    onClose();
  }

  return (
    <ModalShell open={open} onClose={handleClose} eyebrow={t('tickets.createNew', 'New request')} title={t('tickets.titleNew', 'Open a support ticket')} tone="accent" size="sm">
      <form className="dd-lm-form" onSubmit={submit} noValidate>
        <div className="dd-lm-field">
          <label className="dd-lm-label" htmlFor="dd-lm-tk-subj">{t('common.subject', 'Subject')}</label>
          <input id="dd-lm-tk-subj" type="text" className="dd-lm-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('tickets.subjectPlaceholder', 'Short summary')} required />
        </div>
        <div className="dd-lm-field">
          <label className="dd-lm-label" htmlFor="dd-lm-tk-msg">{t('tickets.describeIssue', 'Describe your issue')}</label>
          <textarea id="dd-lm-tk-msg" className="dd-lm-textarea" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t('tickets.messagePlaceholder', 'What can we help with?')} required />
        </div>

        <div className="dd-lm-field">
          <span className="dd-lm-label">{t('common.attach_images', 'Attach images (optional)')}</span>
          <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="image/jpeg,image/png,image/webp" className="dd-lm-sronly" />
          <div>
            <button type="button" className="dd-lm-btn dd-lm-btn--ghost dd-lm-btn--sm" onClick={() => fileInputRef.current?.click()} style={{ marginTop: 4 }}>
              <PaperclipIcon width={14} height={14} />
              {t('tickets.chooseFiles', 'Choose files')}
            </button>
          </div>
          <span className="dd-lm-hint">{t('tickets.fileHint', 'JPG, PNG, WebP - Max 2MB each - Up to 5 files')}</span>
          {pendingPreviews.length > 0 && (
            <div className="dd-lm-pending" style={{ marginTop: 6 }}>
              {pendingPreviews.map((url, idx) => (
                <div key={idx} className="dd-lm-pend">
                  <img src={url} alt={t('common.preview', 'Preview')} className="dd-lm-pend-img" />
                  <button type="button" className="dd-lm-pend-x" onClick={() => removeFile(idx)} aria-label={t('common.remove', 'Remove')}>
                    <CloseIcon width={11} height={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {fileError && <p className="dd-lm-err" role="alert">{fileError}</p>}
        </div>

        <div className="dd-lm-modal-actions">
          <button type="button" className="dd-lm-btn dd-lm-btn--ghost" onClick={handleClose} disabled={busy}>{t('common.cancel', 'Cancel')}</button>
          <button type="submit" className="dd-lm-btn" disabled={!subject.trim() || !message.trim() || busy} aria-busy={busy}>
            <HeadsetIcon width={15} height={15} />
            {busy ? t('tickets.submitting', 'Submitting...') : t('common.submit_ticket', 'Submit ticket')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
