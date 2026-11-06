import { HTMLAttributes, forwardRef } from 'react';

interface CodeBlockProps extends HTMLAttributes<HTMLPreElement> {
  language?: string;
}

export const CodeBlock = forwardRef<HTMLPreElement, CodeBlockProps>(
  ({ language, children, className = '', ...props }, ref) => {
    return (
      <pre ref={ref} className={`code-block ${className}`.trim()} {...props}>
        {language && <span className="code-language">{language}</span>}
        <code>{children}</code>
      </pre>
    );
  },
);

CodeBlock.displayName = 'CodeBlock';
