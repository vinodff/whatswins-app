import { useId } from 'react'

const BUBBLE = 'M23 14.5h18a11.5 11.5 0 0 1 11.5 11.5v5.5a11.5 11.5 0 0 1-11.5 11.5H26.5L13 50.5l3.2-9.6A11.5 11.5 0 0 1 11.5 31.5V26A11.5 11.5 0 0 1 23 14.5z'
const CHECK = 'M32.5 40.5l7.5 7.5L54 33.5'
/** Green of the ConvoWins icon (public/favicon-96x96.png and friends). */
export const MARK_GREEN = '#a6e506'

/** The ConvoWins mark: a chat bubble with a green check. Matches the favicon and app icons.
 *  The gap around the check is cut out with a mask, so the mark works on any background. */
export function BrandMark({ size = 28, light = false, className }: { size?: number; light?: boolean; className?: string }) {
  const id = 'cw-mark-' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const ink = light ? '#ffffff' : '#000000'
  return (
    <svg width={Math.round((size * 51) / 44)} height={size} viewBox="7.5 11 51 44" aria-hidden="true" className={className}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
        <rect width="64" height="64" fill="#fff" />
        <path d={CHECK} fill="none" stroke="#000" strokeWidth="11.5" strokeLinecap="round" strokeLinejoin="round" />
      </mask>
      <g mask={`url(#${id})`}>
        <path d={BUBBLE} fill="none" stroke={ink} strokeWidth="5.6" strokeLinejoin="round" />
        <circle cx="23.5" cy="28.5" r="3.1" fill={ink} />
        <circle cx="32" cy="28.5" r="3.1" fill={ink} />
        <circle cx="40.5" cy="28.5" r="3.1" fill={ink} />
      </g>
      <path d={CHECK} fill="none" stroke={MARK_GREEN} strokeWidth="7.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
