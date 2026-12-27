# Care guide

`shared/src/guide.ts` holds what Potluck knows about each kind of plant. It's public, so it
holds no one's own plants.

## Every value says where it came from

- **From a source:** the page says it, give or take rounding.
- **Worked out:** the page says something that leads to it, such as "every third watering".
  Add a note saying how.
- **Potluck's estimate:** no page gives a number. Add a note saying what it's based on. Watering
  days are for a medium pot in bright, indirect light.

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
