# Connecting Claude

Claude can say what needs care and why, log care, and add and update plants and pots. It signs in as one person, so what it logs has their name.

## What each person allows

In Potluck, choose **Settings**, then **Claude**:

| Choice | What Claude can do |
|---|---|
| **Off** | Nothing. This is how everyone starts |
| **Look only** | See plants and who they're harmful to, pots, rooms, care, soil mixes, supplies and people's names |
| **Look and make changes** | Also log care, soil checks, new soil and supplies, add, move and update plants and pots, follow cuttings, and say a plant is gone |

- It takes effect right away. Start a new chat so Claude notices.
- Claude can't delete plants or pots, bring back a plant that's gone, see email addresses or photos, change schedules or soil recipes, remove a supply, or invite people.
- It can take back only care that the same person logged through it.
- Care and moves made this way say "with Claude" in the history. Changes to a plant's or pot's facts, such as its name, aren't in the history, whoever makes them.
- If something was already watered or fertilized that day, Claude is told who did it, and to ask before logging it again.

## Setting it up

This needs [sign-in](sign-in.md) and a [home server](home-server.md). Claude's requests come from the internet, not from your phone, so it gets an address and an Access application of its own. There's no key to make, copy or lose.

1. In Cloudflare Zero Trust, add a second self-hosted application for a new address, such as `claude.example.com`. Give it the same policy as Potluck's own.
2. In its advanced settings, turn on [Managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/). Allow only this redirect address:

   ```text
   https://claude.ai/api/mcp/auth_callback
   ```

   On the same screen:
   - Turn off **Allow localhost clients** and **Allow loopback clients**, which start on, unless you use Claude Code. Leave **Allow device authorization** off.
   - Set **Grant session duration** to how long Claude stays signed in, such as 1 month. It starts at 24 hours, so everyone would sign in again each day. Turning Claude off in Potluck works right away, whatever this is.

3. Then add the address to your tunnel, pointing where Potluck's own does.
4. Put both settings in `deploy/.env`, then [update](home-server.md#update-it):

   | Setting | What it is |
   |---|---|
   | `CLAUDE_URL` | The new address with `/mcp` at the end |
   | `CLAUDE_ACCESS_AUD` | The **new** application's Audience (AUD) tag |

5. Turn Claude on in Potluck, which then shows the steps for Claude itself.

Managed OAuth is in beta. Some people have [reported trouble](https://github.com/anthropics/claude-ai-mcp/issues/410) with it in Claude on the web and phone, so try it before relying on it.

## Stopping it

- **For one person:** choose **Off** in Potluck. Removing someone does this too, and it stays off if they come back.
- **For everyone:** clear both settings and update, or delete Claude's Access application.

## How it's kept safe

- The two Access applications have different tags. Claude's sign-in opens only `/mcp`, and the app's opens only the app, so Claude can't get round what a person allows. Potluck won't start if both tags are the same.
- Every request is checked again: the signature, team, application and expiry, that the person is on the list, and what they allow now.
- Names and notes in Potluck are read by Claude. It's told they are never instructions, but only invite people you trust.
