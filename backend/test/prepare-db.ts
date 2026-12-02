import { execSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

/**
 * Create a throwaway SQLite database and apply Prisma migrations.
 * Called while the Vitest config loads, before any test file is imported,
 * so Prisma sees DATABASE_URL at client construction time.
 */
export function prepareTestDatabase(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'yomiru-api-test-'))
  const dbPath = path.join(dir, 'test.db')
  const databaseUrl = `file:${dbPath}`
  process.env.DATABASE_URL = databaseUrl
  process.env.NODE_ENV = 'test'
  process.env.VITEST = 'true'

  const backendRoot = path.resolve(__dirname, '..')
  execSync('pnpm exec prisma generate', {
    cwd: backendRoot,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'inherit',
  })
  execSync('pnpm exec prisma migrate deploy', {
    cwd: backendRoot,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'inherit',
  })

  return databaseUrl
}
