import React, { type ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  badge?: string;
}

export function PageHeader({ title, subtitle, actions, badge }: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between mb-6">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <h1 className="page-title">{title}</h1>
          {badge && <span className="demo-banner">{badge}</span>}
        </div>
        {subtitle && <p className="text-slate-500 text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ElementType;
  iconColor?: string;
  iconBg?: string;
  trend?: { value: string; positive: boolean };
}

export function StatCard({ label, value, icon: Icon, iconColor = 'text-teal-600', iconBg = 'bg-teal-50', trend }: StatCardProps) {
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-slate-500 text-sm">{label}</span>
        <div className={clsx('w-9 h-9 rounded-lg flex items-center justify-center', iconBg)}>
          <Icon className={clsx('w-5 h-5', iconColor)} />
        </div>
      </div>
      <p className="text-2xl font-bold text-navy-700">{value}</p>
      {trend && (
        <p className={clsx('text-xs mt-1', trend.positive ? 'text-green-600' : 'text-amber-600')}>
          {trend.positive ? '↑' : '↓'} {trend.value}
        </p>
      )}
    </div>
  );
}

interface EmptyStateProps {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
        <Icon className="w-8 h-8 text-slate-400" />
      </div>
      <h3 className="text-base font-medium text-slate-700 mb-1">{title}</h3>
      <p className="text-sm text-slate-500 max-w-xs">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function LoadingSpinner({ size = 'md', label }: LoadingSpinnerProps) {
  const sizeClass = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-10 h-10' }[size];
  return (
    <div className="flex flex-col items-center gap-2">
      <div className={clsx('border-2 border-teal-200 border-t-teal-600 rounded-full animate-spin', sizeClass)} />
      {label && <p className="text-sm text-slate-500">{label}</p>}
    </div>
  );
}

// Read the flag synchronously from the env — same logic as supabase.ts
const _supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const _supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const _supabaseReallyConfigured =
  !!_supabaseUrl &&
  !!_supabaseKey &&
  _supabaseUrl !== 'https://your-project.supabase.co' &&
  _supabaseKey !== 'your_anon_key_here';

interface DemoBannerProps {
  /** Override the default message */
  message?: string;
}

export function DemoBanner({ message }: DemoBannerProps = {}) {
  // Hidden when Supabase is properly configured — real users never see demo banners
  if (_supabaseReallyConfigured) return null;
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 flex items-center gap-2 text-amber-800 text-sm mb-4">
      <span className="font-semibold">📋 Demo Mode:</span>
      <span>{message ?? 'Sample data shown for demonstration. Connect Supabase to use your own records.'}</span>
    </div>
  );
}

function clsx(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(' ') as string;
}
