# Product

<!-- impeccable:product-schema 1 -->

Design work reads this first. It records who Potluck is for and what it must
do. How the app looks is in `DESIGN.md`. Confirmed 2026-12-27.

## Platform

web

An installable web app, used mainly on a phone.

## Users

- **The main carer, first.** One person looks after nearly all the plants in a
  shared home, on an irregular routine: some weeks are regular and others are
  skipped. They often aren't sure what a plant needs, and find recording care a
  chore.
- **The occasional helper.** Someone else in the home who steps in now and then
  and doesn't know the plants. They need to see which plant is meant, what to
  do, and whether it's already been done, without being briefed.
- **Other households, eventually.** Nothing in the design should depend on one
  home, its rooms, its plants or its climate. This is a direction, not a launch
  plan.

This comes from one household's answers on 2026-12-27. No one else has been
asked yet.

## Product Purpose

Potluck tells you what your plants need now and remembers what you did, so good
care doesn't depend on expertise, a steady routine or careful record-keeping.

It's working when:

- the main carer can act on what it says without looking anything up
- logging is quick enough that the record stays true
- coming back after a skipped week is easy
- a helper can do a job correctly without asking

## Positioning

- **Pots and plants are separate things.** You water a pot and prune a plant,
  and several plants can share one pot.
- **Every date can explain itself.** Schedules are calculated from the plant,
  pot, spot and season, and corrected by what you find in the soil.
- **Every care value has a source or is marked as Potluck's estimate** (#17).

## Operating Context

- **During care:** standing at a plant with a phone in one hand, often with wet
  or dirty fingers.
- **How care gets logged:** one tap per plant, or a whole room at once and then
  untick what was skipped. These are the two that matter most.
- **How often:** unpredictable. Several days or weeks can pass between visits.
- **Setup and tidying:** adding pots and plants happens less often, and in
  bursts when a collection is first entered.
- **Claude:** can say what's due and why, log care, and add and update plants and pots, signed in as one
  person (`docs/claude.md`). Each person chooses off, look only, or make changes. It's an extra way in, and
  nothing should depend on it.

## Capabilities and Constraints

- **Today:** see what needs water or fertilizer now, by room, and finish it with one tap, put it
  off or skip it. Find a plant by name, common name or room. Add pots and plants, move a plant, and see where it has lived. Water
  a pot with one tap, a whole room at once, or every room in turn on a watering round, log other care, and see its history. Set how
  often a plant needs water and fertilizer, with a winter number, and see when it's next due
  and why. At the end of winter, say which plants have new growth, and only those leave winter early. The care guide's watering days change with the pot, its soil and its light, and with
  what someone finds in the soil: still damp, just right or bone dry. A care guide covers 31 common
  houseplants and 6 garden plants: watering, fertilizer, light, warmth, humidity, and whether each is
  harmful to people or to cats and dogs. See every plant by who it's harmful to, with the source.
  For new soil, see which mix suits a pot, why, and how much of each ingredient to use, and save
  recipes of your own. Keep a list of soil ingredients, fertilizer and empty pots, with what to buy, so
  recipes say what's missing and moving a plant suggests a pot that fits. Each person can sign in with their own account, and care shows who logged it. If someone
  already watered or fertilized a plant that day, the app says who and asks before saving another.
  A pest or disease has a treatment of its own, with follow-ups until it's gone.
  Before a trip, see what to water on the way out and what will need water while everyone is away.
  A plant sitter can tick that off from a link, with no account, and sees nothing else.
  A pot's moss pole has its own dates for wetting it, tying in new growth and extending it.
  Each plant is someone's or shared, and lists narrow to mine or shared. Add photos of a plant,
  compare any two, and choose to be reminded to take a new one. Install it on a phone, and get one
  notification a day, at a time each person picks, with what their own and the shared plants need.
  Start cuttings from a plant, follow each one until it roots, and pot it up as a plant with its history
  intact. Compare what has worked by what cuttings grew in, by season and by parent, and see a plant's
  ancestors and everything grown from it. Record that a plant died or left, with the likely cause, keep its
  photos and history, and see when several were lost the same way.
  Print a QR code for each pot, or write an NFC sticker, and scan it to see what the pot needs and log care.
  Download everything as one file, with spreadsheets and photos.
- **v1:** accounts, care logging, seasonal schedules with reasons, photos, push
  notifications and MCP (#1).
- Self-hosted, with accounts by invitation. Moves are kept as dated history.
- **Words to use:** "pot" in the app for any container; "plant" for one living
  thing; "location" for where a pot stands.
- Unknown is a valid answer. Missing facts, above all toxicity, show as unknown
  and are never guessed.

**Decided**

- The licence is Apache 2.0 (#3).
- When a pot holds plants with different owners, its tasks show for each of them
  (#8).

**Not decided**

- Whether Potluck becomes a public product, and how it would be offered

## Brand Commitments

- The name is **Potluck**.
- Plain, direct words. No guilt about missed care.

## Evidence on Hand

- One household's answers, from 2026-12-27.
- No plant photos, usage data, testimonials or complete care guide yet. Don't
  invent them; mark sample content as sample.

## Product Principles

1. **Say what to do first.** Lead with a clear instruction and keep the reason
   one tap away.
2. **Logging costs one tap.** Ask for more only when it changes the advice, and
   let it be skipped.
3. **Expect gaps.** After time away, show what matters now. Never a wall of
   overdue tasks, streaks or blame.
4. **Be honest about confidence.** Show when something is unknown, a general
   rule or a guess. Never sound surer than the source.
5. **Anyone can step in.** Every task makes sense to someone who doesn't know
   the plant.

## Accessibility & Inclusion

- WCAG 2.2 AA, in light and dark.
- Main actions work one-handed on a phone.
- Colour is never the only signal for a plant's or task's state.
