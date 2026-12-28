# Plant sitter links

While everyone is away, someone else can water the plants from one page, with no account. In Potluck, choose **Settings**, then **Going away**, plan a trip, then **Make a sitter link**.

## What a link opens

| The sitter can | The sitter can't |
|---|---|
| See what needs water today and on the coming days, with plant names, photos, rooms, pots and the last amount | See any other plant, who lives here, past care, settings or the address of your home |
| Read the notes you write for them | Change anything about a plant or pot |
| Tick off what's due today, once you've left, and undo it that day | Undo or see care that anyone else logged |

Anyone who has the link can do this, so send it only to your sitter. It stops the day after you're back, or as soon as you choose **Turn off link**. A new link never matches an old one. What a sitter ticks off is in the history as "by the plant sitter".

## Setting it up

Without this, Potluck never offers a link. It needs a [home server](home-server.md) with a tunnel.

1. Choose a new address only for sitters, such as `sitter.example.com`. **Don't** use Potluck's own address or Claude's.
2. Put it in `deploy/.env`, then [update](home-server.md#update-it):

   ```text
   SITTER_URL=https://sitter.example.com
   ```

3. Check that Potluck's log says `sitter links on`.
4. Then add the address to your tunnel, pointing where Potluck's own does. Don't put an Access application in front of it, because a sitter has no login. If one covers every address under your domain, add an exception for this one only.
5. Make a link, and open it in a private window.

To stop all links, clear the setting and update, then remove the address from your tunnel.

## How it's kept safe

- The sitter's address has only the sitter's page. Everything else there answers "Not found", even for someone who is signed in. Potluck's own address still asks everyone to sign in.
- The link holds a random secret of 256 bits, too long to guess. It comes after the `#`, so browsers don't send it when they open the page, and Potluck's logs leave it out.
- The secret is checked for every request. A wrong, old or turned off link always gets the same answer.
- The secret is in Potluck's own backups, but not in the copy from **Your data**.
- Search engines are told to stay away, and the page doesn't tell other sites where someone came from.
