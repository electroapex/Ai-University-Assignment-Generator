import { HTMLAttributes, forwardRef } from 'react';

interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  icon?: string;
  title: string;
  description?: string;
}

export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ icon, title, description, children, className = '', ...props }, ref) => {
    return (
      <div ref={ref} className={`empty-state ${className}`.trim()} {...props}>
        {icon && <div className="empty-state-icon">{icon}</div>}
        <div className="empty-state-title">{title}</div>
        {description && <div className="empty-state-description">{description}</div>}
        {children}
      </div>
    );
  },
);

EmptyState.displayName = 'EmptyState';
