#!/bin/sh
# Puts a backup back: ./restore.sh potluck-2027-01-31-030000-nightly.dump
set -eu
cd "$(dirname "$0")"

if [ $# -ne 1 ]; then
  echo "Name the backup to restore: ./restore.sh <file>. The backups are:"
  docker compose exec -T backup sh -c 'cd /backups && ls -1t *.dump'
  exit 1
fi

docker compose stop app
result=0
docker compose exec -T backup sh /database.sh restore "$1" || result=$?
# Starts Potluck again either way, and updates a backup from an older version.
docker compose up -d --wait app
exit "$result"
