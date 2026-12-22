import React from 'react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import { DailyMetric, LoyaltyMetric } from '../types';
import { getUiDir, t } from '../../shared/i18n';

// Custom Tooltip for RTL support
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="dd-bg-white dd-p-4 dd-border dd-border-gray-100 dd-shadow-lg dd-rounded-lg dd-text-right" dir={getUiDir()}>
        <p className="dd-font-bold dd-text-gray-700 dd-mb-2">{label}</p>
        {payload.map((entry: any, index: number) => (
          <p key={index} className="dd-text-sm dd-font-medium" style={{ color: entry.color }}>
            {entry.name}: {entry.value}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

interface ChartContainerProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

const ChartContainer: React.FC<ChartContainerProps> = ({ title, subtitle, children }) => (
  <div className="dd-bg-white dd-p-6 dd-rounded-2xl dd-shadow-sm dd-border dd-border-gray-100 dd-h-[400px] dd-flex dd-flex-col">
    <div className="dd-mb-6">
      <h3 className="dd-text-lg dd-font-bold dd-text-gray-900">{title}</h3>
      {subtitle && <p className="dd-text-sm dd-text-gray-500 dd-mt-1">{subtitle}</p>}
    </div>
    <div className="dd-flex-grow dd-w-full dd-h-full dd-text-xs">
      {children}
    </div>
  </div>
);

// 1. New Customers - Line Chart
export const NewCustomersChart: React.FC<{ data: DailyMetric[] }> = ({ data }) => {
  return (
    <ChartContainer
      title={t('admin.statistics.new_customers', 'New customers')}
      subtitle={t('admin.dashboard_charts.new_customers_subtitle', 'Daily growth and customer acquisition')}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <defs>
            <linearGradient id="colorCustomers" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
              <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
          <XAxis dataKey="date" stroke="#9ca3af" tick={{fill: '#6b7280'}} axisLine={false} tickLine={false} dy={10} />
          <YAxis stroke="#9ca3af" tick={{fill: '#6b7280'}} axisLine={false} tickLine={false} dx={-10} />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#10b981', strokeWidth: 1, strokeDasharray: '4 4' }} />
          <Line 
            type="monotone" 
            dataKey="value" 
            name={t('admin.dashboard_charts.new_customer_label', 'New customer')}
            stroke="#10b981" 
            strokeWidth={3} 
            dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }} 
            activeDot={{ r: 6, strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
};

// 2. Created Sessions - Line Chart (Activity)
export const SessionsChart: React.FC<{ data: DailyMetric[] }> = ({ data }) => {
  return (
    <ChartContainer
      title={t('admin.dashboard_charts.sessions_title', 'Created sessions')}
      subtitle={t('admin.dashboard_charts.sessions_subtitle', 'Daily activity usage analysis')}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
          <XAxis dataKey="date" stroke="#9ca3af" tick={{fill: '#6b7280'}} axisLine={false} tickLine={false} dy={10} />
          <YAxis stroke="#9ca3af" tick={{fill: '#6b7280'}} axisLine={false} tickLine={false} dx={-10} />
          <Tooltip content={<CustomTooltip />} />
          <Line 
            type="monotone" 
            dataKey="value" 
            name={t('admin.dashboard_charts.session_label', 'Active session')}
            stroke="#8b5cf6" 
            strokeWidth={3} 
            dot={false}
            activeDot={{ r: 8 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
};

// 3. Loyalty Points - Stacked Area Chart
export const LoyaltyChart: React.FC<{ data: LoyaltyMetric[] }> = ({ data }) => {
  return (
    <ChartContainer
      title={t('admin.customers.loyalty_points', 'Loyalty points')}
      subtitle={t('admin.dashboard_charts.loyalty_subtitle', 'Flow of awarded and redeemed points')}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="colorGiven" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8}/>
              <stop offset="95%" stopColor="#6366f1" stopOpacity={0.1}/>
            </linearGradient>
            <linearGradient id="colorRedeemed" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#ec4899" stopOpacity={0.8}/>
              <stop offset="95%" stopColor="#ec4899" stopOpacity={0.1}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
          <XAxis dataKey="date" stroke="#9ca3af" tick={{fill: '#6b7280'}} axisLine={false} tickLine={false} dy={10} />
          <YAxis stroke="#9ca3af" tick={{fill: '#6b7280'}} axisLine={false} tickLine={false} dx={-10} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ paddingTop: '10px' }} />
          
          <Area 
            type="monotone" 
            dataKey="given" 
            stackId="1" 
            name={t('admin.dashboard_charts.points_given', 'Points awarded')}
            stroke="#6366f1" 
            fill="url(#colorGiven)" 
          />
          <Area 
            type="monotone" 
            dataKey="redeemed" 
            stackId="1" 
            name={t('admin.dashboard_charts.points_redeemed', 'Points redeemed')}
            stroke="#ec4899" 
            fill="url(#colorRedeemed)" 
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
};


