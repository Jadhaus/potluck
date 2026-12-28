type Cell = string | number | boolean | null | undefined

function write(value: Cell): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  // A spreadsheet would run a name or note that starts like this as a formula.
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** One line for each item, with a column for each key of `columns`. */
export function toCsv<T>(items: T[], columns: Record<string, (item: T) => Cell>): string {
  const rows = [Object.keys(columns), ...items.map((item) => Object.values(columns).map((read) => read(item)))]
  // Without the mark at the start, Excel garbles accents.
  return `\uFEFF${rows.map((row) => `${row.map(write).join(',')}\r\n`).join('')}`
}
