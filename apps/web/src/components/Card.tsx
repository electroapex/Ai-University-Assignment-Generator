import { HTMLAttributes, forwardRef } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  actions?: React.ReactNode;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ title, actions, children, className = '', ...props }, ref) => {
    return (
      <div ref={ref} className={`card ${className}`.trim()} {...props}>
        {(title || actions) && (
          <div className="card-header">
            {title && <h3 className="card-title">{title}</h3>}
            {actions && <div className="card-actions">{actions}</div>}
          </div>
        )}
        <div className="card-body">{children}</div>
      </div>
    );
  },
);

Card.displayName = 'Card';
