import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['src/**/*.test.ts'] } },
      {
        test: {
          name: 'db',
          include: ['test-db/**/*.test.ts'],
          globalSetup: ['test-db/setup.ts'],
          // These share one database.
          fileParallelism: false,
        },
      },
    ],
  },
})
