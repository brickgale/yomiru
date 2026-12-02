import { defineConfig } from 'vitest/config'
import { prepareTestDatabase } from './test/prepare-db'

const databaseUrl = prepareTestDatabase()

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    pool: 'forks',
    minWorkers: 1,
    maxWorkers: 1,
    hookTimeout: 60000,
    testTimeout: 20000,
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      VITEST: 'true',
      DATABASE_URL: databaseUrl,
    },
  },
})
