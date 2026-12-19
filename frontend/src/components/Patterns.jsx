// Hand-built decorative SVGs: rangoli mandala and line-drawn spice doodles.
export function Rangoli({ className = '', petals = 12, color = 'currentColor' }) {
  const p = Array.from({ length: petals })
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true" fill="none" stroke={color} strokeLinecap="round">
      <circle cx="100" cy="100" r="96" strokeWidth="1" strokeDasharray="2 6" />
      <circle cx="100" cy="100" r="84" strokeWidth="1.2" />
      {p.map((_, i) => (
        <g key={i} transform={`rotate(${(360 / petals) * i} 100 100)`}>
          <path d="M100 18 C 112 38, 112 52, 100 64 C 88 52, 88 38, 100 18 Z" strokeWidth="1.4" />
          <path d="M100 30 C 105 40, 105 48, 100 54" strokeWidth="1" />
          <circle cx="100" cy="12" r="2.2" fill={color} stroke="none" />
          <path d="M100 66 C 108 72, 108 80, 100 86 C 92 80, 92 72, 100 66 Z" strokeWidth="1.1" transform={`rotate(${180 / petals} 100 100)`} />
        </g>
      ))}
      <circle cx="100" cy="100" r="16" strokeWidth="1.4" />
      <circle cx="100" cy="100" r="6" fill={color} stroke="none" />
    </svg>
  )
}

export function Chilli(props) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M44 14c-2-4-6-5-8-3" />
      <path d="M40 16c6 4 6 14-2 24S16 56 10 54c-2-1 0-3 3-4 8-3 15-10 19-18s3-12 8-16z" />
      <path d="M38 22c2 3 1 7-1 10" opacity=".6" />
    </svg>
  )
}

export function StarAnise(props) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" {...props}>
      {Array.from({ length: 8 }).map((_, i) => (
        <path key={i} transform={`rotate(${i * 45} 32 32)`} d="M32 32 C 28 22, 29 12, 32 6 C 35 12, 36 22, 32 32 Z" />
      ))}
      <circle cx="32" cy="32" r="3" fill="currentColor" />
    </svg>
  )
}

export function Cardamom(props) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...props}>
      <path d="M18 46c-6-10 0-26 14-32 6 12 4 28-14 32z" />
      <path d="M18 46C22 36 26 26 32 14" opacity=".6" />
      <path d="M18 46l-4 6" />
    </svg>
  )
}

export function Diya(props) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M8 36h48c-2 10-12 16-24 16S10 46 8 36z" />
      <path d="M32 30c-4-4-2-10 0-16 2 6 4 12 0 16z" fill="currentColor" opacity=".25" />
      <path d="M32 30c-4-4-2-10 0-16 2 6 4 12 0 16z" />
      <path d="M24 58h16" />
    </svg>
  )
}

/** A soft scatter of spice doodles for section backgrounds. */
export function SpiceScatter({ className = '' }) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      <Chilli className="absolute left-[4%] top-[12%] size-10 rotate-12" />
      <StarAnise className="absolute right-[6%] top-[8%] size-9" />
      <Cardamom className="absolute left-[12%] bottom-[10%] size-8 -rotate-12" />
      <Diya className="absolute right-[14%] bottom-[14%] size-10" />
      <StarAnise className="absolute left-[46%] top-[4%] size-6 rotate-45" />
    </div>
  )
}
