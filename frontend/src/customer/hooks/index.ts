/**
 * نقطة تصدير موحدة لكل الـ Custom Hooks المشتركة
 *
 * يُستورد منها القوالب لتقليل عدد سطور الاستيراد والحفاظ على التنظيم.
 */

export { useCustomerContext, type CustomerContext } from './useCustomerContext'
export { useDashboard, type DashboardHookResult, type InterfaceSettings, type InterfaceTab } from './useDashboard'
export { useProfile, type ProfileHookResult, type ProfileData, type AddressForm } from './useProfile'
export { useOrders, type OrdersHookResult } from './useOrders'
export { useMessages, type MessagesHookResult, type MessageAttachment } from './useMessages'
export { useCoupons, type CouponsHookResult } from './useCoupons'
export { useLoyalty, type LoyaltyHookResult } from './useLoyalty'
export { useFavorites, type FavoritesHookResult } from './useFavorites'
export {
  useTickets,
  type TicketsHookResult,
  type TicketStatus,
  type TicketCategory,
  type TicketAttachment,
  type TicketListItem,
  type TicketMessage,
  type TicketDetail,
} from './useTickets'
export { useLocations, type LocationsHookResult } from './useLocations'
export { usePasswordPolicy } from './usePasswordPolicy'
// `usePhoneSuggestion` was removed in phase 9.7. It existed for one purpose --
// to POST a phone number to `/customer/profile` from an "add your number" modal
// that the customer dashboard opened after login. The profile phone is now
// read-only (set once, at registration, already canonical), so that write is
// refused with `phone_immutable` and the modal had no reachable success path.
// Its sibling `PhoneSuggestionModal` copies (4 customer templates + 1 orphaned
// shared copy) went with it.