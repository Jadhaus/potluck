# Care guide

`shared/src/guide.ts` holds what Potluck knows about each kind of plant. It's public, so it
holds no one's own plants.

## Every value says where it came from

- **From a source:** the page says it, give or take rounding.
- **Worked out:** the page says something that leads to it, such as "every third watering".
  Add a note saying how.
- **Potluck's estimate:** no page gives a number. Add a note saying what it's based on. Watering
  days are for a medium pot in bright, indirect light. Set `mix` if they expect something other than
  regular potting mix.

Use universities, botanical gardens and the Royal Horticultural Society. Read the page itself, not
a search summary, and write it in your own words. Before using a new site, read its terms, then add
it to the list in `server/src/plants/guide.test.ts`. When sources disagree about fertilizer, use
the gentlest and list the others in `differs`.

## Changing it

- Plants save an entry's key, never its numbers. A better number reaches everyone who follows the
  guide, and no one who set their own.
- Never rename or remove a published key.
- `names` match the whole name only. Add one only if it means this plant and nothing else, and use
  `genera` only when every species in it is cared for alike.
- After rereading every link, change `guideChecked`.

## Fitting the days to a pot

`shared/src/fit.ts` changes the guide's watering days for the pot, its soil and its light. It never
changes a number someone set, fertilizer, water changes, or anything outdoors. A fact that isn't
filled in changes nothing.

Sources say what dries faster or slower. **None says by how much, so every amount here is Potluck's
estimate.**

| What | Wait | |
|---|---|---|
| Pot under 3.5 inches wide | 35% shorter | |
| 3.5 to 5.3 inches | 20% shorter | |
| 5.3 to 8.7 inches | same | the medium pot the guide is for |
| 8.7 to 11.8 inches | 20% longer | |
| 11.8 inches or more | 40% longer | |
| Terracotta or fabric | 20% shorter | other materials change nothing |
| Moisture-holding mix or moss | 20% longer | than regular potting mix |
| Chunky mix | 15% shorter | |
| Cactus mix or orchid bark | 25% shorter | |
| Direct sun | 20% shorter | than bright light |
| Medium light | 20% longer | |
| Low light | 50% longer | |

- **They multiply,** and together stop at half and 1.75 times the guide's days. The result is rounded
  to a whole day.
- **Soil is compared with the mix the plant's guide expects** (`mix`). A cactus in cactus mix changes
  nothing, and in regular mix it waits longer.
- **Light comes from the window,** following the University of Illinois:

| Distance | Sunny side | East or west | Shady side |
|---|---|---|---|
| Up to 3 feet | direct | bright | medium |
| 3 to 5 feet | bright | medium | low |
| 5 to 10 feet | medium | low | low |
| More | low | low | low |

  The sunny side is south, or north below the equator, so it needs a latitude. A grow light counts as
  at least medium from 6 hours a day and bright from 12, which are also estimates.

### What soil checks change

People can say how the soil was: still damp, just right or bone dry. That fine-tunes the days above
for one pot (`server/src/plants/soil.ts`). It never changes a number someone set. **These amounts are
Potluck's estimates too.**

| Answer | The next waits | This time |
|---|---|---|
| Still damp, on its day or later | a tenth longer | asks again after a fifth of the wait, from 1 to 7 days |
| Still damp, before its day | same | its date stays |
| Just right | same | logs a watering |
| Bone dry, up to a day after its day | a tenth shorter | logs a watering |
| Bone dry, later than that | same, because someone was only late | logs a watering |

- **Always at least a day the first time.** Longer waits round up and shorter ones round down.
- **Each wait counts once,** however often it's checked. One longer and one shorter cancel out.
- **It stops at half as long, or half as long again,** as the pot's days without it.
- **It starts over** after fresh soil, when a plant moves in or out, and when the pot's size, material,
  mix, light, location or its plant's guide is changed. Its owner can start it over too.

| Days before | Still damp once | Twice | Bone dry once |
|---|---|---|---|
| 4 | 5 | 5 | 3 |
| 10 | 11 | 12 | 9 |
| 14 | 16 | 17 | 12 |
| 30 | 33 | 36 | 27 |

### Examples

Days in the growing season, then in winter. `fit.test.ts` checks the same ones.

| Plant | Guide | Here |
|---|---|---|
| Pothos, 6-inch plastic, right by an east window | 10, 14 | 10, 14 |
| Pothos, 4-inch terracotta | 10, 14 | 6, 9 |
| Monstera, 10-inch plastic, chunky mix, 5 to 10 feet from a south window | 10, 14 | 12, 17 |
| Snake plant, 6-inch plastic, cactus mix, no window nearby | 21, 30 | 32, 45 |
| Succulent, 4-inch plastic, regular mix, on a south sill | 21, 28 | 18, 24 |
| Moth orchid, 5.5-inch plastic, moss instead of bark | 7, 10 | 11, 16 |
| Boston fern, 3-inch terracotta, on a south sill | 4, 7 | 2, 4 |
