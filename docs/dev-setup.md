# Running Potluck on your computer

You need [Node.js](https://nodejs.org/) 24.15 or newer and [Docker](https://www.docker.com/), with Docker running.

```bash
npm install
npm run dev
```

Then open <http://localhost:5174>. The page says whether the server and database are connected.

`npm run dev` creates `server/.env` if it's missing, starts the database, applies any new migrations, and starts the app. Stop the app with Ctrl+C. The database keeps running until you stop it with `npm run db:down`; your data is kept. Photos are in `server/uploads`, which stays out of Git.

| What | Address |
|---|---|
| App | `localhost:5174` |
| Server | `localhost:3011` |
| Database | `localhost:5433` |

## Checks

`npm run check` runs everything below. It needs the database running (`npm run db:up`).

| Command | What it does |
|---|---|
| `npm run lint` | Looks for common mistakes |
| `npm run typecheck` | Checks the types |
| `npm test` | Runs the server, client and MCP tests |
| `npm run test:db` | Tests against a real database, a separate one named `potluck_test` |

The same checks, a full build and a test of the [home server setup](home-server.md) run on every pull request.

## Merging

[Mergify](https://mergify.com/) merges pull requests, following the rules in `.mergify.yml`.

- **Your own pull requests** merge by themselves once the checks pass. Open one as a draft to hold it back.
- **Anyone else's** waits until someone with write access comments `@mergifyio queue`. Read the changes first.

## Folders

| Folder | What's in it |
|---|---|
| `client` | The app you see: React, Vite, Tailwind |
| `server` | The API and database: Express, Prisma |
| `mcp` | Lets Claude talk to Potluck |
| `shared` | Definitions the other three share |
| `deploy` | Runs it on a [home server](home-server.md), with backups |

## Who can reach it

On your own computer there's no sign-in, so the app only accepts connections from that computer. It won't start on any other address (`API_HOST`) until [sign-in](sign-in.md) is set up.

## Changing the database

Edit `server/prisma/schema.prisma`, then run `npm run db:migrate -- --name what-changed`. Commit the migration it creates.

Some rules, such as a plant being in one place at a time, live only in the migration SQL because Prisma's schema can't describe them. Keep them when you change those tables.

## Versions held back

- **Prisma 7, not 8:** version 8 is a redesign released in December 2026.
- **TypeScript 6, not 7:** `typescript-eslint` doesn't support 7 yet.
- **`overrides` in `package.json`:** newer `effect` and `mysql2` than Prisma 7 asks for, because the versions it asks for have known security problems. Remove them once Prisma catches up.
