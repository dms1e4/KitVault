import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'subtle';
type Size = 'xs' | 'sm' | 'md' | 'lg' | 'icon';

const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-accent-ink hover:brightness-105 active:brightness-95 shadow-[0_6px_20px_-10px_rgb(var(--c-accent)/0.7)]',
  secondary: 'border border-line bg-card text-ink hover:bg-surface hover:border-line/80 shadow-sm',
  ghost: 'text-ink hover:bg-line/40',
  danger: 'bg-danger text-white hover:brightness-110 shadow-[0_6px_20px_-10px_rgb(var(--c-danger)/0.7)]',
  outline: 'border border-line bg-transparent text-ink hover:bg-surface',
  subtle: 'bg-accent-soft text-accent hover:brightness-95',
};

const sizes: Record<Size, string> = {
  xs: 'h-7 gap-1 rounded-lg px-2 text-[11px]',
  sm: 'h-9 gap-1.5 rounded-xl px-3 text-[13px]',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-5 text-sm',
  icon: 'h-9 w-9 rounded-xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  iconRight?: ReactNode;
}

export function buttonStyles(variant: Variant = 'primary', size: Size = 'md', className?: string) {
  return cn(
    'inline-flex select-none items-center justify-center font-medium transition-[background,color,box-shadow,transform] duration-150 disabled:pointer-events-none disabled:opacity-50',
    variants[variant],
    sizes[size],
    className,
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    loading,
    icon,
    iconRight,
    children,
    disabled,
    type = 'button',
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonStyles(variant, size, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  );
});

export function IconButton({
  label,
  className,
  variant = 'ghost',
  size = 'icon',
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      variant={variant}
      size={size}
      aria-label={label}
      title={label}
      className={cn('shrink-0', className)}
      {...props}
    />
  );
}
