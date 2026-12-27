import 'dotenv/config'

/** The test database's address. Refuses any database not named *_test. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('Set TEST_DATABASE_URL. See server/.env.example.')
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database ending in _test.')
  }
  return url
}
