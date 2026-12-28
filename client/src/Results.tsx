import type { Everything } from './api'
import { mediumWords } from './cuttings'
import { Sheet } from './Sheet'
import { countTries, rootWords, workedWords, type Tries } from './tries'
import { Button, SheetActions } from './ui'
import { nameAll, plantName } from './words'

/** How cuttings turned out. The counts come first, so a few tries never look like more. */
export function Results({ everything, onClose }: { everything: Everything; onClose: () => void }) {
  const { all, media, seasons, parents } = countTries(everything)
  const names = nameAll(everything).plants
  const past = new Map(everything.past.map((plant) => [plant.id, plantName(plant)]))

  const group = (id: string, title: string, rows: (Tries & { key: string | null; name: string })[]) => (
    <section aria-labelledby={`by-${id}`}>
      <h3 id={`by-${id}`} className="text-lg leading-[1.15]">
        {title}
      </h3>
      <ul className="divide-y divide-line">
        {rows.map((tries) => (
          <li key={tries.key} className="py-2.5">
            <p className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-semibold wrap-anywhere">{tries.name}</span>{' '}
              <span className="shrink-0">{workedWords(tries)}</span>
            </p>
            <p className="text-[0.9375rem] text-muted">
              {[rootWords(tries), tries.growing > 0 && `${tries.growing} still growing`].filter(Boolean).join('\u00a0· ')}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <Sheet title="What has worked" onLeave={onClose}>
      <div>
        <p className="text-[1.375rem] leading-[1.15] font-semibold">{workedWords(all)}</p>
        {rootWords(all) && <p className="text-muted">{rootWords(all)}</p>}
      </div>
      {group('medium', 'By what they grew in', media.map((one) => ({ ...one, name: mediumWords[one.key] })))}
      {group('season', 'By when they were started', seasons.map((one) => ({ ...one, name: one.key })))}
      {group(
        'parent',
        'By parent plant',
        parents.map((one) => ({
          ...one,
          name: one.key === null ? 'No parent set' : (names.get(one.key) ?? past.get(one.key) ?? 'Plant'),
        })),
      )}
      <p className="text-muted">
        Worked means it was potted up, or left with roots.
        {all.growing > 0 && " Cuttings still growing aren't counted yet."}
        {all.unknown > 0 && ` ${all.unknown} left before rooting without dying, so ${all.unknown === 1 ? "it isn't" : "they aren't"} counted.`}{' '}
        A few tries can be luck. Potluck shows a percentage from 10.
      </p>
      <SheetActions>
        <Button className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </SheetActions>
    </Sheet>
  )
}
