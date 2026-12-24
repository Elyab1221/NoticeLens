import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

// shadcn/ui Button, with NoticeLens theme variants.
const buttonVariants = cva(
  'btn inline-flex items-center justify-center gap-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'solid',
        outline: 'outline-btn',
        ghost: 'ghost',
        destructive: 'danger',
        link: 'link-btn',
      },
      size: { default: 'regular', lg: 'lg', sm: 'sm', icon: 'icon-btn' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}
export { Button, buttonVariants }
