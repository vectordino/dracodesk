import React from 'react'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { t } from '../../shared/i18n'
import ProShowcase, { type ProShowcaseArt } from './ProShowcase'

export type LockedProPoint = {
  icon?: React.ElementType
  text: string
}

interface LockedProCardProps {
  icon?: React.ElementType
  title: string
  desc: string
  points?: LockedProPoint[]
  className?: string
  art?: ProShowcaseArt
}

/**
 * Compact paid-feature card for embedded admin surfaces (customer modal,
 * accordions, small panels).
 *
 * It is the same visual language as the full ProShowcase — dark canvas, gold
 * accent, serif title, feature chips, one CTA — just without the art column, so
 * it fits inside an existing card instead of taking over the screen.
 */
const LockedProCard: React.FC<LockedProCardProps> = ({
  icon: Icon = CheckCircle2,
  title,
  desc,
  points,
  className = '',
  art = 'shield',
}) => {
  const features = points && points.length > 0
    ? points.map(({ icon: PointIcon = CheckCircle2, text }) => ({
        icon: PointIcon,
        title: text,
        desc: '',
      }))
    : []

  return (
    <ProShowcase
      compact
      className={className}
      eyebrow="DRACODESK PRO"
      title={title}
      desc={desc}
      features={features}
      note={t(
        'common.pro_install_note',
        'The full controls appear here automatically once the Pro add-on is installed and licensed.',
      )}
      art={art}
    />
  )
}

export default LockedProCard
