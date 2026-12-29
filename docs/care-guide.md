# Care guide

It's public, so it holds no one's own plants. In `shared/src`:

- `guide.ts`: watering and fertilizer for houseplants
- `garden.ts`: the same for garden plants
- `soil.ts`: which mix suits each houseplant, and what goes in it
- `place.ts`: light, warmth, humidity and safety for both
- `sources.ts`: every page they use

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

## Light, warmth and humidity

- Every temperature is in °F. The screen adds °C.
- `coldest` is the lowest that's safe. When a source only gives a hardiness rating or zone, use its
  warm end and mark it as worked out.
- For a garden plant, `coldest` is the coldest winter it lives through **in the ground**. Roots in a
  pot get colder.
- Leave out `warmth` or `humidity` when no source gives it.

## Safety

People, and cats and dogs, each get their own answer: harmful, sap can irritate, listed as non-toxic,
or unknown.

- **"Listed as non-toxic" needs a source that names that plant.** Never work it out from a relative. For
  cats and dogs, the source has to be about them. If it doesn't say who it's for, add a note.
- **A warning can go further than its source,** such as from a whole genus to one species, because a
  wrong warning does no harm. Mark it as worked out.
- **Everything else is unknown,** and the app says to treat it as harmful.
- If the plant's species isn't one the guide knows, someone picked the closest guide by hand. The app
  then shows "non-toxic" as unknown, and still shows warnings.
- A plant with no guide picked still gets the answer for its species, if the guide knows that name.
- The ASPCA doesn't allow copying its list, so only link to it.

## Garden plants

They have no days, because outdoors depends on the weather (#34). `watering` finishes "Water…", such as
"in long dry spells", and shows in the plant's details instead of a date.

## Changing it

- Plants save an entry's key, never its numbers. A better number reaches everyone who follows the
  guide, and no one who set their own.
- Never rename or remove a published key.
- `names` match the whole name only. Add one only if it means this plant and nothing else, and use
  `genera` only when every species in it is cared for alike.
- After rereading every link, change `guideChecked`.

## Moss poles

`shared/src/pole.ts` says how often to look after a moss pole. A pole belongs to its pot, so its days
don't depend on the plants. The Royal Horticultural Society says to keep moss or coir damp so stems
root into it, and to tie on any that stray. The University of Wisconsin says to water the pole as
well as the pot. **None says how often, so every number is Potluck's estimate.**

| Job | Every | |
|---|---|---|
| Wet the pole | 3 days | all year, because the pole holds less water than the soil. Not for a pole that isn't moss or coir |
| Tie in new growth | 30 days | paused in winter |
| Extend the pole | 90 days | paused in winter. A reminder to look, because Potluck doesn't know how tall the plant is |

- They count from when the job was last done, or from the day the pole went in. With neither, there's
  no date.
- Without a winter setting, nothing pauses.
- After rereading every link, change `poleChecked`.

## Cuttings

`shared/src/propagation.ts` says how often to look after a cutting while it grows roots. What it grows in
decides, not its kind of plant, so the care guide's days wait until it's potted up.

| Growing in | Every | |
|---|---|---|
| Water | 7 days | fresh water. Montana State says weekly, and Iowa State once or twice a week |
| Soil or perlite | 3 days | **Potluck's estimate** |
| Moss | 4 days | **Potluck's estimate** |
| LECA | 7 days | **Potluck's estimate** |
| Something else | no number | the person sets one |

- For everything but water, the sources say to keep it moist and not soaked, and not how often. The
  number is a reminder to look, and the day says to water if the top is starting to dry.
- A cutting is never fertilized, and winter, the pot and the light don't change its days.
- Iowa State and Illinois say to pot up when the roots are about an inch long.
- After rereading every link, change `propagationChecked`.

## Fitting the days to a pot

`shared/src/fit.ts` changes the guide's watering days for the pot, its soil, its light and its room. It never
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
| Cool room, under 18 °C (64 °F) | 10% longer | only with a [sensor](home-assistant.md#room-sensors) |
| Warm room, over 24 °C (75 °F) | 10% shorter | |
| Dry air, under 40% | 10% shorter | |
| Humid air, over 60% | 10% longer | |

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

- **A room's air is its average over the last week** (`shared/src/air.ts`), and needs 3 days of readings.
  Once it counts, it takes 1 °C or 3 points past the limit to stop, so dates don't move back and forth.
  A sensor that's quiet for a day changes nothing. Where the limits are is also Potluck's estimate.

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
| Pothos, 6-inch plastic, warm and dry room | 10, 14 | 8, 11 |
| Pothos, 6-inch plastic, cool room | 10, 14 | 11, 15 |
| Boston fern, 3-inch terracotta, on a south sill | 4, 7 | 2, 4 |

## New growth

Winter comes and goes with the length of the day. At the end of it, someone can say what one plant is
doing (`server/src/plants/growth.ts`):

- **New growth:** no more winter for that plant until the days get shorter again.
- **Not yet:** 2 more weeks of winter, then the length of the day decides again. That's when Potluck asks again.
- **No answer:** nothing changes.

Potluck asks from 10 hours of daylight until 4 weeks after 12 hours. In a plant's details it's there from
the shortest day on. It isn't asked when winter changes none of the plant's numbers, outdoors, in
water, or when winter is switched by hand. The 2 and 4 weeks are Potluck's own estimates.

## Pests and diseases

`shared/src/problems.ts` has what each one looks like, what to do, and how often to repeat it.

- **From a source:** spider mites every 10 days, whiteflies every 7 and scale every 21.
- **Potluck's estimates:** every 7 days for aphids, mealybugs, thrips and fungus gnats, where the sources
  say to repeat it but not when. For diseases, a look after 14 days. So is how many treatments to plan,
  except for spider mites, where the source says at least two.
- **They're only a start.** Each treatment keeps its own numbers, so changing these changes nothing
  already going on.
- **Never name a brand or a dose.** The label decides, and what's allowed differs from place to place.

## Before a trip

`server/src/trips/plan.ts` uses the same watering dates, looked at further ahead. Two rules are Potluck's estimates:

- **The last round** covers everything due up to 3 days before leaving, so nothing is watered twice in a few days.
- **A little early** needs half the wait to be over, a plant that `early.ts` says doesn't mind, and a drainage
  hole. It's only suggested when it means fewer waterings while they're away.

## Soil mixes

`shared/src/soil.ts` suggests a mix when a pot gets new soil. **Which mix suits a plant** has a source
like any other value. What goes in each mix does too, though not every page gives amounts.

- **It starts from the plant's usual mix.** The pot and its care can move it one step between
  moisture-holding, regular and chunky:

| One step faster | One step slower |
|---|---|
| Soil checks say it stays damp | Soil checks say it dries out |
| No drainage holes | Terracotta or fabric, under 135 mm (5.3 inches) wide |
| Watered at 60% of its days or sooner | Watered at 160% of its winter days or later |

- **Reasons that pull both ways cancel out,** by count. Soil checks beat how often it's watered.
- **How often it's watered** is the middle wait of the last six, and needs at least four.
- **Cactus mix and orchid bark never move,** and nothing moves to them. Wet roots kill those plants
  sooner than dry ones.
- **In a shared pot,** the plant that needs the fastest drying mix decides, for the same reason.
- **A recipe of someone's own** says which mix it dries like. Only that changes dates.

These steps are Potluck's estimates, and so are the amounts. They're for a round pot that narrows to
70% at the bottom, is 90% as deep as it's wide unless its height is known, and has a little room at the
rim. Roots take up space, so the screen says less is needed. `mixes.test.ts` checks these:

| Width | Fills it |
|---|---|
| 4 inches | 0.5 litres |
| 6 inches | 1.6 litres |
| 8 inches | 3.7 litres |
| 10 inches | 7.5 litres |

## The next pot

Moving a plant that has its pot to itself suggests an empty one (`nextPot` in `shared/src/supplies.ts`).
The University of Illinois says 2 inches wider, with drainage holes. Potluck takes the closest to that,
from about 1 to 2½ inches wider, and leaves out pots known to have no holes.
