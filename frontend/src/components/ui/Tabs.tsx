import * as TabsPrimitive from '@radix-ui/react-tabs'
import { motion, useReducedMotion } from 'motion/react'
import { createContext, useContext, useId, useState, type ComponentPropsWithoutRef } from 'react'
import { cn } from '@/lib/cn'

interface TabsContextValue {
  activeValue: string | undefined
  indicatorId: string
}

const TabsContext = createContext<TabsContextValue>({
  activeValue: undefined,
  indicatorId: 'oes-tabs-indicator',
})

export function Tabs({
  value,
  defaultValue,
  onValueChange,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Root>) {
  const [internalValue, setInternalValue] = useState<string | undefined>(defaultValue)
  const indicatorId = useId()
  const activeValue = value !== undefined ? value : internalValue

  return (
    <TabsContext.Provider value={{ activeValue, indicatorId }}>
      <TabsPrimitive.Root
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          if (value === undefined) {
            setInternalValue(next)
          }
          onValueChange?.(next)
        }}
        {...props}
      />
    </TabsContext.Provider>
  )
}

export function TabsList({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn('inline-flex items-center gap-1 border-b border-border w-full overflow-x-auto', className)}
      {...props}
    />
  )
}

export function TabsTrigger({
  className,
  value,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  const { activeValue, indicatorId } = useContext(TabsContext)
  const reducedMotion = useReducedMotion()
  const isActive = activeValue === value

  return (
    <TabsPrimitive.Trigger
      value={value}
      className={cn(
        'relative px-3.5 py-2.5 text-sm font-medium text-ink-muted whitespace-nowrap transition-colors cursor-pointer hover:text-ink data-[state=active]:text-accent',
        className,
      )}
      {...props}
    >
      <span>{children}</span>
      {isActive && (
        <motion.span
          layoutId={indicatorId}
          aria-hidden="true"
          transition={
            reducedMotion
              ? { duration: 0.01 }
              : { type: 'spring', stiffness: 460, damping: 34 }
          }
          className="absolute inset-x-0 bottom-0 h-0.5 bg-accent"
        />
      )}
    </TabsPrimitive.Trigger>
  )
}

export function TabsContent({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn('pt-5', className)} {...props} />
}
