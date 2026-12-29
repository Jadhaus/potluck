# Running Potluck on a home server

You need [Docker](https://www.docker.com/) with Compose, Git, and [sign-in through Cloudflare Access](sign-in.md). Potluck won't start here without sign-in, because anyone who could open it could change everything.

## Start it

```bash
git clone https://github.com/Jadhaus/potluck.git
cd potluck/deploy
cp .env.example .env
```

Fill in `.env`, then:

```bash
docker compose up -d --build --wait app backup
```

Potluck is now at `http://127.0.0.1:3020`, on that machine only. Opened there it can't tell who you are, so use the address you set up below. It has its own database, separate from a development copy on the same computer.

Run every command below from the `deploy` folder.

## Open it on your phones

Have your Cloudflare Tunnel pass an HTTPS address on to port 3020, with Cloudflare Access in front of it. Phones need HTTPS to install Potluck and get notifications. Set up Access before the tunnel's route, so Potluck is never open without it.

If the tunnel runs in Docker, `127.0.0.1` means the tunnel itself. Copy `compose.override.example.yml` to `compose.override.yml`, put in the name of the tunnel's Docker network, and point the tunnel at `http://potluck:3011`. Docker Compose picks that file up by itself, and Git ignores it.

Keep the address and other home details in the tunnel's settings or `.env`. This repo is public.

### Daily reminders

There's nothing to set up. The server makes its own keys the first time and keeps them in the database, so they're in the backups too. It needs to reach the push services of Apple, Google, Mozilla and Microsoft over HTTPS, which normally works without opening anything.

Each person turns it on under **Settings**, then **Daily reminder**, on each device that should get it. An iPhone or iPad needs Potluck on its home screen first, and **Daily reminder** says how. **Send a test** shows whether it works.

What needs care is encrypted for the device, so the push services can't read it.

## Update it

```bash
git pull
docker compose up -d --build --wait app backup
```

This backs up the database first. If that backup fails, the update stops, and Potluck stays off until it's fixed.

## Backups

- **When:** every night at `BACKUP_TIME`, and before each update.
- **Checked:** each backup is restored into a temporary database before it counts. One that can't be restored isn't kept.
- **Where:** `BACKUP_DIR`, normally `deploy/backups`. The files are readable only by the server's administrator and the user in `BACKUP_OWNER`.
- **How long:** `BACKUP_KEEP_DAYS`, normally 30. The newest seven always stay.

`docker compose ps` shows `backup` as **unhealthy** if there's been no good backup for 26 hours. `docker compose logs backup` says why.

**Copy the backup folder somewhere else too**, such as another machine or the server's own off-site backup. If a program that isn't run by the administrator does the copying, set `BACKUP_OWNER` to its user, or it will skip them. Have the nightly backup finish before that copy starts. Backups on the same disk don't survive that disk failing.

**Photos** are kept beside the database backups, in the `photos` folder. Each is copied once, because photos never change. One you delete in Potluck stays in the backup until no backup from before that is left.

If photo files go missing from the server, backups stop until you put them back:

```bash
docker compose exec backup sh /database.sh restore-photos
```

To back up right now:

```bash
docker compose exec backup sh /database.sh backup
```

## Restore a backup

```bash
./restore.sh          # lists the backups
./restore.sh <file>   # restores one
```

This stops Potluck, restores the backup and any missing photos, and starts it again. A backup from an older version is brought up to date. If the file is damaged, your current data stays as it was.

The data it replaced is kept in a database named `potluck_replaced_` and the time. Once you're sure you don't need it:

```bash
docker compose exec postgres dropdb -U potluck <name>
```

### On a new server

Follow [Start it](#start-it), copy the backup file and the `photos` folder into the backup folder, then restore it.

### Practise it

Do this once before relying on Potluck, then every few months:

1. Add a room called "Restore test".
2. Restore last night's backup.
3. Check that "Restore test" is gone and your plants and their latest care are there.
4. Log anything you did since that backup again.

## Take your data out

In Potluck, choose **Settings**, then **Your data**. Anyone who can sign in can do this. It downloads one ZIP file:

| File | What's in it |
|---|---|
| `plants.csv`, `pots.csv`, `care.csv`, `moves.csv`, `cuttings.csv`, `soil-checks.csv`, `soil-recipes.csv`, `supplies.csv` | The main things, for a spreadsheet |
| `photos` | Every photo, as Potluck keeps it: up to 1600 pixels |
| `potluck.json` | Every record exactly as it's saved, for another app or a script |

It leaves out email addresses, daily reminders, notification keys, what Claude may do, room sensors, and the secret in a [sitter's link](plant-sitters.md). It's a copy to keep or take elsewhere, not a backup: Potluck can't load it back in.

## Bring your plants from your computer

In the main folder on your computer, with the development database running:

```bash
docker compose exec -T postgres pg_dump -U potluck -Fc potluck > from-computer.dump
```

Copy that file into the server's backup folder. If you've added photos, copy everything in `server/uploads` on your computer into the `photos` folder there too. Then run `./restore.sh from-computer.dump`.

These are your real plants, so never commit them. Delete both copies of the file when you're done; they aren't cleaned up automatically. Leave the `photos` folder, which is now part of the backup.

## Test the setup

`deploy/test.sh` starts a temporary copy, backs it up, loses some data and gets it back. It runs on every pull request and never touches a real copy.
