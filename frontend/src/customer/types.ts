export type MessageItem = {
  id: number
  sender: 'admin' | 'customer'
  body: string | null
  created_at: string
  attachments: { id: number; url: string }[]
}

export type Coupon = {
  id: number
  code: string
  type: string
  value: number
  description: string
  expires_at: string | null
  status: 'active' | 'expired'
  usage_mode?: string
  can_use: boolean
  time_left?: string | null
  redemption_count?: number
  created_at?: string | null
  source?: 'standard' | 'loyalty_points' | string
  is_loyalty_coupon?: boolean
}

export type LoyaltyTxn = {
  id: number
  points: number
  type: 'earned' | 'spent'
  note: string | null
  created_at: string
  ref_type?: string | null
  ref_key?: string | null
  coupon_code?: string | null
  coupon_value?: number | null
  coupon_is_used?: number | null
  coupon_expires_at?: string | null
}

export type LoyaltyCoupon = {
  id: number
  code: string
  value: number
  expires_at: string | null
  created_at: string | null
  // Server-computed from the same expression as the checkout gate
  // (includes/woocommerce/integration.php:269), so `can_use: false` means the
  // code will actually be refused at checkout. Expired coupons are still
  // listed on purpose - the reward panels badge them instead of hiding them.
  status?: 'active' | 'expired'
  can_use?: boolean
  is_used?: number
}

export type FavoriteItem = {
  id: number
  permalink?: string
  type?: string
  purchasable?: boolean
  name: string
  price: number
  originalPrice?: number
  image: string
  rating: number
  reviews: number
  inStock: boolean
  category: string
}

export type CustomerProfile = {
  id: number
  name: string
  email: string | null
  phone: string | null
  language: string
  registered_at: string
  avatar: string | null
}

export type CountryOption = { code: string; name: string }
export type StateOption = { code: string; name: string }

export type WcShipping = {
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

export type CustomerOrderItem = { id: number; name: string; quantity: number; total: number; image: string | null }

export type CustomerOrderShipping = {
  first_name: string
  last_name: string
  company: string
  email: string
  phone: string
  address_1: string
  address_2: string
  city: string
  state: string
  postcode: string
  country: string
}

export type CustomerOrder = {
  id: number
  order_number: string
  status: string
  status_label: string
  tracking_stage: string
  tracking_stage_label: string
  tracking_stage_color: string
  date_created: string
  total: number
  subtotal: number
  shipping_total: number
  discount_total: number
  tax_total: number
  currency_symbol: string
  items: CustomerOrderItem[]
  items_count: number
  customer_note: string
  shipping?: CustomerOrderShipping
}
