import type { CSSProperties, ElementType, ReactNode } from 'react'
import { useInView } from '../../hooks/useInView'

interface Props {
  as?: ElementType
  delay?: number
  className?: string
  image?: boolean
  style?: CSSProperties
  children: ReactNode
}

/** Fades content up (or lifts a curtain off an image) when it scrolls into view. */
export function Reveal({ as: Tag = 'div', delay = 0, className = '', image = false, style, children }: Props) {
  const { ref, inView } = useInView<HTMLElement>()
  return (
    <Tag
      ref={ref}
      className={`${image ? 'img-reveal' : 'reveal'} ${inView ? 'is-in' : ''} ${className}`}
      style={{ ...style, '--d': `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  )
}
