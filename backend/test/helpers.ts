import { expect } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import request from 'supertest'
import { app, prisma } from '../src/index'

export { app, prisma }

export const api = () => request(app)

export async function resetDatabase() {
  await prisma.readingHistory.deleteMany()
  await prisma.bookmark.deleteMany()
  await prisma.readingProgress.deleteMany()
  await prisma.manga.deleteMany()
  await prisma.profile.deleteMany()
  await prisma.appSettings.deleteMany()

  const profile = await prisma.profile.create({
    data: {
      name: 'Default',
      initials: 'D',
      color: '#197a7a',
    },
  })

  await prisma.appSettings.create({
    data: {
      id: 1,
      activeProfileId: profile.id,
    },
  })

  return profile
}

function createEmptyLibraryDir() {
  const dir = `/tmp/yomiru-library/${crypto.randomUUID()}`
  mkdirSync(dir, { recursive: true })
  return dir
}

export async function seedManga(data?: {
  title?: string
  altTitle?: string | null
  path?: string
  coverImage?: string | null
}) {
  return prisma.manga.create({
    data: {
      title: data?.title ?? 'Test Manga',
      altTitle: data?.altTitle ?? null,
      path: data?.path ?? createEmptyLibraryDir(),
      coverImage: data?.coverImage ?? null,
    },
  })
}

export async function seedMangaWithChapters(
  chapters: Record<string, number>,
  data?: { title?: string }
) {
  const manga = await seedManga({ title: data?.title })
  for (const [name, count] of Object.entries(chapters)) {
    const dir = path.join(manga.path, name)
    mkdirSync(dir, { recursive: true })
    for (let i = 1; i <= count; i++) {
      writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), 'x')
    }
  }
  return manga
}

export function expectPublicProfile(body: Record<string, unknown>) {
  expect(body).toEqual(
    expect.objectContaining({
      id: expect.any(String),
      name: expect.any(String),
      initials: expect.any(String),
      color: expect.any(String),
      locked: expect.any(Boolean),
      isActive: expect.any(Boolean),
    })
  )
  expect(body).not.toHaveProperty('pinHash')
}
