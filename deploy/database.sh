#!/bin/sh
# Backs up and restores Potluck's database. Runs inside the containers in
# compose.yml; docs/home-server.md has the commands to use.
set -eu
umask 077

BACKUPS=/backups
# Kept whatever their age, so a long gap never leaves you with none.
ALWAYS_KEEP=7

say() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
fail() { say "FAILED: $*" >&2; exit 1; }
sql() { psql -X -q -t -A -v ON_ERROR_STOP=1 -d postgres "$@"; }

# Loads a backup into a new, separate database.
load() {
  dropdb --if-exists --force "$2" 2>/dev/null
  createdb "$2" && pg_restore --no-owner --exit-on-error --single-transaction -d "$2" "$1"
}

backup() {
  name="potluck-$(date +%Y-%m-%d-%H%M%S)${1:+-$1}.dump"
  partial="$BACKUPS/.$name.partial"
  check="potluck_check_$(hostname | tr -cd 'a-z0-9')"
  trap 'rm -f "$partial"; dropdb --if-exists --force "$check" 2>/dev/null || true' EXIT

  pg_dump --format=custom --file="$partial" || fail "could not save the database"
  # A backup only counts once it has been restored.
  load "$partial" "$check" || fail "the backup could not be restored, so it was not kept"
  chown "$BACKUP_OWNER" "$partial"
  mv "$partial" "$BACKUPS/$name"
  say "Saved $name and checked that it restores"

  # Only reached after a good backup, so a run of failures deletes nothing.
  ls -1t "$BACKUPS" | grep '^potluck-.*\.dump$' | tail -n "+$((ALWAYS_KEEP + 1))" |
    while read -r old; do
      find "$BACKUPS/$old" -mtime "+$BACKUP_KEEP_DAYS" -delete
    done
}

restore() {
  file="$BACKUPS/$(basename "${1:?Name a backup file}")"
  [ -f "$file" ] || fail "there is no backup called $(basename "$file")"
  [ "$(sql -c "SELECT count(*) FROM pg_stat_activity WHERE datname = '$PGDATABASE'")" = 0 ] ||
    fail "Potluck is still using the database. Stop it first"

  load "$file" potluck_restoring || fail "the backup could not be loaded. Your current data is unchanged"
  old="potluck_replaced_$(date +%Y%m%d_%H%M%S)"
  # Both or neither. The replaced data stays, in case this was the wrong backup.
  sql --single-transaction \
    -c "ALTER DATABASE $PGDATABASE RENAME TO $old" \
    -c "ALTER DATABASE potluck_restoring RENAME TO $PGDATABASE"
  say "Restored $(basename "$file"). The data it replaced is in the database $old"
}

schedule() {
  echo "$BACKUP_TIME" | grep -Eq '^([01][0-9]|2[0-3]):[0-5][0-9]$' ||
    fail "BACKUP_TIME must look like 03:00"
  echo "${BACKUP_TIME#*:} ${BACKUP_TIME%:*} * * * sh /database.sh backup nightly >/proc/1/fd/1 2>&1" |
    crontab -
  say "Backing up every day at $BACKUP_TIME ($TZ)"
  exec crond -f -l 8
}

# Good while the newest backup is under 26 hours old.
healthy() {
  find "$BACKUPS" -name 'potluck-*.dump' -mmin -1560 | grep -q . ||
    { echo "No backup in the last 26 hours"; exit 1; }
}

case "${1:-}" in
  backup) backup "${2:-}" ;;
  restore) restore "${2:-}" ;;
  schedule) schedule ;;
  healthy) healthy ;;
  *) fail "use backup, restore, schedule or healthy" ;;
esac
