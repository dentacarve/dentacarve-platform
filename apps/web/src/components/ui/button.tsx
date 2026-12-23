import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-pill font-semibold whitespace-nowrap transition-[filter,background-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:shadow-focus',
  {
    variants: {
      variant: {
        /** Lime gradient pill, ink text (brand primary). */
        primary: 'bg-pill text-on-accent shadow-raised/40 hover:brightness-[1.04]',
        secondary: 'bg-surface-raised text-ink border border-border hover:bg-card',
        dark: 'bg-primary text-on-primary hover:bg-forest-900',
        ghost: 'text-ink hover:bg-ink/5',
        onDark: 'bg-surface-raised text-ink hover:bg-lime-200',
        danger: 'bg-danger text-on-dark hover:brightness-110',
        link: 'text-link underline underline-offset-2 hover:text-link-hover px-0',
      },
      size: {
        sm: 'h-8 px-3.5 text-[13px]',
        md: 'h-10 px-5 text-small',
        lg: 'h-12 px-6 text-body',
        icon: 'h-10 w-10 p-0',
        iconSm: 'h-8 w-8 p-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, loading, disabled, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});
