import { HTMLAttributes, forwardRef } from 'react';

type AlertVariant = 'info' | 'warning' | 'error' | 'success';

interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
}

export const Alert = forwardRef<HTMLDivElement, AlertProps>(
  ({ variant = 'info', title, children, className = '', ...props }, ref) => {
    const classes = ['alert', `alert-${variant}`, className].filter(Boolean).join(' ');

    return (
      <div ref={ref} className={classes} role="alert" {...props}>
        <div>
          {title && <div className="alert-title">{title}</div>}
          <div className="alert-message">{children}</div>
        </div>
      </div>
    );
  },
);

Alert.displayName = 'Alert';
