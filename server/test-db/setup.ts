import { execFileSync } from 'node:child_process'
import { testDatabaseUrl } from './url.js'

/** Creates the test database if needed and applies the real migrations. */
export default function setup() {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'inherit',
  })
}
