import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface ComponentHeaderProps {
  icon?: LucideIcon;
  title?: string;
  subtitle?: ReactNode;
  badge?: string;
}

export function ComponentHeader({ icon: Icon, title, subtitle, badge }: ComponentHeaderProps) {
  const safeTitle = title || 'Details';

  return (
    <header className="component-header">
      {Icon && <Icon className="type-icon" aria-hidden="true" />}
      <div className="header-content">
        <div className="header-title">
          <h2>{safeTitle}</h2>
          {badge && <span className="badge">{badge}</span>}
        </div>
        {subtitle && <div className="header-subtitle">{subtitle}</div>}
      </div>
    </header>
  );
}
