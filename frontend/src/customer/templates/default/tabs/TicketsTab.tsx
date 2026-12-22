import { useState, useRef, useEffect } from 'react';
import { t } from '../../../../shared/i18n';
import { formatDateTime } from '../../../../shared/datetime';
import type { TicketsHookResult } from '../../../hooks';
import { Modal } from '../components/Modal';
import { Ticket, Search, MessageCircle, Clock, CheckCircle2, Lock, ArrowLeft, Send, Paperclip, X, RefreshCw, Plus, MessageSquare, Image as ImageIcon } from 'lucide-react';

const STATUS_COLORS: Record<string, string> = {
  open: 'dd-bg-sky-50 dd-text-sky-800 dd-border-sky-200/80',
  in_progress: 'dd-bg-amber-50 dd-text-amber-800 dd-border-amber-200/80',
  resolved: 'dd-bg-emerald-50 dd-text-emerald-800 dd-border-emerald-200/80',
  closed: 'dd-bg-slate-100 dd-text-slate-600 dd-border-slate-200',
};

function statusLabel(status: string): string {
  switch (status) {
    case 'open': return t('tickets.status.open', 'Open');
    case 'in_progress': return t('tickets.status.in_progress', 'In Progress');
    case 'resolved': return t('common.resolved', 'Resolved');
    case 'closed': return t('common.closed', 'Closed');
    default: return status;
  }
}

function statusIcon(status: string) {
  switch (status) {
    case 'open': return <MessageCircle className="dd-w-3.5 dd-h-3.5" />;
    case 'in_progress': return <Clock className="dd-w-3.5 dd-h-3.5" />;
    case 'resolved': return <CheckCircle2 className="dd-w-3.5 dd-h-3.5" />;
    case 'closed': return <Lock className="dd-w-3.5 dd-h-3.5" />;
    default: return <MessageCircle className="dd-w-3.5 dd-h-3.5" />;
  }
}

function categoryLabel(category: string): string {
  switch (category) {
    case 'general': return t('common.general', 'General');
    case 'technical': return t('common.technical', 'Technical');
    case 'billing': return t('common.billing', 'Billing');
    default: return category;
  }
}

export default function TicketsTab({ token, base, state }: { token: string; base: string; state: TicketsHookResult }) {
  const { tickets, loading, error, selectedId, detail, detailLoading, openTicket, closeTicket, createTicket, reply, uploadImages, pendingImages, removePendingImage, clearPendingImages } = state;

  // New Ticket Modal State
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [newCreating, setNewCreating] = useState(false);
  const [newError, setNewError] = useState('');
  const newFileInputRef = useRef<HTMLInputElement>(null);
  const [newImagePreviews, setNewImagePreviews] = useState<string[]>([]);

  // Search
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTickets = searchQuery.trim()
    ? tickets.filter((tk) =>
        tk.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(tk.id).includes(searchQuery))
    : tickets;

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newSubject.trim().length < 3) {
      setNewError(t('tickets.error.titleShort', 'Title must be at least 3 characters'));
      return;
    }
    if (newMessage.trim().length < 5) {
      setNewError(t('tickets.error.messageShort', 'Message must be at least 5 characters'));
      return;
    }
    setNewCreating(true);
    setNewError('');
    const res = await createTicket({ title: newSubject, category: 'general', message: newMessage });
    setNewCreating(false);
    if (res.ok) {
      setIsNewModalOpen(false);
      setNewSubject('');
      setNewMessage('');
      newImagePreviews.forEach((url) => URL.revokeObjectURL(url));
      setNewImagePreviews([]);
      if (res.id) openTicket(res.id);
    } else {
      setNewError(res.error || t('tickets.error.create', 'Failed to create ticket'));
    }
  };

  const handleNewFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    const previews = files.map((f) => URL.createObjectURL(f));
    setNewImagePreviews((prev) => [...prev, ...previews]);
    await uploadImages(files);
    if (newFileInputRef.current) newFileInputRef.current.value = '';
  };

  const removeNewPreview = (idx: number) => {
    URL.revokeObjectURL(newImagePreviews[idx]);
    setNewImagePreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="dd-h-full dd-flex dd-flex-col">
      {!selectedId ? (
        // --- LIST VIEW ---
        <div className="dd-space-y-6 dd-h-full dd-overflow-y-auto dd-pb-8">
          <div className="dd-flex dd-items-center dd-justify-between dd-shrink-0">
            <div>
              <h1 className="dd-text-2xl dd-font-black dd-text-slate-900 dd-tracking-tight">
                {t('common.support_tickets', 'Support Tickets')}
              </h1>
              <p className="dd-text-xs dd-font-medium dd-text-slate-500 dd-mt-1">
                {t('tickets.subtitle', 'Direct communication with our customer service team.')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-px-4 dd-py-2.5 dd-rounded-xl dd-font-bold dd-text-xs dd-transition-colors dd-flex dd-items-center dd-gap-2 dd-shadow-sm active:dd-scale-95"
            >
              <Plus className="dd-w-4 dd-h-4" />
              <span>{t('common.new_ticket', 'New Ticket')}</span>
            </button>
          </div>

          <div className="dd-relative">
            <Search className="dd-absolute dd-left-3.5 rtl:dd-left-auto rtl:dd-right-3.5 dd-top-1/2 -dd-translate-y-1/2 dd-w-4 dd-h-4 dd-text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('common.search_tickets', 'Search tickets by title or #ID...')}
              className="dd-w-full dd-bg-white dd-border dd-border-slate-200/90 dd-rounded-xl dd-py-2.5 dd-pl-10 dd-pr-4 rtl:dd-pl-4 rtl:dd-pr-10 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-transition-colors"
            />
          </div>

          {loading ? (
            <div className="dd-flex dd-flex-col dd-items-center dd-justify-center dd-py-20 dd-gap-3">
              <RefreshCw size={28} className="dd-animate-spin dd-text-slate-400" />
              <p className="dd-text-xs dd-font-medium dd-text-slate-500">{t('tickets.loading', 'Loading tickets...')}</p>
            </div>
          ) : error ? (
            <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-2xl dd-p-6 dd-text-center">
              <p className="dd-text-rose-700 dd-font-bold dd-text-sm">{error}</p>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="dd-bg-white dd-rounded-2xl dd-p-12 dd-text-center dd-border dd-border-slate-200/90 dd-shadow-sm">
              <div className="dd-w-16 dd-h-16 dd-bg-slate-50 dd-rounded-2xl dd-flex dd-items-center dd-justify-center dd-mx-auto dd-mb-4 dd-text-slate-300 dd-border dd-border-slate-100">
                <Ticket className="dd-w-8 dd-h-8" />
              </div>
              <h3 className="dd-text-base dd-font-bold dd-text-slate-900 dd-mb-1">{t('common.no_tickets_yet', 'No tickets yet')}</h3>
              <p className="dd-text-xs dd-text-slate-500 dd-font-medium">{t('tickets.emptyDesc', 'Create a new ticket to get help from our team.')}</p>
            </div>
          ) : (
            <div className="dd-bg-white dd-rounded-2xl dd-border dd-border-slate-200/90 dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-overflow-hidden dd-divide-y dd-divide-slate-100">
              {filteredTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => openTicket(ticket.id)}
                  className="dd-p-4 sm:dd-p-4.5 dd-flex dd-flex-col sm:dd-flex-row sm:dd-items-center dd-justify-between dd-gap-4 dd-cursor-pointer hover:dd-bg-slate-50/70 dd-transition-colors"
                >
                  <div className="dd-flex dd-items-center dd-gap-3.5">
                    <div className="dd-w-10 dd-h-10 dd-bg-slate-100/80 dd-text-slate-700 dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-shrink-0 dd-border dd-border-slate-200/60">
                      <MessageSquare className="dd-w-5 dd-h-5" />
                    </div>
                    <div>
                      <div className="dd-flex dd-items-center dd-gap-2">
                        <span className="dd-font-mono dd-font-bold dd-text-xs dd-text-slate-400 tabular-nums">
                          #{ticket.id}
                        </span>
                        <h3 className="dd-text-sm sm:dd-text-base dd-font-bold dd-text-slate-900 hover:dd-text-slate-950">
                          {ticket.title}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="dd-flex dd-items-center dd-justify-between sm:dd-justify-end dd-gap-3">
                    <span className={`dd-inline-flex dd-items-center dd-gap-1.5 dd-px-2.5 dd-py-1 dd-rounded-lg dd-text-[11px] dd-font-bold dd-border ${STATUS_COLORS[ticket.status] || STATUS_COLORS.closed}`}>
                      {statusIcon(ticket.status)}
                      <span>{statusLabel(ticket.status)}</span>
                    </span>
                    {ticket.unread_count > 0 && (
                      <span className="dd-bg-rose-500 dd-text-white dd-text-[10px] dd-font-bold dd-px-2 dd-h-5 dd-min-w-[1.25rem] dd-flex dd-items-center dd-justify-center dd-rounded-full tabular-nums">
                        {ticket.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Create New Ticket Modal */}
          <Modal
            isOpen={isNewModalOpen}
            onClose={() => setIsNewModalOpen(false)}
            title={t('tickets.createNew', 'Create New Ticket')}
          >
            <form onSubmit={handleCreateTicket} className="dd-space-y-4">
              {newError && (
                <div className="dd-bg-rose-50 dd-border dd-border-rose-200 dd-rounded-xl dd-p-3 dd-text-rose-700 dd-text-xs dd-font-bold">
                  {newError}
                </div>
              )}
              <div>
                <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5">
                  {t('common.subject', 'Subject')}
                </label>
                <input
                  type="text"
                  required
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-3.5 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-transition-colors"
                  placeholder={t('tickets.subjectPlaceholder', 'Briefly describe your issue')}
                />
              </div>

              <div>
                <label className="dd-block dd-text-xs dd-font-bold dd-text-slate-700 dd-mb-1.5">
                  {t('common.message', 'Message')}
                </label>
                <textarea
                  rows={4}
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  className="dd-w-full dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-3.5 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-resize-none dd-transition-colors"
                  placeholder={t('tickets.messagePlaceholder', 'Provide details about your request...')}
                />
              </div>

              {newImagePreviews.length > 0 && (
                <div className="dd-flex dd-flex-wrap dd-gap-2">
                  {newImagePreviews.map((url, idx) => (
                    <div key={idx} className="dd-relative dd-inline-block">
                      <img src={url} alt={t('common.preview', 'Preview')} className="dd-w-16 dd-h-16 dd-object-cover dd-rounded-xl dd-border dd-border-slate-200" />
                      <button
                        type="button"
                        onClick={() => removeNewPreview(idx)}
                        className="dd-absolute -dd-top-1.5 -dd-right-1.5 dd-bg-slate-900 dd-text-white dd-rounded-full dd-p-1 hover:dd-bg-rose-600 dd-transition-colors dd-shadow-sm"
                      >
                        <X className="dd-w-3 dd-h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="dd-flex dd-items-center dd-justify-between dd-pt-2 dd-border-t dd-border-slate-100">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="dd-hidden"
                  ref={newFileInputRef}
                  onChange={handleNewFileChange}
                />
                <button
                  type="button"
                  onClick={() => newFileInputRef.current?.click()}
                  className="dd-text-xs dd-font-bold dd-text-slate-700 hover:dd-text-slate-900 dd-flex dd-items-center dd-gap-1.5 dd-px-3 dd-py-2 dd-bg-slate-100 hover:dd-bg-slate-200 dd-rounded-xl dd-transition-colors active:dd-scale-95"
                >
                  <Paperclip className="dd-w-3.5 dd-h-3.5" />
                  <span>{t('common.attach_images', 'Attach Images')}</span>
                </button>
                <button
                  type="submit"
                  disabled={newCreating}
                  className="dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-px-5 dd-py-2.5 dd-rounded-xl dd-text-xs dd-font-bold disabled:dd-opacity-50 disabled:dd-cursor-not-allowed dd-transition-colors dd-flex dd-items-center dd-gap-2 dd-shadow-sm active:dd-scale-95"
                >
                  {newCreating ? <RefreshCw size={13} className="dd-animate-spin" /> : null}
                  <span>{t('common.submit_ticket', 'Submit Ticket')}</span>
                </button>
              </div>
            </form>
          </Modal>
        </div>
      ) : (
        // --- DETAIL VIEW ---
        <TicketDetail
          token={token}
          base={base}
          onClose={closeTicket}
          detail={detail}
          detailLoading={detailLoading}
          reply={reply}
          uploadImages={uploadImages}
          pendingImages={pendingImages}
          removePendingImage={removePendingImage}
          clearPendingImages={clearPendingImages}
          getStatusColor={(s: string) => STATUS_COLORS[s] || STATUS_COLORS.closed}
          getStatusIcon={statusIcon}
        />
      )}
    </div>
  );
}

// --- SUB-COMPONENT FOR FULL PAGE DETAIL VIEW ---

type TicketDetailProps = {
  token: string;
  base: string;
  onClose: () => void;
  detail: import('../../../hooks').TicketDetail | null;
  detailLoading: boolean;
  reply: (message: string, attachments?: import('../../../hooks').TicketAttachment[]) => Promise<{ ok: boolean; error?: string }>;
  uploadImages: (files: File[]) => Promise<{ ok: boolean; attachments?: import('../../../hooks').TicketAttachment[]; error?: string }>;
  pendingImages: import('../../../hooks').TicketAttachment[];
  removePendingImage: (idx: number) => void;
  clearPendingImages: () => void;
  getStatusColor: (status: string) => string;
  getStatusIcon: (status: string) => React.ReactNode;
};

function TicketDetail({
  token,
  base,
  onClose,
  detail,
  detailLoading,
  reply,
  uploadImages,
  pendingImages,
  removePendingImage,
  clearPendingImages,
  getStatusColor,
  getStatusIcon,
}: TicketDetailProps) {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [detail?.messages?.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() && pendingImages.length === 0) return;
    setSending(true);
    await reply(replyText, pendingImages);
    setSending(false);
    setReplyText('');
    clearPendingImages();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    setUploading(true);
    await uploadImages(Array.from(e.target.files));
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (detailLoading && !detail) {
    return (
      <div className="dd-flex-1 dd-flex dd-flex-col dd-items-center dd-justify-center dd-py-20 dd-gap-3">
        <RefreshCw size={32} className="dd-animate-spin dd-text-slate-400" />
        <p className="dd-text-xs dd-font-medium dd-text-slate-500">{t('tickets.loadingDetail', 'Loading conversation...')}</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="dd-flex-1 dd-flex dd-items-center dd-justify-center dd-text-slate-500 dd-font-bold dd-text-sm">
        {t('common.select_ticket', 'Select a ticket')}
      </div>
    );
  }

  const isClosed = detail.status === 'resolved' || detail.status === 'closed';

  return (
    <div className="dd-flex-1 dd-flex dd-flex-col dd-bg-white dd-rounded-2xl dd-shadow-[0_1px_3px_rgba(15,23,42,0.03)] dd-border dd-border-slate-200/90 dd-overflow-hidden dd-w-full dd-h-full">
      {/* Detail Header */}
      <div className="dd-bg-white dd-border-b dd-border-slate-200/80 dd-p-4 sm:dd-p-5 dd-flex dd-items-center dd-justify-between dd-gap-4 dd-shrink-0">
        <div className="dd-flex dd-items-center dd-gap-3">
          <button
            type="button"
            onClick={onClose}
            className="dd-p-2 dd-bg-slate-100 hover:dd-bg-slate-200 dd-text-slate-700 dd-rounded-xl dd-transition-colors active:dd-scale-95"
            title={t('common.back_tickets', 'Back to Tickets')}
          >
            <ArrowLeft className="dd-w-4 dd-h-4 rtl:dd-rotate-180" />
          </button>
          <div>
            <div className="dd-flex dd-items-center dd-gap-2 dd-mb-0.5">
              <span className="dd-text-xs dd-font-bold dd-text-slate-400 dd-font-mono tabular-nums">
                #{detail.id}
              </span>
              <span className={`dd-inline-flex dd-items-center dd-gap-1 dd-px-2 dd-py-0.5 dd-rounded-md dd-text-[10px] dd-font-bold dd-border ${getStatusColor(detail.status)}`}>
                {getStatusIcon(detail.status)}
                <span>{statusLabel(detail.status)}</span>
              </span>
            </div>
            <h2 className="dd-text-base sm:dd-text-lg dd-font-black dd-text-slate-900 dd-leading-snug dd-truncate dd-max-w-md">
              {detail.title}
            </h2>
          </div>
        </div>
      </div>

      {/* Messages Thread */}
      <div className="dd-flex-1 dd-bg-slate-50/70 dd-overflow-y-auto dd-p-4 sm:dd-p-6 dd-space-y-4">
        {detail.messages.map((msg) => {
          const isCustomer = msg.sender_type === 'customer';
          return (
            <div key={msg.id} className={`dd-flex ${isCustomer ? 'dd-justify-end' : 'dd-justify-start'}`}>
              <div
                className={`dd-max-w-[85%] sm:dd-max-w-[70%] dd-rounded-2xl dd-p-4 dd-shadow-sm ${
                  isCustomer
                    ? 'dd-bg-slate-900 dd-text-white dd-rounded-br-sm'
                    : 'dd-bg-white dd-border dd-border-slate-200/90 dd-text-slate-900 dd-rounded-bl-sm'
                }`}
              >
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="dd-flex dd-flex-wrap dd-gap-2 dd-mb-3">
                    {msg.attachments.map((img) => (
                      <img
                        key={img.id}
                        src={img.url}
                        alt={t('common.attachment', 'Attachment')}
                        className="dd-max-w-full dd-h-auto dd-max-h-56 dd-rounded-xl dd-object-contain dd-bg-slate-800/10"
                      />
                    ))}
                  </div>
                )}
                {msg.body && (
                  <p className="dd-text-xs sm:dd-text-sm dd-font-medium dd-whitespace-pre-wrap dd-leading-relaxed">
                    {msg.body}
                  </p>
                )}
                <span className={`dd-text-[10px] dd-font-bold dd-block dd-mt-2 ${isCustomer ? 'dd-text-slate-400 dd-text-right' : 'dd-text-slate-400'}`}>
                  {isCustomer ? `${msg.sender_name || t('common.you', 'You')} · ` : ''}
                  {formatDateTime(msg.created_at)}
                </span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Reply Bar */}
      {!isClosed ? (
        <div className="dd-bg-white dd-border-t dd-border-slate-200/80 dd-p-3 sm:dd-p-4 dd-shrink-0">
          {pendingImages.length > 0 && (
            <div className="dd-flex dd-flex-wrap dd-gap-2 dd-mb-3 dd-px-1">
              {pendingImages.map((img, idx) => (
                <div key={idx} className="dd-relative dd-inline-block">
                  <img src={img.url} alt={t('common.preview', 'Preview')} className="dd-w-14 dd-h-14 dd-object-cover dd-rounded-xl dd-border dd-border-slate-200 dd-shadow-sm" />
                  <button
                    type="button"
                    onClick={() => removePendingImage(idx)}
                    className="dd-absolute -dd-top-1.5 -dd-right-1.5 dd-bg-slate-900 dd-text-white dd-rounded-full dd-p-1 hover:dd-bg-rose-600 dd-transition-colors"
                  >
                    <X className="dd-w-3 dd-h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={handleSubmit} className="dd-flex dd-items-center dd-gap-2">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="dd-hidden"
              ref={fileInputRef}
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="dd-w-10 dd-h-10 dd-bg-slate-100 hover:dd-bg-slate-200 dd-text-slate-600 dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-shrink-0 dd-transition-colors active:dd-scale-95 disabled:dd-opacity-50"
              title={t('common.attach_images', 'Attach Image')}
            >
              {uploading ? <RefreshCw size={15} className="dd-animate-spin" /> : <Paperclip className="dd-w-4 dd-h-4" />}
            </button>

            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={t('tickets.replyPlaceholder', 'Type a reply...')}
              className="dd-flex-1 dd-bg-slate-50 dd-border dd-border-slate-200 dd-rounded-xl dd-px-4 dd-py-2.5 dd-text-sm dd-text-slate-900 focus:dd-outline-none focus:dd-border-slate-900 focus:dd-bg-white dd-transition-colors"
            />

            <button
              type="submit"
              disabled={sending || (!replyText.trim() && pendingImages.length === 0)}
              className="dd-w-10 dd-h-10 dd-bg-slate-900 hover:dd-bg-slate-800 dd-text-white dd-rounded-xl dd-flex dd-items-center dd-justify-center dd-shrink-0 disabled:dd-opacity-50 disabled:dd-cursor-not-allowed dd-transition-all dd-shadow-sm active:dd-scale-95"
            >
              {sending ? <RefreshCw size={15} className="dd-animate-spin" /> : <Send className="dd-w-4 dd-h-4 rtl:dd-rotate-180" />}
            </button>
          </form>
        </div>
      ) : (
        <div className="dd-p-4 sm:dd-p-5 dd-bg-slate-50 dd-border-t dd-border-slate-200 dd-text-center dd-shrink-0">
          <div className="dd-inline-flex dd-items-center dd-justify-center dd-w-9 dd-h-9 dd-rounded-xl dd-bg-emerald-100 dd-text-emerald-700 dd-mb-1.5">
            <CheckCircle2 size={18} />
          </div>
          <h3 className="dd-text-xs dd-font-bold dd-text-slate-900">{t('common.ticket_closed', 'This ticket is closed')}</h3>
          <p className="dd-text-[11px] dd-text-slate-500 dd-mt-0.5">{t('tickets.closedDesc', 'You can open a new ticket if you need further help.')}</p>
        </div>
      )}
    </div>
  );
}
