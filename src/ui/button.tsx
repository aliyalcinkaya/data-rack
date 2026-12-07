import * as React from 'react';

import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { Slot } from 'radix-ui';

import { cn } from './cn';
import {
  controlFocusClassName,
  fieldBaseClassName,
  fieldOpenClassName,
} from './control-styles';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center rounded-lg text-sm font-medium whitespace-nowrap transition-colors outline-none disabled:pointer-events-none disabled:opacity-50',
    controlFocusClassName,
  ],
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        outline:
          'border-input bg-background hover:bg-accent hover:text-accent-foreground border',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        field: [
          'bg-background hover:bg-accent hover:text-accent-foreground',
          fieldBaseClassName,
          fieldOpenClassName,
        ],
      },
      size: {
        default: 'h-9 px-4 py-2',
        xs: 'h-7 gap-1 rounded-md px-2 text-xs',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-10 rounded-lg px-8',
        icon: 'size-9',
        'icon-sm': 'size-7',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends
    React.ComponentPropsWithRef<'button'>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button: React.FC<ButtonProps> = ({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  children,
  disabled,
  ...props
}) => {
  const Comp = asChild ? Slot.Root : 'button';

  // When `asChild` is true the child is a single element (e.g., <Link>) that
  // must receive everything merged into itself, so we cannot inject a sibling
  // spinner without breaking React.Children.only. Fall back to replace-children
  // behavior in that case.
  const content =
    loading && !asChild ? (
      <>
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        {children}
      </>
    ) : loading && asChild ? (
      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
    ) : (
      children
    );

  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={loading || disabled}
      aria-busy={loading || undefined}
      {...props}
    >
      {content}
    </Comp>
  );
};

Button.displayName = 'Button';

export { Button, buttonVariants };
