const paths = {
  pot: 'M5 8h14v4H5ZM6.5 12l1.5 8h8l1.5-8',
  plant: 'M5 19C4 10 9 4 20 4c0 11-6 16-15 15ZM5 19l8-8',
}

const rims = ['border-rim-blue', 'border-rim-pink', 'border-rim-green', 'border-rim-orange']

/** The same id always gets the same rim. */
const rimFor = (id: string) =>
  rims[[...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % rims.length]

/** Stands in for a photo until there is one. The name is always beside it. */
export function Plate({ of, id }: { of: 'pot' | 'plant'; id: string }) {
  return (
    <span
      aria-hidden
      className={`size-12 shrink-0 rounded-full border-[2.5px] p-0.5 ${rimFor(id)}`}
    >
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
    </span>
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
