export type Overview = {
  customers_count: number
  active_sessions_count: number
  sessions_total: number
  messages_total: number
  loyalty_points_total: number
  loyalty_points_available: number
  loyalty_points_earned_total: number
  loyalty_points_spent_total: number
  banned_customers_count: number
  smtp_configured: boolean
  // Phase 12: `license_present` removed with the license block (paid add-on concern).
}

export type SeriesPoint = { date: string; value: number }
export type StackedSeriesRow = { date: string; values: Record<string, number> }

export type Stats = {
  customers_new: SeriesPoint[]
  sessions_new: SeriesPoint[]
  messages_new: SeriesPoint[]
  loyalty_points_sum: SeriesPoint[]
  loyalty_earned: SeriesPoint[]
  loyalty_spent: SeriesPoint[]
  messages_by_sender: StackedSeriesRow[]
  message_senders: string[]
  totals: {
    customers: number
    sessions: number
    messages: number
    loyalty_points: number
    loyalty_points_earned: number
    loyalty_points_spent: number
  }
  prev_totals: {
    customers: number
    sessions: number
    messages: number
    loyalty_points: number
  }
}

export type DailyMetric = {
  date: string;
  value: number;
}

export type LoyaltyMetric = {
  date: string;
  given: number;
  redeemed: number;
}

export interface StatCardProps {
  title: string;
  value: string | number;
  trend?: number;
  trendLabel?: string;
  icon: any;
  color: 'indigo' | 'emerald' | 'amber' | 'rose' | 'blue' | 'purple';
  warning?: boolean;
  warningTooltip?: string;
}
