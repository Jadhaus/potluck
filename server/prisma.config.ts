import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Not env(): generating the client must work without a database address.
  datasource: { url: process.env.DATABASE_URL },
})
