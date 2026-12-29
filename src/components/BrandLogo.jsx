// A brand's mark, everywhere a brand appears (instead of a coloured dot): its Instagram picture, or its initials on the
// brand's colour while there is none. A picture gets a thin ring in the brand's colour: sister brands can have almost the same logo.
// A pizzeria gets a pizza slice instead (Bruno, 2026-12-23: its picture is too close to its sister brand's).
// Decorative: the brand's name is always written next to it or given in `label`.
import { useState } from 'react'
import { logoUrl } from '../lib/api'

const missing = new Set() // brands with no picture: asked once per visit
const initials = (name) => { const w = name.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)); return ((w[0]?.[0] ?? '?') + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase() }
const isPizza = (name) => /pizza/i.test(name)

/** A slice in white; the pepperoni are holes that show the brand's colour. */
const Pizza = ({ size }) => (
  <svg data-pizza width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M3 6.4C5.5 4.5 8.6 3.5 12 3.5s6.5 1 9 2.9l-1.2 1.9C17.6 6.7 14.9 5.9 12 5.9s-5.6.8-7.8 2.4z" />
    <path fillRule="evenodd" d="M5.3 9.9C7.2 8.5 9.5 7.8 12 7.8s4.8.7 6.7 2.1L12 21.5zM9.7 10.2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM14.2 11.2a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM11.9 14.9a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" />
  </svg>
)

export default function BrandLogo({ brand, size = 22, label = false, ring = true, className = '' }) {
  const [, again] = useState(0)
  if (!brand) return null
  const pizza = isPizza(brand.name)
  const has = !pizza && !missing.has(brand.key)
  return (
    <span data-logo role={label ? 'img' : undefined} aria-label={label ? brand.name : undefined} aria-hidden={label ? undefined : true} title={brand.name}
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full align-middle font-extrabold leading-none text-white ${className}`}
      style={{ width: size, height: size, background: brand.color, fontSize: Math.round(size * 0.42), boxShadow: has && ring ? `0 0 0 ${size < 24 ? 1.5 : 2}px ${brand.color}` : undefined }}>
      {pizza ? <Pizza size={Math.round(size * 0.7)} /> : <span aria-hidden="true">{initials(brand.name)}</span>}
      {has && <img src={logoUrl(brand.key)} alt="" loading="lazy" draggable={false} onError={() => { missing.add(brand.key); again((n) => n + 1) }}
        className="absolute inset-0 h-full w-full bg-white object-cover" />}
    </span>
  )
}
