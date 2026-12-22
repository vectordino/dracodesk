/**
 * DeletionPendingProps — properties shared by every per-template
 * "account scheduled for deletion" modal (rendered inside Auth.tsx).
 */
export type DeletionPendingProps = {
  open: boolean
  scheduledFor: string | null
  cancelling: boolean
  error: string
  onConfirm: () => void
  onNotNow: () => void
}