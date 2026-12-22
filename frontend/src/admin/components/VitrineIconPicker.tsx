import React, { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { getUiLang, t } from '../../shared/i18n'
import {
  VITRINE_ICONS,
  VITRINE_ICON_CATEGORIES,
  getVitrineIcon,
  resolveVitrineIconName,
  type VitrineIconCategory,
} from './vitrineIcons'

type Props = {
  selectedIcon: string
  onSelect: (iconName: string) => void
}

type CategoryFilter = 'all' | VitrineIconCategory

export default function VitrineIconPicker({ selectedIcon, onSelect }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')

  const isArabic = getUiLang() === 'ar'
  const selectedName = resolveVitrineIconName(selectedIcon)
  const SelectedIcon = getVitrineIcon(selectedName)
  const selectedOption = VITRINE_ICONS.find((option) => option.name === selectedName)

  const filteredIcons = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return VITRINE_ICONS.filter((option) => {
      if (category !== 'all' && option.category !== category) return false
      if (!query) return true
      const haystack = [option.name, option.label, option.labelAr, ...(option.keywords || [])].join(' ').toLowerCase()
      return haystack.includes(query)
    })
  }, [searchQuery, category])

  const openPicker = () => {
    setSearchQuery('')
    setCategory('all')
    setIsOpen(true)
  }

  const handleSelect = (name: string) => {
    onSelect(name)
    setIsOpen(false)
  }

  const categoryLabel = (item: { label: string; labelAr: string }) => (isArabic ? item.labelAr : item.label)

  const selectedLabel = selectedOption
    ? categoryLabel(selectedOption)
    : selectedName

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        className="dd-tpl-btn dd-border dd-w-full dd-cursor-pointer"
        style={{ padding: '12px 16px', borderRadius: 13 }}
      >
        <div
          className="dd-flex dd-items-center dd-justify-center dd-w-10 dd-h-10"
          style={{ background: 'var(--clr-sand)', borderRadius: 10, border: '1px solid var(--clr-line)', color: 'var(--clr-coral-deep)', flexShrink: 0 }}
        >
          {SelectedIcon ? (
            <SelectedIcon size={22} />
          ) : (
            <span style={{ color: 'var(--clr-line)', fontWeight: 800 }}>—</span>
          )}
        </div>
        <div className="dd-flex-1 dd-text-start dd-min-w-0">
          <p className="dd-text-sm dd-font-extrabold dd-truncate" style={{ color: 'var(--clr-ink)' }}>
            {selectedName || t('admin.vitrineIcons.noIcon', 'No Icon')}
          </p>
          <p className="dd-tpl-help">
            {selectedOption ? selectedLabel : t('admin.vitrineIcons.clickToChange', 'Click to choose an icon')}
          </p>
        </div>
      </button>

      {isOpen && (
        <div
          className="dd-fixed dd-inset-0 dd-z-[100] dd-flex dd-items-center dd-justify-center dd-p-4"
          style={{ background: 'rgba(28, 24, 21, .45)' }}
          dir={isArabic ? 'rtl' : 'ltr'}
          onClick={() => setIsOpen(false)}
        >
          <div
            className="dd-w-full dd-max-w-3xl dd-max-h-[86vh] dd-flex dd-flex-col dd-overflow-hidden"
            style={{
              background: 'var(--clr-paper)',
              borderRadius: 18,
              border: '1px solid var(--clr-edge-soft)',
              boxShadow: '3px 3px 0 var(--clr-shadow-ink), 0 24px 60px -18px rgba(28, 24, 21, .45)',
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className="dd-flex dd-items-center dd-justify-between dd-px-6 dd-py-4"
              style={{ borderBottom: '1.5px dashed var(--clr-line)', background: '#FFFDF6' }}
            >
              <div>
                <h3 className="dd-tpl-card-ti">
                  {t('admin.vitrineIcons.title', 'Select Slide Icon')}
                </h3>
                <p className="dd-tpl-help dd-mt-1">
                  {t('admin.vitrineIcons.subtitle', 'Merchant-friendly icons for product, offer, delivery and support slides.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={t('common.close', 'Close')}
                className="dd-tpl-btn dd-border dd-cursor-pointer"
                style={{ width: 34, height: 34, padding: 0, justifyContent: 'center', borderRadius: 10, flexShrink: 0 }}
              >
                <X size={20} />
              </button>
            </div>

            <div className="dd-px-6 dd-py-4 dd-space-y-3" style={{ borderBottom: '1px solid var(--clr-line)' }}>
              <div className="dd-relative">
                <Search
                  size={16}
                  className="dd-absolute dd-top-1/2 dd--translate-y-1/2"
                  style={{ insetInlineStart: 13, color: 'var(--clr-muted)', pointerEvents: 'none' }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t('admin.vitrineIcons.searchPlaceholder', 'Search icons (discount, delivery, return...)')}
                  className="dd-w-full dd-text-sm dd-font-bold"
                  style={{
                    borderRadius: 12,
                    border: '1px solid #E9DFC9',
                    background: '#fff',
                    color: 'var(--clr-ink)',
                    outline: 'none',
                    paddingBlock: 10,
                    paddingInlineStart: 40,
                    paddingInlineEnd: 14,
                    transition: 'border-color .15s, box-shadow .15s',
                  }}
                  onFocus={(event) => {
                    event.currentTarget.style.borderColor = 'var(--clr-coral)'
                    event.currentTarget.style.boxShadow = '0 0 0 3px rgba(255, 107, 53, .16)'
                  }}
                  onBlur={(event) => {
                    event.currentTarget.style.borderColor = '#E9DFC9'
                    event.currentTarget.style.boxShadow = 'none'
                  }}
                />
              </div>

              <div className="dd-flex dd-flex-wrap dd-gap-2">
                <CategoryButton
                  active={category === 'all'}
                  label={t('common.all', 'All')}
                  count={VITRINE_ICONS.length}
                  onClick={() => setCategory('all')}
                />
                {VITRINE_ICON_CATEGORIES.map((item) => (
                  <CategoryButton
                    key={item.id}
                    active={category === item.id}
                    label={t(item.labelKey, isArabic ? item.labelAr : item.label)}
                    count={VITRINE_ICONS.filter((option) => option.category === item.id).length}
                    onClick={() => setCategory(item.id)}
                  />
                ))}
              </div>
            </div>

            <div className="dd-flex-1 dd-overflow-y-auto dd-p-5">
              {filteredIcons.length === 0 ? (
                <div className="dd-text-center dd-py-10 dd-font-bold" style={{ color: 'var(--clr-muted)' }}>
                  {t('admin.vitrineIcons.noResults', 'No matching icons')}
                </div>
              ) : (
                <div className="dd-grid dd-grid-cols-4 sm:dd-grid-cols-6 lg:dd-grid-cols-7 dd-gap-2">
                  {!searchQuery.trim() && category === 'all' ? (
                    <button
                      type="button"
                      onClick={() => handleSelect('')}
                      title={t('admin.vitrineIcons.noIcon', 'No Icon')}
                      className="dd-flex dd-flex-col dd-items-center dd-justify-center dd-gap-1 dd-p-2 dd-cursor-pointer"
                      style={{
                        borderRadius: 12,
                        minHeight: 64,
                        background: selectedName ? 'var(--clr-paper)' : 'var(--clr-coral-soft)',
                        border: selectedName ? '1px solid var(--clr-line)' : '1px solid var(--clr-coral-deep)',
                        color: selectedName ? 'var(--clr-ink-soft)' : 'var(--clr-coral-deep)',
                        boxShadow: selectedName ? 'none' : '2px 2px 0 var(--clr-shadow-ink)',
                        transition: 'all .16s',
                      }}
                    >
                      <span className="dd-text-lg" style={{ lineHeight: 1 }}>—</span>
                      <span className="dd-text-[10px] dd-font-bold dd-w-full dd-truncate dd-text-center">
                        {t('admin.vitrineIcons.noIcon', 'No Icon')}
                      </span>
                    </button>
                  ) : null}

                  {filteredIcons.map((option) => {
                    const IconComponent = option.icon
                    const isSelected = selectedName === option.name
                    return (
                      <button
                        key={option.name}
                        type="button"
                        onClick={() => handleSelect(option.name)}
                        title={`${categoryLabel(option)} — ${option.name}`}
                        aria-label={categoryLabel(option)}
                        className="dd-flex dd-flex-col dd-items-center dd-justify-center dd-gap-1 dd-p-2 dd-cursor-pointer"
                        style={{
                          borderRadius: 12,
                          minHeight: 64,
                          background: isSelected ? 'var(--clr-coral-soft)' : 'var(--clr-paper)',
                          border: isSelected ? '1px solid var(--clr-coral-deep)' : '1px solid var(--clr-line)',
                          color: isSelected ? 'var(--clr-coral-deep)' : 'var(--clr-ink-soft)',
                          boxShadow: isSelected ? '2px 2px 0 var(--clr-shadow-ink)' : 'none',
                          transition: 'all .16s',
                        }}
                      >
                        <IconComponent size={22} />
                        <span className="dd-text-[10px] dd-text-center dd-leading-tight dd-truncate dd-w-full dd-font-bold">
                          {categoryLabel(option)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div
              className="dd-flex dd-items-center dd-justify-between dd-gap-3 dd-px-6 dd-py-4"
              style={{ borderTop: '1.5px dashed var(--clr-line)', background: '#FFFDF6' }}
            >
              <span className="dd-text-sm dd-font-bold dd-truncate" style={{ color: 'var(--clr-muted)' }}>
                {filteredIcons.length} {t('admin.iconPicker.iconsCount', 'icons')}
                {' · '}
                {t('admin.vitrineIcons.selected', 'Selected')}: {selectedLabel || t('admin.vitrineIcons.noIcon', 'No Icon')}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="dd-tpl-btn is-ink dd-border dd-cursor-pointer"
                style={{ flexShrink: 0 }}
              >
                {t('common.close', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function CategoryButton({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean
  label: string
  count: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="dd-cursor-pointer dd-text-xs dd-font-extrabold"
      style={{
        padding: '6px 11px',
        borderRadius: 10,
        transition: 'all .15s',
        background: active ? 'var(--clr-ink)' : 'var(--clr-sand)',
        color: active ? '#FBF6EC' : 'var(--clr-ink-soft)',
        boxShadow: active ? '1.5px 1.5px 0 rgba(28, 24, 21, .3)' : 'none',
      }}
    >
      {label}
      <span style={{ opacity: 0.65, marginInlineStart: 5 }}>{count}</span>
    </button>
  )
}
