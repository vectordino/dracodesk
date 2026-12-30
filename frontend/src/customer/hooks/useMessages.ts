/**
 * useMessages — عدّاد غير المقروء للشات المباشر (المجاني).
 *
 * The full live-chat UI and data layer moved to the DracoDesk Pro add-on
 * (`customer-chat/main` + its own hooks). The free default customer template
 * only needs the unread badge for the Support tab while the chat module is
 * unlocked, so this hook keeps exactly that single read-only call to
 * `GET /customer/messages/unread_count` (the route stays free-transport and
 * still answers module_locked while the chat module is locked).
 *
 * No message listing, sending, attachment upload, heartbeat or polling lives
 * here any more; default Dashboard schedules `refreshUnread()` itself while the
 * support tab is not active.
 */

import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../lib/api'

export type MessageAttachment = { id: number; url: string }

export type MessagesHookResult = {
  unread: number
  refreshUnread: () => Promise<void>
}

export function useMessages(base: string, token: string, enabled: boolean = true): MessagesHookResult {
  const [unread, setUnread] = useState(0)

  const refreshUnread = useCallback(async () => {
    if (!enabled) return
    const res = await apiRequest<{ count?: number }>(base, token, 'dracodesk/v1/customer/messages/unread_count', {
      retryOnAuth: false,
    })
    if (res.ok && res.data && typeof res.data.count === 'number') {
      setUnread(res.data.count)
    }
  }, [base, token, enabled])

  useEffect(() => {
    if (!enabled) {
      setUnread(0)
      return
    }
    void refreshUnread()
  }, [enabled, refreshUnread])

  return { unread, refreshUnread }
}
