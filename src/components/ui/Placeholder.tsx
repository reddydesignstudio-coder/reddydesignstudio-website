interface Props {
  label?: string
  className?: string
  tone?: 'light' | 'dark'
  corner?: boolean
}

/**
 * A clearly-marked stand-in for a missing photo: a quiet architectural line drawing.
 * It is never presented as the studio's own photography.
 */
export function Placeholder({ label = 'Image to be added', className = '', tone = 'light', corner = false }: Props) {
  const dark = tone === 'dark'
  const stroke = dark ? 'rgba(244,240,232,0.22)' : 'rgba(28,27,25,0.16)'
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${dark ? 'bg-charcoal' : 'bg-sand'} ${className}`}
      role="img"
      aria-label={`Placeholder: ${label}`}
    >
      <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 800 600" aria-hidden="true">
        <g fill="none" stroke={stroke} strokeWidth="1">
          {Array.from({ length: 13 }, (_, i) => (
            <line key={`v${i}`} x1={i * 66} y1="0" x2={i * 66} y2="600" />
          ))}
          {Array.from({ length: 10 }, (_, i) => (
            <line key={`h${i}`} x1="0" y1={i * 66} x2="800" y2={i * 66} />
          ))}
          <rect x="198" y="132" width="404" height="336" strokeWidth="1.5" />
          <path d="M198 300h138v168M464 132v168h138" strokeWidth="1.5" />
          <circle cx="400" cy="300" r="64" strokeWidth="1.5" />
        </g>
      </svg>
      <span className={`${corner ? 'absolute right-5 top-24 sm:right-8 lg:right-12 lg:top-28' : 'relative'} px-3 text-[0.65rem] font-semibold uppercase tracking-label ${dark ? 'text-bone/60' : 'text-stone'}`}>
        {label}
      </span>
    </div>
  )
}
