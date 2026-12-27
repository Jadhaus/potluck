import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.js'

export function createDatabase(connectionString: string) {
  return new PrismaClient({
    // Without a limit, a missing database would leave requests hanging.
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 3000 }),
  })
}

export type Database = ReturnType<typeof createDatabase>

export async function pingDatabase(database: Database): Promise<void> {
  await database.$queryRaw`SELECT 1`
}
