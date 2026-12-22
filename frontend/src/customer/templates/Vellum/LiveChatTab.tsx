import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMessages } from '../../hooks/useMessages';
import { useOrders } from '../../hooks/useOrders';
import { t } from '../../../shared/i18n';
import { formatDate, formatDateTime } from '../../../shared/datetime';
import { SendIcon, PaperclipIcon, CloseIcon, HeadsetIcon } from './icons';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 2 * 1024 * 1024;

interface Props {
  token: string;
  base: string;
}

function fmtDate(dateStr: string) {
  return formatDate(dateStr, undefined, { month: 'short', day: 'numeric', year: undefined }) || dateStr;
}

function fmtTime(dateStr: string) {
  return formatDateTime(dateStr, undefined, { month: undefined, day: undefined, year: undefined }) || '';
}

export default function LiveChatTab({ token, base }: Props) {
  const { messages, loading, sending, sendMessage, sendFiles, markSeen } = useMessages(base, token);
  const { orders } = useOrders(base, token);

  const [draft, setDraft] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openOrders = orders.filter((o) => !['completed', 'cancelled', 'refunded', 'closed'].includes(o.status));

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [messages, sending, loading]);

  useEffect(() => {
    markSeen();
  }, [messages, markSeen]);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setFileError(null);

    const picked = Array.from(files).filter((f) => {
      if (!ALLOWED.includes(f.type)) {
        setFileError(t('chat.invalidType', 'Only JPG, PNG, WebP allowed'));
        return false;
      }
      if (f.size > MAX_SIZE) {
        setFileError(t('chat.fileTooLarge', 'Max file size is 2MB'));
        return false;
      }
      return true;
    });

    const limit = Math.max(0, 6 - pendingFiles.length);
    const toAdd = picked.slice(0, limit);
    if (toAdd.length === 0) return;

    const previews = toAdd.map((f) => URL.createObjectURL(f));
    setPendingFiles((prev) => [...prev, ...toAdd]);
    setPendingPreviews((prev) => [...prev, ...previews]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeAttachment(idx: number) {
    URL.revokeObjectURL(pendingPreviews[idx]);
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
    setPendingPreviews((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;

    if (pendingFiles.length > 0) {
      setUploading(true);
      await sendFiles(pendingFiles);
      setUploading(false);
      pendingPreviews.forEach((url) => URL.revokeObjectURL(url));
      setPendingFiles([]);
      setPendingPreviews([]);
      setDraft('');
      return;
    }

    if (!draft.trim()) return;
    await sendMessage(draft);
    setDraft('');
  }

  return (
    <section className="dd-lm-pane dd-lm-pane--fill dd-lm-warp" style={{ display: 'flex', flexDirection: 'column' }} aria-labelledby="dd-lm-chat-title">
      <div className="dd-lm-queuepane" style={{ gridTemplateColumns: 'minmax(300px, 1fr) 280px' }}>
        <div className="dd-lm-thread" role="region" aria-label={t('customer.chat.conversation_with_support', 'Conversation with support')}>
          <div className="dd-lm-thread-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="dd-lm-row-icon" aria-hidden="true">
                <HeadsetIcon width={16} height={16} />
              </span>
              <div>
                <strong style={{ display: 'block', fontSize: 13.5, fontWeight: 650 }}>{t('common.support', 'Support')}</strong>
                <span className="dd-lm-mono" style={{ color: 'var(--lm-ink-3)' }}>
                  <i className="dd-lm-dot dd-lm-dot--done" style={{ display: 'inline-block', marginRight: 6 }} aria-hidden="true" />
                  {t('chat.online', 'Typically replies quickly')}
                </span>
              </div>
            </div>
            <span className="dd-lm-count">{messages.length}</span>
          </div>

          <div className="dd-lm-thread-scroll" ref={scroller}>
            {loading && messages.length === 0 && (
              <div className="dd-lm-void" style={{ padding: 28 }}>
                <p>{t('common.loading', 'Loading...')}</p>
              </div>
            )}
            {messages.length === 0 && !loading && (
              <div className="dd-lm-void" style={{ padding: 32 }}>
                <strong>{t('chat.welcomeTitle', 'Start a conversation')}</strong>
                <p>{t('chat.welcomeDesc', 'Write to our team and we will reply right here.')}</p>
              </div>
            )}
            {messages.map((m) => {
              const mine = m.sender === 'customer';
              return (
                <div key={m.id} className={`dd-lm-post ${mine ? 'dd-lm-post--me' : 'dd-lm-post--they'}`}>
                  <div className="dd-lm-post-box">
                    <div className="dd-lm-post-meta">
                      <span className="dd-lm-post-author">{mine ? t('common.you', 'You') : t('common.support', 'Support')}</span>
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
            {pendingPreviews.length > 0 && (
              <div className="dd-lm-pending">
                {pendingPreviews.map((url, idx) => (
                  <div key={idx} className="dd-lm-pend">
                    <img src={url} alt={t('common.preview', 'Preview')} className="dd-lm-pend-img" />
                    <button type="button" className="dd-lm-pend-x" onClick={() => removeAttachment(idx)} aria-label={t('common.remove', 'Remove')}>
                      <CloseIcon width={11} height={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {fileError && <p className="dd-lm-err" role="alert">{fileError}</p>}

            <form className="dd-lm-bar" onSubmit={handleSend}>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="dd-lm-sronly"
              />
              <button
                type="button"
                className="dd-lm-ibtn"
                onClick={() => fileInputRef.current?.click()}
                aria-label={t('common.attach_image', 'Attach image')}
                style={{ flex: '0 0 auto' }}
              >
                <PaperclipIcon width={16} height={16} />
              </button>
              <label htmlFor="dd-lm-msg" className="dd-lm-sronly">{t('chat.typeMessage', 'Type your message')}</label>
              <input
                id="dd-lm-msg"
                type="text"
                className="dd-lm-field-chat"
                placeholder={t('chat.placeholder', 'Write a message...')}
                value={draft}
                onChange={(e) => { setDraft(e.target.value); if (fileError) setFileError(null); }}
                autoComplete="off"
              />
              <button type="submit" className="dd-lm-send" disabled={!draft.trim() && pendingFiles.length === 0} aria-label={t('common.send', 'Send message')}>
                <SendIcon />
              </button>
            </form>
          </div>
        </div>

        <aside className="dd-lm-context" aria-label={t('chat.openOrders', 'Your open orders')}>
          <span className="dd-lm-kicker">{t('chat.openOrders', 'Your open orders')}</span>
          {openOrders.length === 0 ? (
            <p className="dd-lm-mono" style={{ color: 'var(--lm-ink-3)', margin: 0 }}>
              {t('chat.noOpenOrders', 'No open orders')}
            </p>
          ) : (
            <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {openOrders.map((o) => (
                <li key={o.id} className="dd-lm-context-row">
                  <strong>{o.order_number || `#${o.id}`}</strong>
                  <span>{o.status} - {fmtDate(o.date_created)}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
