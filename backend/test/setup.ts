import { afterAll, beforeEach } from 'vitest'
import { prisma, resetDatabase } from './helpers'

beforeEach(async () => {
  await resetDatabase()
})

afterAll(async () => {
  await prisma.$disconnect()
})
