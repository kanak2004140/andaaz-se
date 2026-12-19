import { useMemo, useRef, useState } from 'react'
import { geoMercator, geoPath } from 'd3-geo'
import geo from '../data/india_states.geo.json'
import { stateByName } from '../lib/dishes'

const W = 600
const H = 680

/** Interactive SVG map of Indian states & UTs (d3-geo, open GeoJSON). */
export default function IndiaMap({ selected, onSelect, interactive = true, className = '' }) {
  const [hover, setHover] = useState(null)
  const [tip, setTip] = useState(null)
  const wrap = useRef(null)

  const paths = useMemo(() => {
    const projection = geoMercator().fitExtent(
      [
        [10, 10],
        [W - 10, H - 10],
      ],
      geo,
    )
    const path = geoPath(projection)
    return geo.features
      .map((f) => {
        const s = stateByName(f.properties.name)
        return {
          name: f.properties.name,
          d: path(f),
          centroid: path.centroid(f),
          area: path.area(f),
          winter: s?.dishes.filter((d) => d.winter).length || 0,
        }
      })
      .sort((a, b) => b.area - a.area) // small UTs drawn last so they stay clickable
  }, [])

  const move = (e, name) => {
    if (!interactive || !wrap.current) return
    const r = wrap.current.getBoundingClientRect()
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top, name })
  }

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role={interactive ? 'group' : 'img'} aria-label="Map of India by state">
        <defs>
          <pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="#E8711A" opacity="0.35" />
          </pattern>
          <filter id="lift" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#B4441C" floodOpacity="0.35" />
          </filter>
        </defs>
        {paths.map((p) => {
          const isSel = selected === p.name
          const isHover = hover === p.name
          const tiny = p.area < 40
          return (
            <g key={p.name}>
              <path
                d={p.d}
                tabIndex={interactive ? 0 : -1}
                role={interactive ? 'button' : undefined}
                aria-label={interactive ? `${p.name}` : undefined}
                aria-pressed={interactive ? isSel : undefined}
                onMouseEnter={() => interactive && setHover(p.name)}
                onMouseMove={(e) => move(e, p.name)}
                onMouseLeave={() => {
                  setHover(null)
                  setTip(null)
                }}
                onFocus={() => interactive && setHover(p.name)}
                onBlur={() => setHover(null)}
                onClick={() => interactive && onSelect?.(p.name)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(p.name))}
                className={`transition-[fill,stroke] duration-200 outline-none ${interactive ? 'cursor-pointer' : ''}`}
                fill={isSel ? '#B4441C' : isHover ? '#E8711A' : p.winter >= 2 ? '#FBD9B5' : '#FCE9D3'}
                stroke={isSel || isHover ? '#FFF6EC' : '#D9A877'}
                strokeWidth={isSel || isHover ? 1.6 : 0.8}
                filter={isSel || isHover ? 'url(#lift)' : undefined}
              />
              {tiny && interactive && (
                <circle
                  cx={p.centroid[0]}
                  cy={p.centroid[1]}
                  r={isSel || isHover ? 7 : 5}
                  fill={isSel ? '#B4441C' : '#E8711A'}
                  stroke="#FFF6EC"
                  strokeWidth="1.5"
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHover(p.name)}
                  onMouseMove={(e) => move(e, p.name)}
                  onMouseLeave={() => {
                    setHover(null)
                    setTip(null)
                  }}
                  onClick={() => onSelect?.(p.name)}
                />
              )}
            </g>
          )
        })}
      </svg>
      {tip && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-xl bg-ink-900 px-3 py-1.5 text-sm font-semibold text-cream-50 shadow-lift"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.name}
        </div>
      )}
    </div>
  )
}
