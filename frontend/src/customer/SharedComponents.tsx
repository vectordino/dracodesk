import React, { useState, useRef, useEffect } from 'react'
import { X, UploadCloud, Plus, Send, ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react'
import EmojiPicker, { EmojiClickData, Theme, EmojiStyle } from 'emoji-picker-react'
import { t } from '../shared/i18n'

export type FileAttachmentPopoverProps = {
  onSendFiles: (files: File[], options?: { onProgress?: (p: number) => void }) => Promise<void> | void
  onClose: () => void
}

export const FileAttachmentPopover: React.FC<FileAttachmentPopoverProps> = ({ onSendFiles, onClose }) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const progressTargetRef = useRef(0)
  const progressTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [previews])

  useEffect(() => {
    if (isUploading && uploadProgress >= 95) setIsProcessing(true)
    else if (!isUploading || uploadProgress < 95) setIsProcessing(false)
  }, [isUploading, uploadProgress])

  useEffect(() => {
    if (isUploading) {
      if (progressTimerRef.current !== null) return
      progressTimerRef.current = window.setInterval(() => {
        setUploadProgress((prev) => {
          const target = progressTargetRef.current
          if (prev >= target) return prev
          const diff = target - prev
          const step = diff > 30 ? 3 : diff > 10 ? 2 : 1
          const next = prev + step
          if (next >= target) {
            if (target >= 100 && progressTimerRef.current !== null) {
              window.clearInterval(progressTimerRef.current)
              progressTimerRef.current = null
            }
            return target
          }
          return next
        })
      }, 120)
    } else {
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current)
        progressTimerRef.current = null
      }
      progressTargetRef.current = 0
      setUploadProgress(0)
    }
    return () => {
      if (progressTimerRef.current !== null) {
        window.clearInterval(progressTimerRef.current)
        progressTimerRef.current = null
      }
    }
  }, [isUploading])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length <= 0) return

    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    const filesArr = Array.from(e.target.files)
    const maxSize = 2 * 1024 * 1024
    const unsupported = filesArr.filter((f) => !allowed.includes(f.type))
    const oversized = filesArr.filter((f) => f.size > maxSize)
    const filtered = filesArr.filter((f) => allowed.includes(f.type) && f.size <= maxSize)
    const limit = Math.max(0, 6 - selectedFiles.length)
    const willExceedCount = selectedFiles.length + filtered.length > 6
    let errorMsg: string | null = null

    if (unsupported.length > 0) {
      errorMsg = t('admin.messages.upload_type_error', 'Upload failed: Unsupported file format. Use JPG, JPEG, PNG, or WebP.')
    } else if (oversized.length > 0) {
      errorMsg = t('customer.attachments.error.max_size', 'Upload failed: Max file size is 2MB per image.')
    } else if (willExceedCount) {
      errorMsg = t('customer.attachments.error.max_count', 'Upload failed: You can upload up to 6 images per message.')
    }

    const picked = filtered.slice(0, limit)
    setError(errorMsg)
    const newPreviews = picked.map((f) => URL.createObjectURL(f))
    setSelectedFiles((prev) => [...prev, ...picked])
    setPreviews((prev) => [...prev, ...newPreviews])
  }

  const removeFile = (index: number) => {
    const nf = [...selectedFiles]
    const np = [...previews]
    URL.revokeObjectURL(np[index])
    nf.splice(index, 1)
    np.splice(index, 1)
    setSelectedFiles(nf)
    setPreviews(np)
  }

  const handleSend = async () => {
    if (selectedFiles.length === 0 || isUploading) return
    setIsUploading(true)
    setError(null)
    setIsProcessing(false)
    progressTargetRef.current = 5
    setUploadProgress(0)
    try {
      await Promise.resolve(
        onSendFiles(selectedFiles, {
          onProgress: (p: number) => {
            const bounded = Math.max(0, Math.min(100, p))
            const limited = Math.min(95, bounded)
            if (limited >= 95) setIsProcessing(true)
            if (limited > progressTargetRef.current) progressTargetRef.current = limited
          },
        }),
      )
      progressTargetRef.current = 100
      setUploadProgress(100)
      window.setTimeout(() => {
        setIsUploading(false)
        onClose()
      }, 200)
    } catch {
      setIsUploading(false)
      setUploadProgress(0)
      setError(t('admin.messages.send_images_failed', 'Failed to send images, please try again.'))
    }
  }

  return (
    <div className="dd-absolute dd-bottom-full dd-left-0 dd-mb-4 dd-z-50 dd-w-[min(24rem,calc(100vw-2rem))] dd-animate-in dd-fade-in dd-slide-in-from-bottom-4 dd-duration-300">
      <div className="dd-bg-white dd-rounded-3xl dd-shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] dd-border dd-border-gray-100 dd-overflow-hidden dd-relative">
        <div className="dd-flex dd-justify-between dd-items-center dd-p-4 dd-border-b dd-border-gray-50 dd-bg-gray-50/50 dd-backdrop-blur-sm">
          <span className="dd-text-xs dd-font-bold dd-text-gray-500 dd-flex dd-items-center dd-gap-2">
            <ImageIcon size={14} className="dd-text-indigo-500" />
            {t('common.attach_images', 'Attach Images')}
          </span>
          <button onClick={onClose} disabled={isUploading} className="dd-p-1 dd-rounded-full hover:dd-bg-gray-200 dd-text-gray-400 hover:dd-text-gray-700 dd-transition-colors disabled:dd-opacity-50">
            <X size={14} />
          </button>
        </div>
        <div className="dd-p-4 dd-bg-white dd-min-h-[200px] dd-max-h-[400px] dd-overflow-y-auto dd-relative">
          {selectedFiles.length === 0 ? (
            <div onClick={() => fileInputRef.current?.click()} className="dd-h-40 dd-border-2 dd-border-dashed dd-border-indigo-100 dd-rounded-2xl dd-flex dd-flex-col dd-items-center dd-justify-center dd-cursor-pointer hover:dd-border-indigo-300 hover:dd-bg-indigo-50/30 dd-transition-all">
              <div className="dd-w-12 dd-h-12 dd-bg-indigo-50 dd-text-indigo-400 dd-rounded-full dd-flex dd-items-center dd-justify-center dd-mb-3">
                <UploadCloud size={24} />
              </div>
              <p className="dd-text-sm dd-font-bold dd-text-gray-600">{t('admin.messages.click_upload_images', 'Click to upload images')}</p>
              <p className="dd-text-[10px] dd-text-gray-400 dd-mt-1">{t('admin.messages.image_limits', 'JPG, JPEG, PNG, WebP up to 2MB')}</p>
            </div>
          ) : (
            <div className="dd-grid dd-grid-cols-2 sm:dd-grid-cols-3 dd-gap-2">
              {previews.map((src, idx) => (
                <div key={idx} className="dd-relative dd-aspect-square dd-rounded-xl dd-overflow-hidden dd-border dd-border-gray-100">
                  <img src={src} alt={t('common.preview', 'Preview')} className="dd-w-full dd-h-full dd-object-cover" />
                  <button onClick={() => removeFile(idx)} disabled={isUploading} className="dd-absolute dd-top-1 dd-right-1 dd-p-1 dd-bg-black/50 hover:dd-bg-red-500 dd-text-white dd-rounded-full">
                    <X size={10} />
                  </button>
                </div>
              ))}
              <button onClick={() => fileInputRef.current?.click()} disabled={isUploading} className="dd-aspect-square dd-rounded-xl dd-border-2 dd-border-dashed dd-border-gray-200 dd-flex dd-flex-col dd-items-center dd-justify-center dd-text-gray-400 hover:dd-text-indigo-500 hover:dd-border-indigo-200 hover:dd-bg-gray-50 dd-transition-all disabled:dd-opacity-50">
                <Plus size={20} />
                <span className="dd-text-[10px] dd-font-bold dd-mt-1">{t('common.add', 'Add')}</span>
              </button>
            </div>
          )}

          <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="image/jpeg,image/png,image/webp" className="dd-hidden" />
          {error && <div className="dd-mt-2 dd-text-[10px] dd-text-rose-600 dd-font-bold">{error}</div>}
          {isUploading && (
            <div className="dd-absolute dd-inset-0 dd-bg-white/90 dd-backdrop-blur-[2px] dd-z-10 dd-flex dd-flex-col dd-items-center dd-justify-center">
              <div className="dd-w-16 dd-h-16 dd-relative dd-flex dd-items-center dd-justify-center dd-mb-4">
                <svg className="dd-w-full dd-h-full dd-transform -dd-rotate-90">
                  <circle cx="32" cy="32" r="28" stroke="#e2e8f0" strokeWidth="4" fill="none" />
                  <circle cx="32" cy="32" r="28" stroke="#4f46e5" strokeWidth="4" fill="none" strokeDasharray="175.9" strokeDashoffset={175.9 - (175.9 * uploadProgress) / 100} className="dd-transition-all dd-duration-300 dd-ease-linear" />
                </svg>
                <span className="dd-absolute dd-text-xs dd-font-bold dd-text-indigo-600">{Math.round(uploadProgress)}%</span>
              </div>
              <p className={`dd-text-sm dd-font-bold ${isProcessing ? 'dd-text-blue-600' : 'dd-text-green-600'}`}>
                {isProcessing ? t('admin.messages.processing_files', 'Processing files...') : t('customer.attachments.uploading', 'Uploading files...')}
              </p>
            </div>
          )}
        </div>
        <div className="dd-p-3 dd-border-t dd-border-gray-50 dd-bg-gray-50 dd-flex dd-justify-between dd-items-center">
          <span className="dd-text-[10px] dd-text-gray-400 dd-font-medium">{selectedFiles.length > 0 ? `${selectedFiles.length} ${t('admin.messages.selected_images', 'selected images')}` : ''}</span>
          <button onClick={handleSend} disabled={selectedFiles.length === 0 || isUploading} className="dd-flex dd-items-center dd-gap-2 dd-px-4 dd-py-2 dd-bg-indigo-600 dd-text-white dd-rounded-xl dd-text-xs dd-font-bold dd-shadow-lg dd-shadow-indigo-200 hover:dd-bg-indigo-700 disabled:dd-opacity-50 disabled:dd-cursor-not-allowed">
            <span>{t('common.send', 'Send')}</span>
            <Send size={12} />
          </button>
        </div>
        <div className="dd-absolute -dd-bottom-2 dd-left-28 dd-w-4 dd-h-4 dd-bg-white dd-border-b dd-border-r dd-border-gray-100 dd-transform dd-rotate-45"></div>
      </div>
    </div>
  )
}

export const ImageLightbox: React.FC<{ items: { id: number; url: string }[]; index: number; onClose: () => void; onPrev: () => void; onNext: () => void }> = ({ items, index, onClose, onPrev, onNext }) => {
  const src = items[index]?.url || ''
  return (
    <div className="dd-fixed dd-inset-0 dd-z-[120] dd-flex dd-items-center dd-justify-center dd-p-4">
      <div className="dd-absolute dd-inset-0 dd-bg-gray-900/80" onClick={onClose}></div>
      <div className="dd-relative dd-bg-white dd-rounded-3xl dd-shadow-2xl dd-overflow-hidden dd-max-w-3xl dd-w-full">
        <div className="dd-flex dd-justify-between dd-items-center dd-p-3 dd-border-b dd-border-gray-100">
          <span className="dd-text-xs dd-font-bold dd-text-gray-500">{t('customer.image_preview.title', 'Image Preview')}</span>
          <button onClick={onClose} className="dd-p-1 dd-rounded-full hover:dd-bg-gray-200 dd-text-gray-400 hover:dd-text-gray-700 dd-transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="dd-relative dd-bg-black">
          <img src={src} alt={t('common.preview', 'Preview')} className="dd-w-full dd-max-h-[70vh] dd-object-contain dd-bg-black" />
          {items.length > 1 && (
            <div className="dd-absolute dd-inset-y-0 dd-left-0 dd-right-0 dd-flex dd-justify-between dd-items-center">
              <button onClick={onPrev} className="dd-p-2 dd-m-2 dd-rounded-full dd-bg-black/40 dd-text-white hover:dd-bg-black/60">
                <ChevronLeft size={20} />
              </button>
              <button onClick={onNext} className="dd-p-2 dd-m-2 dd-rounded-full dd-bg-black/40 dd-text-white hover:dd-bg-black/60">
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export type EmojiPickerPopoverProps = { onEmojiClick: (emojiData: EmojiClickData) => void; onClose: () => void }

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({ onEmojiClick, onClose }) => {
  return (
    <div className="dd-absolute dd-bottom-full dd-left-0 dd-mb-4 dd-z-50 dd-animate-in dd-fade-in dd-slide-in-from-bottom-4 dd-duration-300 dd-w-[min(24rem,calc(100vw-2rem))]">
      <div className="dd-bg-white dd-rounded-3xl dd-shadow-2xl dd-shadow-indigo-500/10 dd-border dd-border-gray-100 dd-relative dd-overflow-hidden">
        <div className="dd-flex dd-justify-between dd-items-center dd-p-3 dd-border-b dd-border-gray-50 dd-bg-gray-50/50 dd-backdrop-blur-sm">
          <span className="dd-text-xs dd-font-bold dd-text-gray-500 dd-pr-2">{t('customer.emoji.title', 'Choose your reaction')}</span>
          <button onClick={onClose} className="dd-p-1 dd-rounded-full hover:dd-bg-gray-200 dd-text-gray-400 hover:dd-text-gray-700 dd-transition-colors">
            <X size={14} />
          </button>
        </div>
        <div className="emoji-picker-wrapper">
          <EmojiPicker
            onEmojiClick={onEmojiClick}
            autoFocusSearch={false}
            theme={Theme.LIGHT}
            searchPlaceHolder={t('admin.messages.search_emoji', 'Search emoji...')}
            width="100%"
            height={400}
            lazyLoadEmojis={true}
            emojiStyle={EmojiStyle.APPLE}
            skinTonesDisabled={true}
            previewConfig={{ showPreview: false }}
            style={{ border: 'none', borderRadius: '0 0 1.5rem 1.5rem' }}
          />
        </div>
        <div className="dd-absolute -dd-bottom-2 dd-left-6 dd-w-4 dd-h-4 dd-bg-white dd-border-b dd-border-r dd-border-gray-100 dd-transform dd-rotate-45"></div>
      </div>
      <style>{`
        .emoji-picker-wrapper .epr-body::-webkit-scrollbar { width: 4px; }
        .emoji-picker-wrapper .epr-body::-webkit-scrollbar-thumb { background-color: #e2e8f0; border-radius: 10px; }
        .emoji-picker-wrapper .epr-search-container input { font-family: inherit; text-align: right; }
      `}</style>
    </div>
  )
}
