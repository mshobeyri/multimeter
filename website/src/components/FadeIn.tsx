import type { ReactNode } from 'react'

interface FadeInProps {
  children: ReactNode
  className?: string
  delay?: number
  direction?: 'up' | 'down' | 'left' | 'right' | 'none'
  immediate?: boolean
}

/**
 * Passthrough wrapper.
 * design-taste-frontend forbids scroll-triggered fade/rise reveals; keep
 * children visible at rest. Delay/direction kept for call-site compatibility.
 */
export default function FadeIn({
  children,
  className = '',
}: FadeInProps) {
  if (!className) {
    return <>{children}</>
  }
  return <div className={className}>{children}</div>
}
