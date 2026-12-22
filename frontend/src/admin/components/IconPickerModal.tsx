import React, { useState, useMemo } from 'react'
import {
  Search, X,
  Star, Heart, Shield, ShieldCheck, Lock, Check, Gift, Zap, Crown, Gem, Trophy, Sparkles, Flame, Leaf, Cloud, Moon, Sunrise, Smile, ThumbsUp, Award, BadgeCheck, Verified, CheckCircle,
  TrendingUp, Users, UserPlus, Rocket, Target, Lightbulb,
  ShoppingBag, ShoppingCart, CreditCard, Phone, Mail, MessageCircle, MessageSquare, Headphones, Bell, Megaphone, Navigation,
  Tag, Truck, RefreshCcw, Package, Store, Percent, BadgePercent, Wallet, Banknote, Receipt, Briefcase, Building2,
  type LucideIcon,
} from 'lucide-react'
import { t } from '../../shared/i18n'

type IconCategory = 'commerce' | 'trust' | 'communication' | 'engagement'

type IconOption = {
  name: string
  icon: LucideIcon
  category: IconCategory
}

const ICONS: IconOption[] = [
  // Commerce (التجارة والمتجر)
  { name: 'shoppingBag', icon: ShoppingBag, category: 'commerce' },
  { name: 'shoppingCart', icon: ShoppingCart, category: 'commerce' },
  { name: 'store', icon: Store, category: 'commerce' },
  { name: 'tag', icon: Tag, category: 'commerce' },
  { name: 'truck', icon: Truck, category: 'commerce' },
  { name: 'package', icon: Package, category: 'commerce' },
  { name: 'creditCard', icon: CreditCard, category: 'commerce' },
  { name: 'wallet', icon: Wallet, category: 'commerce' },
  { name: 'banknote', icon: Banknote, category: 'commerce' },
  { name: 'receipt', icon: Receipt, category: 'commerce' },
  { name: 'percent', icon: Percent, category: 'commerce' },
  { name: 'badgePercent', icon: BadgePercent, category: 'commerce' },
  { name: 'refreshCcw', icon: RefreshCcw, category: 'commerce' },
  { name: 'briefcase', icon: Briefcase, category: 'commerce' },
  { name: 'building2', icon: Building2, category: 'commerce' },
  { name: 'trendingUp', icon: TrendingUp, category: 'commerce' },
  { name: 'target', icon: Target, category: 'commerce' },
  { name: 'rocket', icon: Rocket, category: 'commerce' },
  { name: 'lightbulb', icon: Lightbulb, category: 'commerce' },

  // Trust (الثقة والجودة والأمان)
  { name: 'shield', icon: Shield, category: 'trust' },
  { name: 'shieldCheck', icon: ShieldCheck, category: 'trust' },
  { name: 'lock', icon: Lock, category: 'trust' },
  { name: 'check', icon: Check, category: 'trust' },
  { name: 'badgeCheck', icon: BadgeCheck, category: 'trust' },
  { name: 'verified', icon: Verified, category: 'trust' },
  { name: 'checkCircle', icon: CheckCircle, category: 'trust' },
  { name: 'award', icon: Award, category: 'trust' },
  { name: 'crown', icon: Crown, category: 'trust' },
  { name: 'gem', icon: Gem, category: 'trust' },
  { name: 'trophy', icon: Trophy, category: 'trust' },
  { name: 'zap', icon: Zap, category: 'trust' },
  { name: 'sparkles', icon: Sparkles, category: 'trust' },

  // Communication (التواصل والدعم)
  { name: 'phone', icon: Phone, category: 'communication' },
  { name: 'mail', icon: Mail, category: 'communication' },
  { name: 'messageCircle', icon: MessageCircle, category: 'communication' },
  { name: 'messageSquare', icon: MessageSquare, category: 'communication' },
  { name: 'headphones', icon: Headphones, category: 'communication' },
  { name: 'bell', icon: Bell, category: 'communication' },
  { name: 'megaphone', icon: Megaphone, category: 'communication' },
  { name: 'users', icon: Users, category: 'communication' },
  { name: 'userPlus', icon: UserPlus, category: 'communication' },

  // Engagement (التفاعل والإعجاب)
  { name: 'star', icon: Star, category: 'engagement' },
  { name: 'heart', icon: Heart, category: 'engagement' },
  { name: 'thumbsUp', icon: ThumbsUp, category: 'engagement' },
  { name: 'gift', icon: Gift, category: 'engagement' },
  { name: 'smile', icon: Smile, category: 'engagement' },
  { name: 'flame', icon: Flame, category: 'engagement' },
  { name: 'sunrise', icon: Sunrise, category: 'engagement' },
  { name: 'moon', icon: Moon, category: 'engagement' },
  { name: 'cloud', icon: Cloud, category: 'engagement' },
  { name: 'leaf', icon: Leaf, category: 'engagement' },
  { name: 'navigation', icon: Navigation, category: 'engagement' },
]

type Props = {
  isOpen: boolean
  selectedIcon?: string
  onSelect: (iconName: string) => void
  onClose: () => void
}

export default function IconPickerModal({ isOpen, selectedIcon, onSelect, onClose }: Props) {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | IconCategory>('all')

  const filteredIcons = useMemo(() => {
    let icons = ICONS
    if (activeCategory !== 'all') {
      icons = icons.filter(i => i.category === activeCategory)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      icons = icons.filter(i => i.name.toLowerCase().includes(q))
    }
    return icons
  }, [searchQuery, activeCategory])

  if (!isOpen) return null

  return (
    <div className="dd-fixed dd-inset-0 dd-z-[100] dd-flex dd-items-center dd-justify-center dd-p-4" style={{ fontFamily: "'Cairo', sans-serif" }}>
      {/* Backdrop */}
      <div className="dd-absolute dd-inset-0 dd-backdrop-blur-sm" style={{ background: 'rgba(28, 24, 21, .45)' }} onClick={onClose} />

      {/* Modal */}
      <div
        className="dd-relative dd-w-full dd-max-w-lg dd-max-h-[80vh] dd-flex dd-flex-col dd-overflow-hidden"
        style={{
          background: '#fff',
          borderRadius: 18,
          border: '1px solid var(--clr-edge-soft, #CBBBA0)',
          boxShadow: '3px 3px 0 rgba(28, 24, 21, .14), 0 24px 60px -18px rgba(28, 24, 21, .45)',
        }}
      >
        {/* Header */}
        <div
          className="dd-flex dd-items-center dd-justify-between dd-px-6 dd-py-4"
          style={{ borderBottom: '1.5px dashed #E9DFC9', background: '#FFFDF6' }}
        >
          <h3 className="dd-text-lg dd-font-extrabold" style={{ color: 'var(--clr-ink, #1C1815)' }}>
            {t('admin.iconPicker.title', 'Select Icon')}
          </h3>
          <button
            onClick={onClose}
            className="dd-border dd-cursor-pointer dd-grid dd-place-items-center dd-transition-all"
            style={{ width: 34, height: 34, borderRadius: 10, background: '#fff', color: 'var(--clr-muted, #837A70)', boxShadow: '1px 1px 0 rgba(28, 24, 21, .12)' }}
          >
            <X className="dd-w-5 dd-h-5" />
          </button>
        </div>

        {/* Search & Filter */}
        <div className="dd-px-6 dd-py-4 dd-space-y-3" style={{ borderBottom: '1px solid #E9DFC9' }}>
          {/* Search */}
          <div className="dd-relative">
            <Search className="dd-absolute dd-left-3 dd-top-1/2 dd--translate-y-1/2 dd-w-4 dd-h-4" style={{ color: 'var(--clr-muted, #837A70)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('admin.iconPicker.searchPlaceholder', 'Search icons...')}
              className="dd-w-full dd-pl-10 dd-pr-4 dd-py-2.5 dd-text-sm dd-font-bold"
              style={{
                borderRadius: 12,
                border: '1px solid #E9DFC9',
                background: '#fff',
                color: 'var(--clr-ink, #1C1815)',
                outline: 'none',
                transition: 'border-color .15s, box-shadow .15s',
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--clr-coral, #FF6B35)'; e.currentTarget.style.boxShadow = '0 0 0 3px rgba(255, 107, 53, .16)' }}
              onBlur={(e) => { e.currentTarget.style.borderColor = '#E9DFC9'; e.currentTarget.style.boxShadow = 'none' }}
            />
          </div>

          {/* Category Tabs */}
          <div className="dd-flex dd-flex-wrap dd-gap-2">
            {[
              { key: 'all', label: t('common.all', 'All') },
              { key: 'commerce', label: t('admin.iconPicker.category.commerce', 'Commerce') },
              { key: 'trust', label: t('admin.iconPicker.category.trust', 'Trust') },
              { key: 'communication', label: t('admin.iconPicker.category.communication', 'Communication') },
              { key: 'engagement', label: t('admin.iconPicker.category.engagement', 'Engagement') },
            ].map((cat) => (
              <button
                key={cat.key}
                onClick={() => setActiveCategory(cat.key as any)}
                className="dd-cursor-pointer dd-text-xs dd-font-extrabold"
                style={{
                  padding: '6px 13px',
                  borderRadius: 10,
                  transition: 'all .15s',
                  background: activeCategory === cat.key ? 'var(--clr-ink, #1C1815)' : 'var(--clr-sand, #F4EBD6)',
                  color: activeCategory === cat.key ? '#FBF6EC' : 'var(--clr-ink-soft, #5B544D)',
                  boxShadow: activeCategory === cat.key ? '1.5px 1.5px 0 rgba(28, 24, 21, .3)' : 'none',
                }}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Icons Grid */}
        <div className="dd-flex-1 dd-overflow-y-auto dd-p-6">
          {filteredIcons.length === 0 ? (
            <div className="dd-text-center dd-py-8 dd-font-bold" style={{ color: 'var(--clr-muted, #837A70)' }}>
              {t('admin.iconPicker.noResults', 'No icons found')}
            </div>
          ) : (
            <div className="dd-grid dd-grid-cols-6 dd-gap-3">
              {filteredIcons.map((iconOption) => {
                const IconComponent = iconOption.icon
                const isSelected = selectedIcon === iconOption.name
                return (
                  <button
                    key={iconOption.name}
                    onClick={() => onSelect(iconOption.name)}
                    className="dd-flex dd-flex-col dd-items-center dd-gap-2 dd-p-3 dd-cursor-pointer"
                    style={{
                      borderRadius: 13,
                      transition: 'all .15s',
                      background: isSelected ? 'var(--clr-coral-soft, #FFE3D6)' : '#FFFDF6',
                      border: isSelected ? '1px solid var(--clr-coral-deep, #D94E1F)' : '1px solid #E9DFC9',
                      color: isSelected ? 'var(--clr-coral-deep, #D94E1F)' : 'var(--clr-ink-soft, #5B544D)',
                      boxShadow: isSelected ? '2px 2px 0 rgba(28, 24, 21, .14)' : 'none',
                    }}
                    title={iconOption.name}
                  >
                    <IconComponent className="dd-w-6 dd-h-6" />
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="dd-px-6 dd-py-4 dd-flex dd-justify-between dd-items-center"
          style={{ borderTop: '1.5px dashed #E9DFC9', background: '#FFFDF6' }}
        >
          <span className="dd-tpl-mono" style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 10.5, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--clr-muted, #837A70)', fontWeight: 700 }}>
            {filteredIcons.length} {t('admin.iconPicker.iconsCount', 'icons')}
          </span>
          <div className="dd-flex dd-gap-2">
            <button
              onClick={onClose}
              className="dd-tpl-btn dd-border dd-cursor-pointer"
              style={{ padding: '8px 16px' }}
            >
              {t('common.cancel', 'Cancel')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Helper to get icon component by name
export function getIconByName(name: string): LucideIcon | undefined {
  const found = ICONS.find(i => i.name === name)
  return found?.icon
}

// List of available icon names for type safety
export const AVAILABLE_ICONS = ICONS.map(i => i.name)
