import { Coupon, CustomerOrder, FavoriteItem, LoyaltyCoupon, LoyaltyTxn, MessageItem } from './types'
import { normalizeLang, translateForLang } from '../shared/i18n'
import previewHeadphones from '../assets/previews/dashboard-headphones.webp'
import previewWatch from '../assets/previews/dashboard-watch.webp'
import previewPerfume from '../assets/previews/dashboard-perfume.webp'
import previewBag from '../assets/previews/dashboard-bag.webp'
import previewCamera from '../assets/previews/dashboard-camera.webp'
import previewSmartwatch from '../assets/previews/dashboard-smartwatch.webp'
import previewSneakers from '../assets/previews/dashboard-sneakers.webp'

export const DASHBOARD_PREVIEW_TOKEN = 'dracodesk-dashboard-preview-token'

function isoNowMinus(minutes: number) {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString()
}

function svgDataUri(label: string, from: string, to: string) {
  const safe = String(label || '').replace(/[&<>"']/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="480" height="360" rx="36" fill="url(#g)"/><circle cx="408" cy="72" r="72" fill="rgba(255,255,255,.12)"/><circle cx="72" cy="306" r="88" fill="rgba(255,255,255,.10)"/><text x="40" y="188" fill="white" font-size="34" font-family="Arial, sans-serif" font-weight="700">${safe}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// Bundled demo product photos (see assets/previews/CREDITS.txt). They are local
// so the live preview never contacts an external image service.
function previewPhoto(src: string) {
  return src
}

const PREVIEW_IMAGES: Record<string, string> = {
  headphones: previewHeadphones,
  watch: previewWatch,
  perfume: previewPerfume,
  bag: previewBag,
  camera: previewCamera,
  smartwatch: previewSmartwatch,
  sneakers: previewSneakers,
}

type PreviewState = {
  unread: number
  profile: {
    name: string
    email: string
    phone: string
    language: string
    avatar: string
  }
  shipping: {
    first_name: string
    last_name: string
    company: string
    address_1: string
    address_2: string
    city: string
    state: string
    postcode: string
    country: string
  }
  messages: MessageItem[]
  orders: CustomerOrder[]
  coupons: Coupon[]
  loyalty: {
    balance: number
    lifetimeEarned: number
    redeemPointsPerCurrency: number
    redeemMinPoints: number
    transactions: LoyaltyTxn[]
    coupons: LoyaltyCoupon[]
  }
  favorites: FavoriteItem[]
  nextMessageId: number
  nextCouponId: number
  nextTxnId: number
}

function createInitialState(localeInput?: string): PreviewState {
  const locale = normalizeLang(String(localeInput || 'ar'))
  const tr = (key: string, fallback?: string) => translateForLang(locale, key, fallback)
  const cfg = typeof window !== 'undefined' ? ((window as any).DracoDeskPro || {}) : {}
  const previewCurrency = String(cfg.currencySymbol || cfg.currencyCode || '')
  const avatar = svgDataUri('MH', '#6366f1', '#a855f7')
  const messages: MessageItem[] = [
    { id: 1, sender: 'admin', body: tr('customer.preview.api.welcome_back', 'Welcome back, Mariam. Your VIP dashboard preview is ready.'), created_at: isoNowMinus(180), attachments: [] },
    { id: 2, sender: 'customer', body: tr('customer.preview.api.delivery_question', 'Great. Can I check the delivery timeline for my latest order?'), created_at: isoNowMinus(170), attachments: [] },
    { id: 3, sender: 'admin', body: tr('customer.preview.api.delivery_answer', 'Yes, order #2048 is scheduled for delivery tomorrow at 09:30.'), created_at: isoNowMinus(160), attachments: [] },
    { id: 4, sender: 'admin', body: tr('customer.preview.api.coupon_notice', 'We also activated a premium coupon on your account.'), created_at: isoNowMinus(120), attachments: [] },
  ]

  const orders: CustomerOrder[] = [
    {
      id: 2048,
      order_number: '2048',
      status: 'processing',
      status_label: tr('common.processing', 'Processing'),
      tracking_stage: 'out_for_delivery',
      tracking_stage_label: tr('common.out_delivery', 'Out for delivery'),
      tracking_stage_color: '#10b981',
      date_created: isoNowMinus(720),
      total: 640,
      subtotal: 640,
      shipping_total: 0,
      discount_total: 0,
      tax_total: 0,
      currency_symbol: previewCurrency,
      items: [
        { id: 11, name: tr('customer.preview.api.product_wellness_box', 'Wireless Headphones'), quantity: 1, total: 320, image: previewPhoto(PREVIEW_IMAGES.headphones) },
        { id: 12, name: tr('customer.preview.api.product_crystal_care', 'Classic Watch'), quantity: 2, total: 320, image: previewPhoto(PREVIEW_IMAGES.watch) },
      ],
      items_count: 3,
      customer_note: tr('customer.preview.api.note_reception', 'Leave the package at reception if unavailable.'),
      shipping: {
        first_name: 'Mariam',
        last_name: 'Hassan',
        company: '',
        email: 'mariam@example.com',
        phone: '+966550001122',
        address_1: tr('customer.preview.api.shipping_address', 'Olaya District, Street 22, Building 14'),
        address_2: '',
        city: 'Riyadh',
        state: 'Riyadh',
        postcode: '12214',
        country: 'SA',
      },
    },
    {
      id: 2033,
      order_number: '2033',
      status: 'completed',
      status_label: tr('common.completed', 'Completed'),
      tracking_stage: 'delivered',
      tracking_stage_label: tr('common.completed', 'Delivered'),
      tracking_stage_color: '#22c55e',
      date_created: isoNowMinus(2880),
      total: 180,
      subtotal: 180,
      shipping_total: 0,
      discount_total: 0,
      tax_total: 0,
      currency_symbol: previewCurrency,
      items: [
        { id: 21, name: tr('customer.preview.api.product_pickup_bundle', 'Leather Handbag'), quantity: 1, total: 180, image: previewPhoto(PREVIEW_IMAGES.bag) },
      ],
      items_count: 1,
      customer_note: '',
    },
    {
      id: 2019,
      order_number: '2019',
      status: 'cancelled',
      status_label: tr('customer.orders.status.refunded', 'Refunded'),
      tracking_stage: 'cancelled',
      tracking_stage_label: tr('common.cancelled', 'Cancelled'),
      tracking_stage_color: '#ef4444',
      date_created: isoNowMinus(8640),
      total: 950,
      subtotal: 950,
      shipping_total: 0,
      discount_total: 0,
      tax_total: 0,
      currency_symbol: previewCurrency,
      items: [
        { id: 31, name: tr('customer.preview.api.product_travel_pack', 'Digital Camera'), quantity: 1, total: 950, image: previewPhoto(PREVIEW_IMAGES.camera) },
      ],
      items_count: 1,
      customer_note: tr('customer.preview.api.refund_note', 'Refund completed to original payment method.'),
    },
  ]

  const coupons: Coupon[] = [
    { id: 1, code: 'SPRING25', type: 'percent', value: 25, description: tr('customer.preview.coupon_spring_meta', '25% off selected collections'), expires_at: isoNowMinus(-43200), status: 'active', can_use: true, time_left: tr('customer.preview.api.six_days', '6 days'), source: 'standard', is_loyalty_coupon: false },
    { id: 2, code: 'VIPFREE', type: 'fixed', value: 35, description: tr('customer.preview.api.vip_free_shipping', 'VIP free shipping and service credit'), expires_at: isoNowMinus(-86400), status: 'active', can_use: true, time_left: tr('customer.preview.api.twelve_days', '12 days'), source: 'standard', is_loyalty_coupon: false },
    { id: 3, code: 'ARCHIVE10', type: 'percent', value: 10, description: tr('customer.preview.api.archive_offer', 'Archive member offer'), expires_at: isoNowMinus(1440), status: 'expired', can_use: false, source: 'standard', is_loyalty_coupon: false },
  ]

  const loyaltyTransactions: LoyaltyTxn[] = [
    { id: 1, points: 850, type: 'earned', note: tr('customer.preview.api.loyalty_order_reward', 'Order #2048 loyalty reward'), created_at: isoNowMinus(720) },
    { id: 2, points: 220, type: 'earned', note: tr('customer.preview.api.vip_bonus_campaign', 'VIP bonus campaign'), created_at: isoNowMinus(1600) },
    { id: 3, points: 300, type: 'spent', note: 'redeem_loyalty_coupon', created_at: isoNowMinus(2200), coupon_code: 'LOYAL-30', coupon_value: 30 },
    { id: 4, points: 1710, type: 'earned', note: tr('customer.preview.api.lifetime_sync', 'Lifetime purchases sync'), created_at: isoNowMinus(5400) },
  ]

  const loyaltyCoupons: LoyaltyCoupon[] = [
    { id: 1, code: 'LOYAL-30', value: 30, expires_at: isoNowMinus(-10080), created_at: isoNowMinus(2200) },
    { id: 2, code: 'GOLD-15', value: 15, expires_at: isoNowMinus(-14400), created_at: isoNowMinus(3400) },
  ]

  const favorites: FavoriteItem[] = [
    { id: 101, name: tr('customer.preview.favorite_fragrance', 'Luxury Fragrance Set'), price: 240, originalPrice: 275, image: previewPhoto(PREVIEW_IMAGES.perfume), rating: 4.9, reviews: 128, inStock: true, category: tr('customer.preview.api.category_beauty', 'Beauty'), permalink: '#', type: 'simple', purchasable: true },
    { id: 102, name: tr('customer.preview.favorite_skincare', 'Smart Watch'), price: 190, originalPrice: 220, image: previewPhoto(PREVIEW_IMAGES.smartwatch), rating: 4.8, reviews: 84, inStock: true, category: tr('customer.preview.api.category_electronics', 'Electronics'), permalink: '#', type: 'simple', purchasable: true },
    { id: 103, name: tr('customer.preview.favorite_bundle', 'Running Shoes'), price: 310, originalPrice: 360, image: previewPhoto(PREVIEW_IMAGES.sneakers), rating: 4.7, reviews: 66, inStock: false, category: tr('customer.preview.api.category_lifestyle', 'Lifestyle'), permalink: '#', type: 'simple', purchasable: false },
  ]

  return {
    unread: 3,
    profile: {
      name: 'Mariam Hassan',
      email: 'mariam@example.com',
      phone: '+966550001122',
      language: 'ar',
      avatar,
    },
    shipping: {
      first_name: 'Mariam',
      last_name: 'Hassan',
      company: '',
      address_1: 'Olaya District, Street 22, Building 14',
      address_2: '',
      city: 'Riyadh',
      state: 'Riyadh',
      postcode: '12214',
      country: 'SA',
    },
    messages,
    orders,
    coupons,
    loyalty: {
      balance: 2480,
      lifetimeEarned: 6080,
      redeemPointsPerCurrency: 10,
      redeemMinPoints: 100,
      transactions: loyaltyTransactions,
      coupons: loyaltyCoupons,
    },
    favorites,
    nextMessageId: 5,
    nextCouponId: 3,
    nextTxnId: 5,
  }
}

function jsonResponse(data: any, init?: ResponseInit) {
  return new Response(JSON.stringify(data), {
    status: init?.status || 200,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
}

function getRequestUrl(input: RequestInfo | URL) {
  if (typeof input === 'string') return new URL(input, window.location.origin)
  if (input instanceof URL) return input
  return new URL(input.url, window.location.origin)
}

function buildProfilePayload(state: PreviewState) {
  return {
    name: state.profile.name,
    email: state.profile.email,
    phone: state.profile.phone,
    language: state.profile.language,
    avatar: state.profile.avatar,
  }
}

export function installDashboardPreviewFetchMock() {
  const originalFetch = window.fetch.bind(window)
  const cfg = (window as any).DracoDeskPro || {}
  const state = createInitialState(String(cfg.locale || cfg.lang || 'ar'))

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = getRequestUrl(input)
    const path = url.pathname
    const method = String(init?.method || (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET') || 'GET').toUpperCase()

    if (!path.includes('/dracodesk/v1/')) {
      return originalFetch(input as any, init)
    }

    if (path.includes('/dracodesk/v1/interface/settings')) {
      return jsonResponse({ success: true, data: { dashboard_tabs: [
        { id: 'messages', enabled: 1 },
        { id: 'orders', enabled: 1 },
        { id: 'coupons', enabled: 1 },
        { id: 'rewards', enabled: 1 },
        { id: 'favorites', enabled: 1 },
        { id: 'details', enabled: 1 },
      ] } })
    }

    if (path.includes('/dracodesk/v1/customer/messages/unread_count')) {
      return jsonResponse({ success: true, data: { count: state.unread } })
    }

    if (path.includes('/dracodesk/v1/customer/messages/mark_seen')) {
      state.unread = 0
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/customer/messages') && method === 'GET') {
      const sinceId = parseInt(String(url.searchParams.get('since_id') || '0'), 10) || 0
      const items = sinceId > 0 ? state.messages.filter((item) => item.id > sinceId) : state.messages
      return jsonResponse({ success: true, data: { items } })
    }

    if (path.includes('/dracodesk/v1/customer/messages') && method === 'POST') {
      const raw = init?.body ? JSON.parse(String(init.body)) : {}
      const item: MessageItem = {
        id: state.nextMessageId++,
        sender: 'customer',
        body: String(raw?.body || '').trim() || translateForLang(String(cfg.locale || cfg.lang || 'ar'), 'customer.preview.api.preview_message', 'Preview message'),
        created_at: new Date().toISOString(),
        attachments: [],
      }
      state.messages.push(item)
      state.unread = 1
      return jsonResponse({ success: true, data: item })
    }

    if (path.includes('/dracodesk/v1/customer/profile') && method === 'GET') {
      return jsonResponse({ success: true, data: buildProfilePayload(state) })
    }

    if (path.includes('/dracodesk/v1/customer/profile') && method === 'POST') {
      const raw = init?.body ? JSON.parse(String(init.body)) : {}
      state.profile = {
        ...state.profile,
        ...(typeof raw?.name === 'string' ? { name: raw.name } : {}),
        ...(typeof raw?.email === 'string' ? { email: raw.email } : {}),
        ...(typeof raw?.phone === 'string' ? { phone: raw.phone } : {}),
        ...(typeof raw?.language === 'string' ? { language: raw.language } : {}),
        ...(typeof raw?.avatar === 'string' ? { avatar: raw.avatar } : {}),
      }
      return jsonResponse({ success: true, data: buildProfilePayload(state) })
    }

    if (path.includes('/dracodesk/v1/customer/shipping') && method === 'GET') {
      return jsonResponse({ success: true, data: { shipping: state.shipping } })
    }

    if (path.includes('/dracodesk/v1/customer/shipping') && method === 'POST') {
      const raw = init?.body ? JSON.parse(String(init.body)) : {}
      if (raw?.shipping && typeof raw.shipping === 'object') {
        state.shipping = { ...state.shipping, ...raw.shipping }
      }
      return jsonResponse({ success: true, data: { shipping: state.shipping } })
    }

    if (path.includes('/dracodesk/v1/customer/locations')) {
      const url = new URL(path, window.location.origin)
      const cc = url.searchParams.get('country') || ''
      const countries: Record<string, string> = { SA: 'Saudi Arabia', AE: 'United Arab Emirates', EG: 'Egypt' }
      if (!cc) {
        return jsonResponse({ success: true, data: { countries, country: '', states: [], has_states: false } })
      }
      const statesMap: Record<string, { code: string; name: string }[]> = {
        SA: [
          { code: 'RY', name: 'Riyadh Province' },
          { code: 'MH', name: 'Makkah Province' },
          { code: 'MD', name: 'Madinah Province' },
          { code: 'AS', name: 'Asir Province' },
          { code: 'EP', name: 'Eastern Province' },
        ],
        AE: [
          { code: 'DXB', name: 'Dubai' },
          { code: 'AUH', name: 'Abu Dhabi' },
          { code: 'SHJ', name: 'Sharjah' },
        ],
        EG: [
          { code: 'C', name: 'Cairo' },
          { code: 'G', name: 'Giza' },
          { code: 'ALX', name: 'Alexandria' },
        ],
      }
      const states = statesMap[cc] || []
      return jsonResponse({ success: true, data: { countries, country: cc, states, has_states: states.length > 0 } })
    }

    if (path.includes('/dracodesk/v1/customer/orders')) {
      return jsonResponse({ success: true, data: { orders: state.orders } })
    }

    if (path.includes('/dracodesk/v1/customer/coupons')) {
      const loyaltyCoupons: Coupon[] = state.loyalty.coupons.map((coupon) => ({
        id: coupon.id,
        code: coupon.code,
        type: 'fixed',
        value: coupon.value,
        description: '',
        expires_at: coupon.expires_at,
        status: coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now() ? 'expired' : 'active',
        can_use: !(coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()),
        created_at: coupon.created_at,
        source: 'loyalty_points',
        is_loyalty_coupon: true,
      }))
      return jsonResponse({ success: true, data: { items: [...loyaltyCoupons, ...state.coupons] } })
    }

    if (path.includes('/dracodesk/v1/customer/loyalty/coupons')) {
      return jsonResponse({ success: true, data: { items: state.loyalty.coupons } })
    }

    if (path.includes('/dracodesk/v1/customer/loyalty/redeem') && method === 'POST') {
      const raw = init?.body ? JSON.parse(String(init.body)) : {}
      const points = parseInt(String(raw?.points || '0'), 10) || 0
      if (points < state.loyalty.redeemMinPoints) {
        return jsonResponse({ success: false, error: 'below_min_points' }, { status: 400 })
      }
      if (points > state.loyalty.balance) {
        return jsonResponse({ success: false, error: 'insufficient_balance' }, { status: 400 })
      }
      const value = Math.round((points / state.loyalty.redeemPointsPerCurrency) * 100) / 100
      const code = `PREVIEW-${state.nextCouponId + 20}`
      state.loyalty.balance -= points
      const coupon = { id: ++state.nextCouponId, code, value, expires_at: isoNowMinus(-10080), created_at: new Date().toISOString() }
      state.loyalty.coupons = [coupon, ...state.loyalty.coupons]
      state.loyalty.transactions = [
        { id: state.nextTxnId++, points, type: 'spent', note: 'redeem_loyalty_coupon', created_at: new Date().toISOString(), coupon_code: code, coupon_value: value },
        ...state.loyalty.transactions,
      ]
      return jsonResponse({ success: true, data: { coupon } })
    }

    if (path.includes('/dracodesk/v1/customer/loyalty')) {
      const page = parseInt(String(url.searchParams.get('page') || '1'), 10) || 1
      const perPage = parseInt(String(url.searchParams.get('per_page') || '20'), 10) || 20
      const start = (page - 1) * perPage
      const items = state.loyalty.transactions.slice(start, start + perPage)
      return jsonResponse({
        success: true,
        data: {
          balance: state.loyalty.balance,
          lifetime_earned: state.loyalty.lifetimeEarned,
          redeem_points_per_currency: state.loyalty.redeemPointsPerCurrency,
          redeem_min_points: state.loyalty.redeemMinPoints,
          transactions: {
            items,
            total: state.loyalty.transactions.length,
          },
        },
      })
    }

    if (path.includes('/dracodesk/v1/customer/favorites/add_to_cart')) {
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/customer/favorites/remove') && method === 'POST') {
      const raw = init?.body ? JSON.parse(String(init.body)) : {}
      const itemId = parseInt(String(raw?.item_id || '0'), 10) || 0
      state.favorites = state.favorites.filter((item) => item.id !== itemId)
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/customer/favorites/clear') && method === 'POST') {
      state.favorites = []
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/customer/favorites')) {
      return jsonResponse({ success: true, data: { items: state.favorites } })
    }

    if (path.includes('/dracodesk/v1/customer/change_password')) {
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/customer/logout')) {
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/customer/upload_attachment')) {
      return jsonResponse({ success: true, attachments: [{ id: Date.now(), url: svgDataUri('Upload', '#8b5cf6', '#ec4899') }] })
    }

    if (path.includes('/dracodesk/v1/my/heartbeat')) {
      return jsonResponse({ success: true })
    }

    if (path.includes('/dracodesk/v1/nonce')) {
      return jsonResponse({ success: true, logged_in: true, nonce: 'preview-nonce' })
    }

    return originalFetch(input as any, init)
  }

  return () => {
    window.fetch = originalFetch
  }
}
