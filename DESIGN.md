---
name: Potluck
description: A calm, friendly list of what your plants need, served on painted plates.
colors:
  page: "#e6eef8"
  page-dark: "#0d1219"
  card: "#ffffff"
  card-dark: "#161e29"
  ink: "#14264a"
  ink-dark: "#dfe6f0"
  muted: "#51617f"
  muted-dark: "#97a5b8"
  line: "#dbe4f0"
  line-dark: "#263140"
  soft: "#e6edf8"
  soft-dark: "#212c3b"
  action: "#2b50bd"
  action-dark: "#2b4275"
  action-hover: "#22419c"
  action-hover-dark: "#35508a"
  action-ink: "#ffffff"
  action-ink-dark: "#dce6fb"
  accent: "#2b50bd"
  accent-dark: "#9db8f2"
  leaf: "#3f8f4c"
  leaf-dark: "#6fae79"
  warning: "#a3242b"
  warning-dark: "#ffb3ad"
  rim-blue: "#2b50bd"
  rim-blue-dark: "#4a66a8"
  rim-pink: "#e2557f"
  rim-pink-dark: "#96496a"
  rim-green: "#3f8f4c"
  rim-green-dark: "#3f7348"
  rim-orange: "#e98a2b"
  rim-orange-dark: "#94622f"
  tag-water: "#d2e0fb"
  tag-water-ink: "#173a86"
  tag-water-dark: "#1c3052"
  tag-water-ink-dark: "#a9c6f5"
  tag-fertilize: "#d5ecd8"
  tag-fertilize-ink: "#1f4d28"
  tag-fertilize-dark: "#1b3522"
  tag-fertilize-ink-dark: "#a5d6ae"
  tag-pole: "#e6dcf6"
  tag-pole-ink: "#4b2f7f"
  tag-pole-dark: "#2e2645"
  tag-pole-ink-dark: "#cbb9ee"
  tag-check: "#fadfbd"
  tag-check-ink: "#6b3900"
  tag-check-dark: "#3b2c18"
  tag-check-ink-dark: "#e8c18c"
typography:
  display:
    fontFamily: "Gabarito Variable, Figtree Variable, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.1
  headline:
    fontFamily: "Gabarito Variable, Figtree Variable, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.15
  title:
    fontFamily: "Gabarito Variable, Figtree Variable, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.2
  body:
    fontFamily: "Figtree Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Figtree Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.35
rounded:
  control: "12px"
  card: "18px"
  plate: "50%"
spacing:
  row: "12px"
  card: "14px"
  section: "24px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.action-hover}"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-quiet:
    textColor: "{colors.muted}"
    typography: "{typography.label}"
    height: "44px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  field:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "44px"
  tag-water:
    backgroundColor: "{colors.tag-water}"
    textColor: "{colors.tag-water-ink}"
    height: "24px"
  tag-fertilize:
    backgroundColor: "{colors.tag-fertilize}"
    textColor: "{colors.tag-fertilize-ink}"
    height: "24px"
  tag-pole:
    backgroundColor: "{colors.tag-pole}"
    textColor: "{colors.tag-pole-ink}"
    height: "24px"
  tag-check:
    backgroundColor: "{colors.tag-check}"
    textColor: "{colors.tag-check-ink}"
    height: "24px"
---

# Design System: Potluck

Chosen on 2026-12-27 after three rounds of mockups (#47). Parts marked
**planned** were designed in those mockups but aren't in the app yet.

## Overview

**Creative North Star: "Everyone brought a plate"**

Potluck is a short, clear list first. The playful part is small and comes from
the name: every plant and pot sits on a round plate with a painted rim, and the
names are set in a chunky, friendly typeface. Everything else stays quiet so
someone holding a watering can sees what to do at a glance.

**Key Characteristics:**

- Pale blue page, white cards, navy text
- Round plates with rims in four colours
- Simple lists, with small controls and full-size tap areas
- A dark mode that is properly dark

## Colors

Cool blues for the app, with the brighter colours kept for plates and tags.
Colours are named for their job. In `client/src/index.css` each one is defined
once with a light and a dark value; a `-dark` name above is the dark value of the
same colour, not a separate one.

### Primary

- **Blueberry** (`action`, `accent`): main buttons, focus rings, the current tab.

### Secondary

- **Plate rims** (`rim-*`): blue, pink, green and orange. They mean nothing; a
  plant or pot simply keeps the same one.
- **Leaf** (`leaf`): the sprout and the plant icon.

### Tertiary

- **Task colours** (`tag-*`): pale blue for Water, pale green for Fertilize, apricot for Check, pale
  violet for a moss pole's three jobs, told apart by their icons.

### Neutral

- **Page, card, soft**: the background, what sits on it, and quiet fills inside a card.
- **Ink, muted**: main text, and supporting text and field outlines.
- **Line**: dividers between rows. Decoration only, never the edge of a control.
- **Warning**: error text.

### Named Rules

**The Words First Rule.** Colour never carries meaning alone. A tag has an icon
and a word, and an error says what went wrong.

**The Lights Off Rule.** Dark mode isn't light mode inverted. Surfaces stay close
to black, buttons and tags are deep colours with pale text, and photos are
dimmed to about 82% brightness.

## Typography

**Display Font:** Gabarito
**Body Font:** Figtree

**Character:** Gabarito is round and sturdy without being cute. Figtree is plain
and easy to read small. Potluck serves both itself, so no request goes to a font
company.

### Hierarchy

- **Display** (700, 32px, 1.1): the one title at the top of a screen.
- **Headline** (700, 22px, 1.15): section and form titles.
- **Title** (700, 18px, 1.2): the name on a row.
- **Body** (400, 16px, 1.4): everything else. Never below 16px in a field.
- **Label** (600, 15px, 1.35): links in rows and supporting facts. 13px is the
  smallest size, for the tab bar only.

### Named Rules

**The Whole Name Rule.** Plant names wrap; they are never cut off.

**The Which Pot Rule.** No two pots, buttons or choices read the same. A pot without a
name goes by what's in it ("Pot with Basil"), or by where it is when it's empty ("Empty
pot (Bedroom)"). Size and material come second. If two still match, add the first thing
that differs, then a number ("1 of 2"). A plant's history says what each pot is, its room
and what's in it now, because its contents were different then. `nameAll` and `pastPlace`
in `client/src/words.ts` do this.

## Layout

One column, at most 672px wide, with 16px at the sides. Designed at 390px first.

- 24px between sections, 12px between cards, 14px inside a card.
- In a row: plate, then name and facts, then the action on the right.
- Every control has a tap area of at least 44 by 44px, even when it looks smaller.

## Elevation & Depth

Flat. White cards on a tinted page are enough, and in dark mode the card is a
step lighter than the page. No shadows, and no card inside a card. A sheet dims the
page behind it instead.

## Shapes

- Circles for plates, photos and ticks.
- 18px corners on cards, 12px on controls.
- Printed tags are plain squares with a dashed cut line, because a QR code needs clear space around it.

No wavy edges, tape or handwriting. Those were tried and dropped.

## Components

### Buttons

Only as wide as their words.

- **Primary:** blueberry with white text. One per form or screen.
- **Secondary:** card-coloured with a thin muted outline.
- **Quiet:** underlined muted text, for small actions beside something else.
- **Whole row:** a row's name is its button, and a tap anywhere on the row counts. Use this instead
  of repeating "Details" down a list. The row's other control sits on top, on the right.
- **Hover / Focus:** a darker or softer fill; a 2px accent ring, 2px away.

### Plates

A circle with a 2.5px painted rim, a thin gap, then the photo or an icon. 48px
in a list, so the names under each other line up. Without a photo it shows a small drawing,
never an empty circle.

### Cards / Containers

18px corners, 14px padding, no border or shadow. Rows inside are split by a thin
line.

### Inputs / Fields

44px high, 12px corners, a 1px muted outline, and the label always above.

Every field that can be skipped says "(optional)" after its label, which the shared
fields add by themselves. Essentials come first; the rest folds under **More details**,
open when editing. Sizes have a unit next to them, and the device remembers it.

A field can have one short line under it for what its label can't say. When two fields look alike
but only one changes dates, both say so: **Soil** sits with the pot's size and material, and
**Soil notes** says it's only a note.

An error sits right under its field, in warning red with a thicker red outline,
and the field gets the focus. A problem with no field goes above the buttons.

**Filters** are round, sit in one row that scrolls sideways, and only one is on at a time.

**Search** is the one field with no label above: an icon and "Find a plant, pot or room" inside it.
It matches the care guide's common names too. Under it, filters show whose plants, or one
room. Lists of 5 or fewer have neither.

### Sheets

Forms and details open over the page, which dims and stays exactly where it was.
A sheet rises from the bottom on a phone and sits in the middle on a wider screen.

- 18px corners, card colour, title first. Its buttons stay in reach at the bottom.
- Cancel, Escape, the back gesture and a tap outside all leave it. If something was
  entered, it asks first, right where the buttons were.
- A plant's details link to its pot, and a pot's list its plants. **Back** returns to the first one.
- Closing it returns to the button that opened it. Never put one sheet over another: the
  next one takes its place, and leaving that goes back.
- After adding a pot, the sheet offers what's likely next: its plant, another pot, or
  Done. Only do this where people add several in a row.
- A row has one control besides itself, so its other actions live in the sheet it opens.

### Details

What someone came for first, and everything else one tap away. A row opens the same details from Today and
from Plants. The title is just the name, and the line under it has the room, size and owner.

1. A tile for each job, in its colours: the task mark's icon and verb, when, and what to check.
2. **Water**, and **Other care** beside it. An empty pot has **Add a plant** instead of Water.
3. The plants, if it's a pot.
4. A row each for the moss pole if there is one, **Closer dates** while the pot has facts missing, why these dates, the schedule, the care guide, history, safety and past homes. The value
   on the right often saves opening it. A down arrow opens in place, and a right arrow goes to
   another sheet.
5. Edit, Move or Add a plant, and Close stay at the bottom. **It's a cutting**, **Died or gone** and
   **Remove** are quiet links at the end.

The **moss pole** row says what it needs next, and holds its three jobs instead of tiles, so the pot's
own stay first. It opens by itself while the pole has no dates.

Never fold away a warning, or a question that has to be answered before there's a date.

### Logging care

- **Watering** is the round button with a drop on a row in Plants. One tap saves it. It turns
  into a tick, and the row says how long ago and who, unless it was you: "Watered 2 hours ago by
  Sam". Tapping it again offers undo or another watering. If it didn't save, that's said right
  under the row.
- **Already done that day** by someone else, on a screen that's out of date: nothing is saved
  until the person has seen who did it and when. **Leave it** is the main button, and logging
  another is one more tap. This covers water and fertilizer. Say what happened, never whose fault.
- **Everything else** is **Other care** in Details: tick what was done, then save. The day
  starts as today; the amount and notes fold under More details. A plant's form has its pot's jobs
  too, and Potluck puts each where it belongs.
- **A whole room** starts with everything ticked, so people untick what they skipped.
  Anything already watered that day starts unticked, and the form says why. If someone waters one
  while the form is open, saving unticks it and says so. The button counts what will be saved. It
  saves all of it or none.
- Offer only what fits. Water, fertilizer and soil belong to the pot, so a pot's form
  leaves out pruning, and a plant's form says when care counts for others in the pot.
- Say when it was last done, never that it's late.

### Due dates

- A row says when it's next needed: "Water in about 3 days", then "Ready for water". Never
  "late" or "overdue", and one job per pot however long it's been. What to check first, and a
  warning when plants need different care, are in its details.
- **Details** has a tile for each job, then the reason and the numbers behind it one tap down.
- When the pot, soil or light moved a date, the reason adds one line: "Usually 14 days. Sooner for
  its 4-inch pot and terracotta, later for low light." How much each one did is in the care guide's
  sheet, under **In its pot and spot**.
- With no date, say what's missing and how to fix it, with the button that fixes it in the same tile:
  **Say when it was last watered** opens the form with the job ticked and the day empty. Don't guess a number.
- Leave out the year when a day is within 180 days, as in "Water around Feb 3". History keeps it.
- A shared pot follows the plant that needs it first. Say which one, and warn when another
  needs it half as often or less.
- **Closer dates** names what's missing, such as "Add soil and light", and opens the pot at the first
  one. It only shows when the answer would change a date.
- Paused in winter means no fertilizer date until winter is over, even if it was due before.

### New growth

- At the end of winter, one row at the foot of Today asks **New growth yet?** and opens one plant at a
  time, room by room. Any can be skipped, and nobody is reminded: without an answer, dates follow the
  length of the day.
- Two equal answers, each saying what it does: **New growth**, winter is over, and **Not yet**, 2 more
  weeks. The sheet gives that plant's own numbers first, because the answer changes its dates.
- The same question is in a plant's details from the shortest day on, with this year's answer and
  **Take that back**. The rest of the year it isn't there.

### Pests and diseases

- A problem belongs to one plant. **Pest or disease** in its details adds one: pick it, or read what to
  look for, and the treatment is filled in. How often and how many are under More details.
- **Treatments** has its own part of Today, after the rooms, and isn't in a watering round. A treatment
  is ticked like any other task and stays, ticked, until tomorrow.
- After the last planned treatment, Today asks if it's gone. It opens the problem, because the answer
  is a choice: **It's gone**, or **Still there**, which adds one more treatment.
- Saving one leads to the plants near it, the same pot first. **Later** is fine: the problem says
  "Not checked yet".
- "Kept apart" is in words on the plant's row in Plants. It ends with the problem.
- What to do is in Potluck's own words, with links. It never names a product brand, and always says to
  follow the label.

### Moss poles

- A pole belongs to the pot. Its jobs are never mixed up with watering: wetting the pole doesn't water
  the pot, or the other way round.
- In a row on Today: Water, Wet the pole, Fertilize, Tie in, Extend the pole.
- Every number is Potluck's estimate, or someone's own. The pole's schedule sheet says what they're
  based on.

### Pot tags

- A QR code or NFC sticker holds the pot's permanent link, so it survives renaming, moving and replanting.
- Scanning opens a sheet for that pot over Today: what's next, a full-width 64px **Water**, then **Or say
  how the soil was**. This is the one place a button fills the row, because it's what they came for.
  Opening it never logs anything.
- An empty pot offers **Move a plant here** and **Add a new plant** instead.
- **Tag** in a pot's details prints one or writes a sticker. **Pot tags** in Settings prints many, all ticked.
- Codes are always black on white, on screen and paper. Names are printed outside the cut line, because
  they can change and the code can't.

### Watering rounds

- **Start a round** sits beside the count on Today when two or more jobs are due, and follows its filter.
- It's one room at a time in a single sheet: the rooms left as chips, then the jobs, then **Save 6, then
  Office**. The button always says how many it saves and where it goes. **Skip room** logs nothing.
- Water that's due starts ticked. Fertilizer, pole jobs, soil to check and nearly due plants never do,
  because saving must only log what was done.
- **Nearly due** is only for plants that don't mind water early, and never brings a room into the round.
  Leave out any that must dry out first, aren't recognized, were put off or have no drainage hole.
- Rooms come in the order they were last walked on that device.

### Going away

- **Going away** in Settings takes two days: when they leave and when they're back. There's one trip at a time.
- The plan is two lists by room: **Water before you leave**, and **Needs water while you're away** with its
  days. What can wait is only a count, and what has no date is named under **Potluck can't tell**.
- A plant is watered early only when that saves a visit, half its wait is over, and it doesn't mind. The row
  says so.
- From 3 days before, Today has a **Before you leave** row, and the plan gets **Log watering**, with everything
  ticked. It's worked out again each time it's opened, so it says it's a forecast.
- **Plant sitter** is there only when this Potluck has an address for sitters. Before a link is made, the form
  says who can use it and what it shows. Then: the link, **Send link** (or **Copy link**), notes, **Turn off link**.
- The sitter's page has no tabs and no sign-in. Notes come first, then **Today** by room, then **Coming up** by
  day. Its plates are larger (80px), because a sitter doesn't know the plants. A row says how the soil should
  feel and the last amount, and ticking one never moves another.
- It never names who lives here. History says "by the plant sitter".

### Cuttings

- Every cutting is its own plant from the first day, so it can root, fail or be potted up alone. Several
  started together can share a jar, and the jar gets one water change.
- **Propagation** lists what's growing roots, nearest to potting up first: **Ready to pot up**, **Roots
  showing**, **No roots yet**. Then other plants that sit in water, each with **Follow**, and folded lists
  of what was potted up and what was gone before that. Rows say how long it's been, never how long it
  should have taken.
- They're in Today and Plants like everything else. A jar says **Fresh water** in place of Water.
- In Details, the stage comes right under the care buttons: what it is now, where it came from, and
  one button for the next stage. That's one tap, for today. **Pot up** is there at every stage, because
  Potluck can't see the roots. **Correct its days** fixes the rest.
- Potting up asks for a place and a day, and nothing it already knows. The care guide takes over again.
- What a cutting grows in decides its days, and the schedule says where each number comes from.

- **What has worked** leads with counts, "3 of 4 worked", then how long roots took and how many that's
  from. A percentage only shows from 10 tries. The most tried comes first, not the best, because one
  lucky cutting isn't best. What's still growing isn't counted, and that's said.

### Family

A **Family** row in every plant's details, gone or not, opens one sheet with both directions: **Grown
from** and **Grown from it**. Each generation is indented under the last, and every plant opens its own details.

- A plant that died or left stays in, with what happened. A cross says who the other parent was.
- Any plant can have parents, not only a cutting. Its own descendants aren't offered.

### Past plants

- **Died or gone** asks what happened: it didn't make it, given away, sold or lost. It leaves the lists
  and dates, and its photos and history stay in **Past plants**, a quiet link at the end of Plants.
  **It's still here, bring it back** undoes it.
- Say what happened in plain words. Don't console.
- Only one that died has a **Likely cause**. It's optional, starts at "Not sure", and always reads "likely".
- When 3 or more plants shared a cause in the last 2 years, **Past plants** starts with a line that says how
  many of how many, then what in Potluck could help. It never says who cared for them. Old age and cuttings
  that never got a pot aren't counted.
- **Remove** is only for something added by mistake.

### Care guide

- A matching guide shows in the form before saving. Never add, change or drop one silently.
- Someone's own number always wins. Say when it does.
- On the day, say what to check: "Ready for water if the soil is dry on top".
- Call an estimate an estimate, right where the number is used and in **Where these numbers come
  from**. "Potluck's estimate, based on…", so no source gets blamed for it.
- Everything in the guide's sheet is a folded row: light, warmth, humidity and safety first, then watering,
  fertilizer, who disagrees and the sources. The answer is the row's value, so opening one only adds
  the detail and where it came from. Someone's own number being used instead is said above the rows.
- **Safety** has its own row in a plant's details too, with the answers as its value, so a warning shows
  without opening anything.
- Safety always has two rows, for people and for cats and dogs, even when both are unknown. Unknown says to
  treat it as harmful. Never write "safe": write "Listed as non-toxic".
- Outdoors, say when to water in place of a date: "Water in long dry spells". A plant in water keeps
  the guide without its advice for soil.
- After adding a plant, ask only what its first date needs, one question at a time. Each can be
  skipped. Leave a day empty when a prefilled one would be saved by habit.

### Which plants are harmful

A quiet link at the end of Plants, and in each plant's **Safety** row. Two filters, **Cats and dogs** and
**People**, then every plant under its answer, worst first: harmful, sap can irritate, unknown, listed as
non-toxic.

- Harmful and irritating start open. Unknown starts closed, but its count shows, above the ones listed
  as non-toxic, and the line at the top says to treat it as harmful.
- Plants go by room, because the next step is to find one and move it. Each says where its answer came from.

### Removing

The question names the thing, says exactly what will be deleted and that it can't be
undone. "Remove" has a warning-red outline and sits next to "Keep it". When something
can't be removed, say why and what to do instead, rather than fading the button.

### Saved messages

After saving, one line at the bottom says what happened, such as "Basil moved to Blue
pot." It leaves by itself after 6 seconds, so never put anything there that has to be
read. The new or moved item is scrolled into view with an accent outline that fades.

### Task marks

A 24px circle in the task's colour with a 15px icon, always followed by the task's verb in
semibold. Use the same mark everywhere a task appears.

### Task rows

Plate and name, then a line for each job: its mark, one short instruction such as "Water if dry on
top", and a 34px round tick with a 44px tap area. One card per room.

- Leave out what the reader can already see. The room is in the heading, and a pot goes by its
  plant's name. Size and material show only when two in the room would read the same. Screen
  readers get the full name.
- Tapping the row opens a sheet with the reason, the same tick, **Not now** and **All details**.
- **Log room** sits beside a room's name when two or more pots there are due for water. Only those
  start ticked.

- One tap on the tick saves it. The row stays where it is and says "Done. Tap again to undo.", so
  nothing moves under a thumb. It moves to **Done today** the next time the list is opened.
- **Not now** (in the row's sheet) asks again tomorrow, in 3 days or in a week, or skips it once. Neither is logged as
  care, and both hold for everyone. **Bring back** under **Coming up** undoes it.
- **Coming up** covers 7 days. **No watering date** lists what Today can't speak for, so an empty
  list is never mistaken for "nothing needs water".
- **Check the soil** takes the place of Water once a pot was due and still damp. It has an arrow
  instead of a tick because it asks a question, and **Log room** leaves it unticked.

### Soil checks

- **Still damp**, **Just right** and **Bone dry** are three equal buttons, in a watering's sheet and
  under **Check the soil** in Details. One tap answers. A second line in each says what it logs: **Ask me
  later** or **I watered it**.
- In a watering's sheet they take the place of **Watered**, so there's one question and one tap.
  **Watered, didn't check** is under them.
- They're only for dates from the care guide. Someone's own number never changes, so it isn't asked.
- In a watering's sheet, **Not now** folds away under them, because "Still damp" is the usual reason.
- The message afterwards says when to check again, and whether the waits change.
- **Check the soil** in Details shows what was learned, such as "Waits 20% longer", and has **Start
  over**, which asks first.

### New soil

A row in a pot's details, and the next step after a plant is moved or potted up into a pot of its own.
It says **What soil did it get?** then, with **Skip**, because the move is already saved.

- The suggestion comes first with its reason in one or two sentences, and is already picked. Someone's
  own recipe for that mix is picked before Potluck's.
- **What to mix** lists each ingredient with its amount, in cups or ml like the pot's size. It shows
  parts until the pot's width is known, and asks for the width right there.
- One line under **Soil** says what the choice does to watering dates.
- When Potluck doesn't know, it says so and leaves the choice open. It never picks one anyway.
- Ticking **Changed the soil** in other care doesn't change which soil the pot has, so it says where to.

### Supplies

In **Settings**: what's kept at home, with **To buy** first, then soil, fertilizer, other things and empty
pots.

- How much is left is **Enough**, **Running low** or **None left**, never a number to keep up.
- One tap moves something on or off the list: **Got more** and **Mark as low**. The name opens the rest.
- A recipe says under each ingredient when it's low, out or not in the supplies, then how many are
  missing. Running low isn't missing. Until something for soil is listed, recipes say nothing about it.
- **Move** suggests the empty pot closest to 2 inches wider, with **Use this pot**. It never picks it by itself.

### Plant list

Plate and name, what tells it apart if anything has to, when it's next needed on a line of its own, then
the water button. One card per room, in alphabetical order.

- One row for each thing that gets watered. A pot goes by its own name with its plants on the line
  below, or by its plant's name when it has none of its own.
- Empty pots come last, in a card of their own, with a button to add a plant.
- **Log room** sits beside a room's name when it has two or more rows. Everything starts ticked.

### Whose plants

- A plant is one person's, or **Shared**, which is how every plant starts. It only narrows lists:
  anyone can log care for any plant.
- **All**, **Mine** and **Shared** sit at the top of Today, and before the rooms in Plants. Today
  remembers the last one on that device. A pot is in the list of everyone with a plant in it.
- When Today is narrowed, it says how much more is under All, so nothing is missed.
- **Mine** starts with a way to pick many plants at once. "Tick all" for a room leaves out what's
  already someone else's.
- Details say "Yours", "Sam's" or "Shared". Rows in a list don't.
- With no sign-in, or only one person, none of this shows.

### Progress photos

In a plant's details, a row of 78px circles: **Take** (phones and tablets only) and **Choose**, then
its photos, newest first, with the day below. The latest has a blueberry rim. Tapping one shows it
large with the same row under it, where the rim marks the one that's open.

- Picking a photo saves it. Its day comes from the photo when it has one, or else it's today, and
  **Edit** corrects it.
- **Compare** puts any two side by side, whole and never cropped, with a menu under each.
- A plate in a list shows the latest photo of the plant, or of any plant in the pot.
- A reminder is off until someone sets it for a plant. When it's time, the plant is listed in a
  closed row at the end of Today, and isn't counted as something to do.

### Daily reminder

Set in **Settings**. The row shows its time, or "Off".

- One notification a day, never one per plant, and none when nothing needs care. It counts jobs,
  then names up to four plants by room, or counts each room when there are more: "13 to water,
  1 to fertilize, 2 poles to care for", then "Kitchen (4), Study (10)". Never how long something
  has waited.
- It covers that person's plants and the shared ones. What someone else already did isn't in it.
- It arrives within two hours of the time chosen or not at all, so there are no other quiet hours to set.
- Ask for permission only after **Turn on**. Where a browser can't do it, say what to do instead of
  showing a button that fails.

### Room sensors

In **Settings**, only when Potluck is connected to Home Assistant: a row for each indoor room with its
readings, "Not set" or "not reading". A room opens two menus, with sensors named after it first. Nothing
is chosen for anyone.

- In a plant's details, **Its room** has the readings. "Colder than it likes" and "Drier than it likes"
  show before it's opened, and what to do is inside. They never add anything to Today.
- Why a date moved is said with the pot's other reasons: "sooner for its warm room and dry air".

### Your data

The last row in **Settings**. It says what's in the file, that it holds everyone's
names and notes, and that it can't be loaded back in, before the one **Download** button. The browser
shows the download itself, so Potluck only says it's starting.

### Navigation

A bottom bar with labelled icons: Today, which opens first, Plants and Propagation. Plants has one
**Add** button, which asks "a plant, a pot or a cutting?". Propagation has **Add a cutting**.

### Settings

A quiet **Settings** button sits above the title on every screen. Everything that isn't about one plant
or pot goes here, as a row with its value: **Daily reminder**, **Winter**, **Room sensors**, **Going away**, **Soil mixes**, **Supplies**,
**People**, **Claude**, **Pot tags** and **Your data**, then **Sign out**.

- The line under the title says who is signed in. **People** holds everyone's names, **Change name**,
  **Remove** and **Invite someone**.
- Saving goes back to the list the setting came from, which says what was saved.
- With no sign-in, only **Winter**, **Room sensors**, **Going away**, **Soil mixes**, **Supplies**, **Pot tags** and **Your data** show.
- **Soil mixes** lists the home's own recipes first, then Potluck's, each folded, with how Potluck's dry.
- The winter question still comes up by itself once a plant's dates need it.

### App icon

A two-leaf sprout on a white plate with a blueberry rim, on blueberry.

## Do's and Don'ts

### Do:

- **Do** use the colour names from `index.css`, so new screens get both modes.
- **Do** check every screen in light and dark at 390 × 844.
- **Do** draw icons in one style: 24px grid, 2px round strokes, no fill.

### Don't:

- **Don't** put yellow and red together as main colours; it looks like a hotdog.
- **Don't** use large filled buttons on every row of a list.
- **Don't** use emoji or text symbols as icons.
- **Don't** use a task's mark or colours for anything except that task.
- **Don't** repeat the same words on every row. Put them in the sheet the row opens.
