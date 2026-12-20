'use client'

import { Select as SelectPrimitive } from '@base-ui/react/select'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'

import { cn } from '@/utils/mergeClass'

const Select = SelectPrimitive.Root

const SelectTrigger = ({
  className,
  children,
  ...props
}: SelectPrimitive.Trigger.Props) => (
  <SelectPrimitive.Trigger
    className={cn(
      'flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-base text-foreground shadow-xs outline-none transition-[color,box-shadow] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30',
      'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
      'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
      className
    )}
    data-slot="select-trigger"
    {...props}
  >
    {children}
    <SelectPrimitive.Icon>
      <ChevronDownIcon
        aria-hidden="true"
        className="text-muted-foreground size-4"
      />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
)

const SelectValue = ({ className, ...props }: SelectPrimitive.Value.Props) => (
  <SelectPrimitive.Value
    className={cn('truncate', className)}
    data-slot="select-value"
    {...props}
  />
)

const SelectContent = ({
  className,
  children,
  ...props
}: SelectPrimitive.Popup.Props) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Positioner
      alignItemWithTrigger={false}
      className="z-50"
      side="bottom"
      sideOffset={4}
    >
      <SelectPrimitive.Popup
        className={cn(
          'max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none',
          className
        )}
        data-slot="select-content"
        {...props}
      >
        <SelectPrimitive.List>{children}</SelectPrimitive.List>
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  </SelectPrimitive.Portal>
)

const SelectItem = ({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) => (
  <SelectPrimitive.Item
    className={cn(
      'relative flex w-full cursor-default select-none items-start gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none data-disabled:pointer-events-none data-highlighted:bg-muted data-disabled:opacity-50',
      className
    )}
    data-slot="select-item"
    {...props}
  >
    {children}
    <SelectPrimitive.ItemIndicator className="absolute top-2 right-2">
      <CheckIcon aria-hidden="true" className="size-4" />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>
)

const SelectItemText = ({
  className,
  ...props
}: SelectPrimitive.ItemText.Props) => (
  <SelectPrimitive.ItemText
    className={cn('font-medium', className)}
    data-slot="select-item-text"
    {...props}
  />
)

export {
  Select,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectTrigger,
  SelectValue
}
