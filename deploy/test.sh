#!/bin/sh
# Proves the home server setup works: it starts, backs up, and gets lost data
# back. Uses its own temporary copy, so it never touches a real one.
set -eu
cd "$(dirname "$0")"

work=$(mktemp -d)
export COMPOSE_PROJECT_NAME=potluck-deploy-test POTLUCK_PORT=3029 BACKUP_DIR="$work"
export POSTGRES_PASSWORD=only-for-this-test
# Made up, so the app starts as it would for real.
export ACCESS_TEAM_DOMAIN=https://example.cloudflareaccess.com ACCESS_AUD=example OWNER_EMAIL=owner@example.com
# Stands in for a tunnel's network that another app's "postgres" is also on.
tunnel=potluck-deploy-test-tunnel
override=$(mktemp)
sed "s/your-tunnel-network/$tunnel/" compose.override.example.yml > "$override"
export COMPOSE_FILE="${COMPOSE_FILE:-compose.yml}:$override" BACKUP_OWNER=1234
api="http://127.0.0.1:$POTLUCK_PORT/api"

finish() {
  result=$?
  [ $result = 0 ] || docker compose logs --tail 50
  docker compose down --volumes >/dev/null 2>&1
  docker rm -f "$tunnel" >/dev/null 2>&1
  docker network rm "$tunnel" >/dev/null 2>&1
  rm -f "$override"
  # The backups belong to the container's root user.
  docker run --rm -v "$work:/work" postgres:18-alpine sh -c 'rm -rf /work/*' && rmdir "$work"
  exit $result
}
trap finish EXIT

step() { echo; echo "== $*"; }
# Straight to the database, since the API needs a signed-in person.
sql() { docker compose exec -T postgres psql -q -t -A -v ON_ERROR_STOP=1 -U potluck -c "$1"; }
add_room() {
  sql "INSERT INTO \"Location\" (id, name, environment) VALUES ('$1', '$1', 'INDOOR')"
}
has_room() { [ "$(sql "SELECT count(*) FROM \"Location\" WHERE name = '$1'")" = 1 ]; }
newest() { docker compose exec -T backup sh -c 'cd /backups && ls -1t *.dump' | head -1; }
backup_now() { docker compose exec -T backup sh /database.sh backup nightly; }
in_app() { docker compose exec -T app sh -c "$1"; }
# Written as the app would, so this also proves it may.
add_photo() {
  sql "INSERT INTO \"Plant\" (id, nickname, \"updatedAt\") VALUES ('$1', '$1', now())"
  in_app "echo $1 > /photos/$1.webp && echo small > /photos/$1-small.webp"
  sql "INSERT INTO \"Photo\" (id, \"plantId\", \"takenOn\", width, height) VALUES ('$1', '$1', now(), 4, 3)"
}
has_photo() { [ "$(in_app "cat /photos/$1.webp")" = "$1" ]; }

step "Starts, with a backup already made"
docker network create "$tunnel" >/dev/null
docker run -d --name "$tunnel" --network "$tunnel" --network-alias postgres \
  -e POSTGRES_PASSWORD=someone-elses postgres:18-alpine >/dev/null
docker compose up -d --build --wait app backup
curl -fsS "$api/health"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$api/plants")" = 401 ]
curl -fsS "http://127.0.0.1:$POTLUCK_PORT/" | grep -q '<div id="root">'

step "Answers a tunnel in Docker"
docker exec "$tunnel" wget -q -O /dev/null http://potluck:3011/api/health

step "Backs up"
add_room Before
add_photo fern
backup_now
backup=$(newest)
[ "$(docker compose exec -T backup cat /backups/photos/fern.webp)" = fern ]
for file in "$backup" photos/fern.webp; do
  [ "$(docker compose exec -T backup stat -c '%u %a' "/backups/$file")" = "1234 600" ]
done
[ "$(docker compose exec -T backup stat -c '%u %a' /backups/photos)" = "1234 700" ]

step "Restores what the backup had, and nothing newer"
add_room After
sql "DELETE FROM \"Photo\" WHERE id = 'fern'"
in_app "rm /photos/fern*"
backup_now
./restore.sh "$backup"
has_room Before
if has_room After; then echo "The restore kept newer data"; exit 1; fi
has_photo fern

step "Refuses to back up when photos are missing, and puts them back"
in_app "rm /photos/*"
if backup_now; then echo "Backed up without the photos"; exit 1; fi
docker compose exec -T backup sh /database.sh restore-photos
has_photo fern
backup_now

step "Leaves the data alone when a backup is damaged"
docker compose exec -T backup sh -c 'head -c 2000 "/backups/$0" > /backups/potluck-damaged.dump' "$backup"
if ./restore.sh potluck-damaged.dump; then echo "Restored a damaged backup"; exit 1; fi
has_room Before

step "Refuses to restore while Potluck is running"
if docker compose exec -T backup sh /database.sh restore "$backup"; then exit 1; fi

echo; echo "All good."
