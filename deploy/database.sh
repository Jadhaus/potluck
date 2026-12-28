#!/bin/sh
# Backs up and restores Potluck's database and photos. Runs inside the containers in
# compose.yml; docs/home-server.md has the commands to use.
set -eu
umask 077

BACKUPS=/backups
PHOTOS=/photos
# Photos deleted from Potluck wait in "removed" while a kept backup may need them.
SAVED_PHOTOS=$BACKUPS/photos
REMOVED_PHOTOS=$SAVED_PHOTOS/removed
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

# Copies a photo to a folder, for an owner. It gets its name last, so half a copy never looks finished.
copy() {
  copying="$2/.copying.partial"
  cp "$1" "$copying" && chown "$3" "$copying" && chmod 600 "$copying" && mv "$copying" "$2/$(basename "$1")"
}

photo_names() { (cd "$1" 2>/dev/null && ls -1 | grep '\.webp$') || true; }

# The files a database expects. None in a version from before photos.
expected_photos() {
  [ -n "$(sql -d "$1" -c "SELECT to_regclass('\"Photo\"')")" ] || return 0
  sql -d "$1" -c "SELECT unnest(ARRAY[id || '.webp', id || '-small.webp']) FROM \"Photo\""
}

# Adds new photos to the backup. The files never change, so the rest are already there.
backup_photos() {
  mkdir -p "$REMOVED_PHOTOS"
  chown "$BACKUP_OWNER" "$SAVED_PHOTOS" "$REMOVED_PHOTOS"
  # Checked before anything is moved: an empty folder must not look like "all deleted".
  expected=$(expected_photos "$PGDATABASE") || fail "could not list the photos"
  for photo in $expected; do
    [ ! -f "$PHOTOS/$photo" ] || continue
    # Deleted since the list was made.
    id=${photo%.webp}
    [ "$(sql -d "$PGDATABASE" -c "SELECT count(*) FROM \"Photo\" WHERE id = '${id%-small}'")" = 1 ] || continue
    if [ -f "$SAVED_PHOTOS/$photo" ] || [ -f "$REMOVED_PHOTOS/$photo" ]; then
      fail "photo $photo is missing. Put it back with: sh /database.sh restore-photos"
    fi
    # No copy is left anywhere, and stopping backups wouldn't bring it back.
    say "WARNING: photo $photo is missing, and no backup has it" >&2
  done
  for photo in $(photo_names "$PHOTOS"); do
    [ -f "$SAVED_PHOTOS/$photo" ] || copy "$PHOTOS/$photo" "$SAVED_PHOTOS" "$BACKUP_OWNER" || fail "could not copy photo $photo"
  done
  for photo in $(photo_names "$SAVED_PHOTOS"); do
    # Marked with the time, to compare with the backups that are kept.
    [ -f "$PHOTOS/$photo" ] || { mv "$SAVED_PHOTOS/$photo" "$REMOVED_PHOTOS/$photo" && touch "$REMOVED_PHOTOS/$photo"; }
  done
}

# Puts back the missing photos a database expects, for the app to read.
restore_photos() {
  owner=$(stat -c %u:%g "$PHOTOS")
  expected=$(expected_photos "$1") || return 1
  for photo in $expected; do
    [ ! -f "$PHOTOS/$photo" ] || continue
    if [ -f "$SAVED_PHOTOS/$photo" ]; then from=$SAVED_PHOTOS; else from=$REMOVED_PHOTOS; fi
    if [ -f "$from/$photo" ]; then
      copy "$from/$photo" "$PHOTOS" "$owner" || return 1
    else
      say "WARNING: photo $photo is missing, and no backup has it" >&2
    fi
  done
}

backup_name() { echo "potluck-$(date +%Y-%m-%d-%H%M%S)${1:+-$1}.dump"; }

backup() {
  name=$(backup_name "${1:-}")
  # Two in the same second would share a name, and the second would replace the first.
  while [ -e "$BACKUPS/$name" ]; do sleep 1; name=$(backup_name "${1:-}"); done
  partial="$BACKUPS/.$name.partial"
  check="potluck_check_$(hostname | tr -cd 'a-z0-9')"
  trap 'rm -f "$partial"; dropdb --if-exists --force "$check" 2>/dev/null || true' EXIT

  pg_dump --format=custom --file="$partial" || fail "could not save the database"
  # A backup only counts once it has been restored.
  load "$partial" "$check" || fail "the backup could not be restored, so it was not kept"
  # After the database, so every photo it lists has already been written.
  backup_photos
  chown "$BACKUP_OWNER" "$partial"
  mv "$partial" "$BACKUPS/$name"
  say "Saved $name and checked that it restores"

  # Only reached after a good backup, so a run of failures deletes nothing.
  ls -1t "$BACKUPS" | grep '^potluck-.*\.dump$' | tail -n "+$((ALWAYS_KEEP + 1))" |
    while read -r old; do
      find "$BACKUPS/$old" -mtime "+$BACKUP_KEEP_DAYS" -delete
    done
  # A deleted photo goes once every backup left was made after it was deleted.
  oldest=$(ls -1t "$BACKUPS" | grep '^potluck-.*\.dump$' | tail -n 1)
  find "$REMOVED_PHOTOS" -type f ! -newer "$BACKUPS/$oldest" -delete
}

restore() {
  file="$BACKUPS/$(basename "${1:?Name a backup file}")"
  [ -f "$file" ] || fail "there is no backup called $(basename "$file")"
  [ "$(sql -c "SELECT count(*) FROM pg_stat_activity WHERE datname = '$PGDATABASE'")" = 0 ] ||
    fail "Potluck is still using the database. Stop it first"

  load "$file" potluck_restoring || fail "the backup could not be loaded. Your current data is unchanged"
  restore_photos potluck_restoring || fail "the photos could not be put back. Your current data is unchanged"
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
  restore-photos)
    restore_photos "$PGDATABASE" || fail "the photos could not be put back"
    say "Put back any missing photos"
    ;;
  schedule) schedule ;;
  healthy) healthy ;;
  *) fail "use backup, restore, restore-photos, schedule or healthy" ;;
esac
