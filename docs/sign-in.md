# Sign-in

Potluck has no passwords of its own. [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/) stands in front of it, asks people to sign in, and tells Potluck their email address. Potluck then checks that address against its own list, so someone needs to be allowed in both places.

One Potluck is one household: everyone on the list sees the same plants.

## Setting it up

1. In Cloudflare Zero Trust, add a self-hosted application for Potluck's address, with a policy that allows each person's email address. Each person needs an address of their own, or Potluck can't tell them apart.
2. Give the server these three settings, and keep them out of this repo:

| Setting | What it is |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `https://your-team.cloudflareaccess.com` |
| `ACCESS_AUD` | The application's Audience (AUD) tag, under its additional settings |
| `OWNER_EMAIL` | The first person let in, who can invite the others |

With none of them set there's no sign-in, and the server only listens to its own computer. With only some of them set, it won't start.

## Inviting someone

1. Allow their address in the Cloudflare Access policy.
2. In Potluck, choose **Settings**, then **People**, then **Invite someone**, and enter the same address.
3. Send them Potluck's address. It doesn't send emails.

Removing someone in Potluck shuts them out straight away. The care they logged stays, with their name. Their plants count as shared, and are theirs again if they're invited back.

## Whose plants

Once there are two people, each plant can be someone's or shared, and each person can see just their own. All plants start shared. In **Today**, choose **Mine**, then **Choose my plants**. Everyone can still see and care for every plant.

## How it's checked

- Every `/api` request needs the signed token Access adds to it, apart from `/api/health`. The signature, team, application and expiry are all checked.
- The plain email header Access also sends is ignored, because anyone who reached the server directly could fake it.
- Access service tokens, which programs use, are refused because they don't belong to a person. Claude signs in as a person instead: see [Connecting Claude](claude.md).
- Care logged before accounts, or without sign-in, has no name.
