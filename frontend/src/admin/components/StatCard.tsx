import React, { useState } from 'react';
import { StatCardProps } from '../types';
import { ArrowUpRight, ArrowDownRight, AlertTriangle, Info } from 'lucide-react';
import { t } from '../../shared/i18n';

// خريطة ألوان ثابتة (حرفية) لتجنب مشكلة Tailwind JIT مع الـ dynamic classes.
// كل لون يحتوي: خلفية الأيقونة + نصها، شريط علوي، توهج خلفي، حدود.
// الكلاسات مكتوبة كاملة ليتعرّف عليها Tailwind عند الفحص (content scan).
const colorStyles: Record<string, {
  icon: string;
  bar: string;
  glow: string;
  border: string;
}> = {
  indigo: {
    icon: 'dd-bg-indigo-50 dd-text-indigo-600',
    bar: 'dd-bg-indigo-500',
    glow: 'dd-bg-indigo-50',
    border: 'dd-border-indigo-100',
  },
  emerald: {
    icon: 'dd-bg-emerald-50 dd-text-emerald-600',
    bar: 'dd-bg-emerald-500',
    glow: 'dd-bg-emerald-50',
    border: 'dd-border-emerald-100',
  },
  amber: {
    icon: 'dd-bg-amber-50 dd-text-amber-600',
    bar: 'dd-bg-amber-500',
    glow: 'dd-bg-amber-50',
    border: 'dd-border-amber-100',
  },
  rose: {
    icon: 'dd-bg-rose-50 dd-text-rose-600',
    bar: 'dd-bg-rose-500',
    glow: 'dd-bg-rose-50',
    border: 'dd-border-rose-100',
  },
  blue: {
    icon: 'dd-bg-blue-50 dd-text-blue-600',
    bar: 'dd-bg-blue-500',
    glow: 'dd-bg-blue-50',
    border: 'dd-border-blue-100',
  },
  purple: {
    icon: 'dd-bg-purple-50 dd-text-purple-600',
    bar: 'dd-bg-purple-500',
    glow: 'dd-bg-purple-50',
    border: 'dd-border-purple-100',
  },
};

export const StatCard: React.FC<StatCardProps> = ({ title, value, trend, trendLabel, icon: Icon, color, warning, warningTooltip }) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const colors = colorStyles[color] || colorStyles.indigo;

  return (
    <div className="dd-bg-white dd-rounded-3xl dd-p-6 dd-border dd-border-slate-100 dd-shadow-[0_2px_8px_-2px_rgba(0,0,0,0.05)] dd-relative dd-overflow-visible dd-group hover:dd-shadow-[0_12px_30px_-8px_rgba(79,70,229,0.18)] hover:dd--translate-y-1 dd-transition-all dd-duration-400" style={{ fontFamily: 'Cairo, sans-serif' }}>
      {/* شريط لوني علوي رفيع لهوية الكرت */}
      <div className={`dd-absolute dd-top-0 dd-left-0 dd-w-full dd-h-1 ${colors.bar} dd-rounded-t-3xl dd-opacity-80 dd-pointer-events-none`}></div>
      {/* توهج خلفي خفيف بلون الكرت — ملفوف في حاوية قصّ منفصلة حتى لا يتجاوز حدود الكرت،
          مع إبقاء الكرت نفسه overflow-visible ليظهر الـ Tooltip كاملاً فوق الكرت */}
      <div className="dd-absolute dd-inset-0 dd-overflow-hidden dd-pointer-events-none dd-z-0" aria-hidden="true">
        <div className={`dd-absolute dd--top-10 dd--right-10 dd-w-32 dd-h-32 ${colors.glow} dd-rounded-full dd-opacity-60`}></div>
      </div>

      <div className="dd-flex dd-justify-between dd-items-start dd-mb-4 dd-mt-1 dd-relative dd-z-10">
        <div>
          <div className="dd-flex dd-items-center dd-gap-2 dd-mb-1">
            <p className="dd-text-[10px] dd-font-black dd-text-slate-400 dd-uppercase dd-tracking-widest">{title}</p>
            {warningTooltip && (
              <div className="dd-relative">
                <button
                  onMouseEnter={() => setShowTooltip(true)}
                  onMouseLeave={() => setShowTooltip(false)}
                  className={`dd-transition-colors ${warning ? 'dd-text-amber-500 hover:dd-text-amber-600' : 'dd-text-slate-300 hover:dd-text-indigo-500 dd-cursor-help'}`}
                >
                  {warning ? (
                    <AlertTriangle size={16} />
                  ) : (
                    <Info size={16} />
                  )}
                </button>
                {showTooltip && (
                  <div
                    className="dd-absolute dd-bottom-full dd-left-1/2 dd--translate-x-1/2 dd-mb-3 dd-w-64 dd-bg-slate-900 dd-text-white dd-text-[11px] dd-font-bold dd-p-3 dd-rounded-xl dd-shadow-2xl dd-z-[100] dd-animate-in dd-fade-in dd-zoom-in-95 dd-leading-relaxed dd-text-center dd-whitespace-normal"
                    style={{ fontFamily: 'Cairo, sans-serif' }}
                  >
                    {warningTooltip}
                    <div className="dd-absolute dd-top-full dd-left-1/2 dd--translate-x-1/2 dd-border-8 dd-border-transparent dd-border-t-slate-900"></div>
                  </div>
                )}
              </div>
            )}
          </div>
          <h3 className="dd-text-xl lg:dd-text-2xl dd-font-black dd-text-slate-900 group-hover:dd-text-indigo-600 dd-transition-colors dd-break-words dd-leading-tight dd-min-h-8" title={String(value)}>{value}</h3>
        </div>
        <div className={`dd-p-3 dd-rounded-2xl ${colors.icon} dd-border ${colors.border} dd-shadow-sm dd-shrink-0`}>
          <Icon size={22} strokeWidth={2.5} />
        </div>
      </div>
      
      {trend !== undefined && (
        <div className="dd-mt-3 dd-flex dd-items-center dd-gap-2 dd-relative dd-z-10">
          <span className={`dd-flex dd-items-center dd-text-sm dd-font-bold ${trend >= 0 ? 'dd-text-emerald-600' : 'dd-text-rose-600'}`}>
            {trend >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
            {Math.abs(trend)}%
          </span>
          <span className="dd-text-xs dd-text-gray-400 dd-font-medium dd-break-words">
            {trendLabel || t('admin.stats.trend.last_month', 'Compared to last month')}
          </span>
        </div>
      )}
    </div>
  );
};