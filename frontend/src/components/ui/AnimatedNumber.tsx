import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

export interface AnimatedNumberProps {
  value: number
  decimals?: number
  prefix?: string
  suffix?: string
  duration?: number
  className?: string
}

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  duration = 0.55,
  className,
}: AnimatedNumberProps) {
  const reducedMotion = useReducedMotion()
  const [displayValue, setDisplayValue] = useState<number>(value)
  const prevValueRef = useRef<number>(value)

  useEffect(() => {
    if (reducedMotion || !Number.isFinite(value)) {
      setDisplayValue(value)
      prevValueRef.current = value
      return
    }

    const from = prevValueRef.current
    const controls = animate(from, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate(latest) {
        setDisplayValue(latest)
      },
      onComplete() {
        prevValueRef.current = value
        setDisplayValue(value)
      },
    })

    return () => controls.stop()
  }, [value, duration, reducedMotion])

  const formatted = Number.isFinite(displayValue)
    ? decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toLocaleString()
    : String(value)

  return (
    <span className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}
