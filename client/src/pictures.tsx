import type { Photo } from '@potluck/shared'
import { useState } from 'react'

const paths = {
  pot: 'M5 8h14v4H5ZM6.5 12l1.5 8h8l1.5-8',
  plant: 'M5 19C4 10 9 4 20 4c0 11-6 16-15 15ZM5 19l8-8',
}

const rims = ['border-rim-blue', 'border-rim-pink', 'border-rim-green', 'border-rim-orange']

/** The same id always gets the same rim. */
const rimFor = (id: string) =>
  rims[[...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % rims.length]

export const photoUrl = ({ id }: Photo, size: 'large' | 'small') =>
  `/api/photos/${id}${size === 'small' ? '/small' : ''}`

/** The latest photo, or a drawing until there is one. The name is always beside it. */
export function Plate(props: {
  of: 'pot' | 'plant'
  id: string
  photo?: Photo | null
  /** The picture itself, where a photo's address can't be opened. */
  src?: string
  large?: boolean
}) {
  const { of, id, photo, src = photo ? photoUrl(photo, 'small') : undefined, large } = props
  const [broken, setBroken] = useState<string>()
  return (
    <span
      aria-hidden
      className={`${large ? 'size-20' : 'size-12'} shrink-0 rounded-full border-[2.5px] p-0.5 ${rimFor(id)}`}
    >
      {src && broken !== src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="size-full rounded-full object-cover dark:brightness-[.82]"
          onError={() => setBroken(src)}
        />
      ) : (
      <span className="grid size-full place-items-center rounded-full bg-soft text-leaf">
        <svg
          viewBox="0 0 24 24"
          className="size-3/5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={paths[of]} />
        </svg>
      </span>
      )}
    </span>
  )
}

const icons = {
  today: 'M5 6h14v14H5ZM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4',
  plants: paths.plant,
  propagation: 'M7 12h10l-1.2 9H8.2ZM12 17V8M12 9.5C8.5 9.5 6.5 7.5 6.5 4 10 4 12 6 12 9.5ZM12 8c0-3 2-5 5.5-5 0 3.5-2 5-5.5 5Z',
  water: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z',
  fertilize: 'M12 21V11M12 14c-5 0-7-3-7-7 5 0 7 3 7 7ZM12 11c0-4 2-7 7-7 0 5-2 7-7 7Z',
  // It asks a question.
  check: 'M8.5 8.5a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3M12 18.5h.01',
  wetPole: 'M5 21V3h5v18ZM17 8c2 2.5 3 4 3 5.5a3 3 0 0 1-6 0c0-1.5 1-3 3-5.5Z',
  tieIn: 'M12 3v18M12 12c-3-4-8-3-8 0s5 4 8 0c3-4 8-3 8 0s-5 4-8 0',
  extendPole: 'M5 21V9h5v12ZM17 20V5M13.5 8.5 17 5l3.5 3.5',
  // A bug.
  treat: 'M9 8a3 3 0 0 1 6 0M8 8h8v6a4 4 0 0 1-8 0ZM4 7l4 3M20 7l-4 3M4 13h4M16 13h4M5 19l3.5-2.5M19 19l-3.5-2.5',
  more: 'm9 6 6 6-6 6',
  tick: 'm5 12 5 5L20 7',
  add: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4 4',
  camera: 'M4 8h4l1.5-3h5L16 8h4v11H4ZM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  image: 'M4 5h16v14H4ZM4 16l4.5-4.5L13 16l3-3 4 4M15 9h.01',
}

/** The marks of a moss pole's jobs, wherever they appear. */
const look = 'bg-tag-pole text-tag-pole-ink'
export const poleLooks = {
  WET_POLE: { icon: 'wetPole', look },
  TIE_IN: { icon: 'tieIn', look },
  EXTEND_POLE: { icon: 'extendPole', look },
} as const

export function Icon({ of, className }: { of: keyof typeof icons; className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[of]} />
    </svg>
  )
}

/** The sprout from the app icon. */
export function Sprout() {
  return (
    <svg aria-hidden viewBox="0 0 180 180" className="size-40">
      <circle cx="90" cy="90" r="87" strokeWidth="5" className="fill-card stroke-rim-blue" />
      <circle cx="90" cy="90" r="68" strokeWidth="3" className="fill-none stroke-line" />
      <g transform="translate(9 6) scale(.9)">
        <path
          className="fill-leaf"
          d="M90 122C58 116 44 92 48 58 82 58 98 82 90 122ZM90 122C84 88 100 54 138 46 146 86 126 116 90 122Z"
        />
        <path
          className="fill-none stroke-card"
          strokeWidth="4.5"
          strokeLinecap="round"
          d="M90 122C84 102 74 86 62 74M90 122C94 96 108 76 124 60"
        />
        <path className="stroke-leaf" strokeWidth="5" strokeLinecap="round" d="M90 122V140" />
      </g>
    </svg>
  )
}
