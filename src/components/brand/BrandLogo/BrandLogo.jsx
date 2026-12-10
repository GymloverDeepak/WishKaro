import { useId } from 'react'

/**
 * WishKaro logo mark: a purple→gold tile with a four-point celebration
 * sparkle. Decorative; pair it with the visible brand name.
 *
 * @param {{ size?: number, className?: string }} props
 */
export function BrandLogo({ size = 40, className }) {
  const gradientId = useId()
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="0.55" stopColor="#c26ad6" />
          <stop offset="1" stopColor="#f5c451" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={`url(#${gradientId})`} />
      <path
        d="M24 8.5c1.3 8.3 3.2 10.4 11.5 12-8.3 1.6-10.2 3.7-11.5 12-1.3-8.3-3.2-10.4-11.5-12 8.3-1.6 10.2-3.7 11.5-12z"
        fill="#fff"
      />
      <circle cx="35.5" cy="34.5" r="2.6" fill="#fff4d6" />
      <circle cx="13" cy="35" r="1.6" fill="#fff4d6" opacity="0.85" />
      <circle cx="36" cy="10.5" r="1.4" fill="#fff" opacity="0.7" />
    </svg>
  )
}
