export type TabId =
  | 'orders'
  | 'favorites'
  | 'rewards'
  | 'coupons'
  | 'support'
  | 'profile';

export interface TabMeta {
  id: TabId;
  label: string;
  short: string;
}
