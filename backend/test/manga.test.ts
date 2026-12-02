import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { api, seedManga } from './helpers'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

const tempDirs: string[] = []

function makeLibrary(title = 'Solo Leveling') {
  const root = mkdtempSync(path.join(tmpdir(), 'yomiru-library-'))
  tempDirs.push(root)
  const mangaPath = path.join(root, title)
  const chapter1 = path.join(mangaPath, 'Chapter 1')
  const chapter2 = path.join(mangaPath, 'Chapter 10')
  mkdirSync(chapter1, { recursive: true })
  mkdirSync(chapter2, { recursive: true })
  writeFileSync(path.join(chapter1, '01.png'), PNG)
  writeFileSync(path.join(chapter1, '02.png'), PNG)
  writeFileSync(path.join(chapter2, '01.png'), PNG)
  return { root, mangaPath }
}

afterEach(() => {
  tempDirs.length = 0
})

describe('GET /api/manga', () => {
  it('returns an empty paginated library', async () => {
    const res = await api().get('/api/manga')
    expect(res.status).toBe(200)
    expect(res.body.data).toEqual([])
    expect(res.body.pagination).toEqual(
      expect.objectContaining({ totalItems: 0, currentPage: 0, totalPages: 0 })
    )
  })

  it('lists seeded manga with a chapter count of 0 when the folder is missing', async () => {
    const manga = await seedManga({ title: 'Overgeared' })
    const res = await api().get('/api/manga')
    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.data[0]).toEqual(
      expect.objectContaining({ id: manga.id, title: 'Overgeared', chapterCount: 0 })
    )
  })

  it('supports page and pageSize query params', async () => {
    await seedManga({ title: 'A', path: `/tmp/yomiru-lib/${crypto.randomUUID()}/A` })
    await seedManga({ title: 'B', path: `/tmp/yomiru-lib/${crypto.randomUUID()}/B` })
    const res = await api().get('/api/manga').query({ page: 1, pageSize: 1 })
    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.pagination).toEqual(
      expect.objectContaining({ pageSize: 1, totalItems: 2, totalPages: 2, hasNext: true })
    )
  })
})

describe('GET /api/manga/search', () => {
  it('requires a non-empty query', async () => {
    expect((await api().get('/api/manga/search')).status).toBe(400)
    expect((await api().get('/api/manga/search').query({ q: '   ' })).body.error).toMatch(
      /cannot be empty/i
    )
  })

  it('matches title and alt title', async () => {
    await seedManga({ title: 'Overgeared', altTitle: 'Tempered' })
    await seedManga({ title: 'Solo Leveling', path: `/tmp/yomiru-lib/${crypto.randomUUID()}/S` })

    const byTitle = await api().get('/api/manga/search').query({ q: 'over' })
    expect(byTitle.status).toBe(200)
    expect(byTitle.body.data.map((m: { title: string }) => m.title)).toEqual(['Overgeared'])

    const byAlt = await api().get('/api/manga/search').query({ q: 'Tempered' })
    expect(byAlt.body.data).toHaveLength(1)
    expect(byAlt.body.data[0].altTitle).toBe('Tempered')
  })
})

describe('POST /api/manga/scan', () => {
  it('requires a directory path and fails for a missing folder', async () => {
    expect((await api().post('/api/manga/scan').send({})).status).toBe(400)
    const missing = await api().post('/api/manga/scan').send({ dirPath: '/tmp/yomiru-no-such-dir' })
    expect(missing.status).toBe(500)
    expect(missing.body.error).toMatch(/failed to scan/i)
  })

  it('scans an empty directory without creating manga', async () => {
    const empty = mkdtempSync(path.join(tmpdir(), 'yomiru-empty-'))
    tempDirs.push(empty)
    const res = await api().post('/api/manga/scan').send({ dirPath: empty })
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
    expect((await api().get('/api/manga')).body.data).toEqual([])
  })
})

describe('GET /api/manga/:id/chapters and pages', () => {
  it('returns 404 when the manga does not exist', async () => {
    expect((await api().get('/api/manga/missing/chapters')).status).toBe(404)
    expect((await api().get('/api/manga/missing/chapters/Ch1/pages')).status).toBe(404)
  })

  it('lists chapters and pages from a local library folder', async () => {
    const { mangaPath } = makeLibrary()
    const manga = await seedManga({ title: 'Solo Leveling', path: mangaPath })

    const chapters = await api().get(`/api/manga/${manga.id}/chapters`)
    expect(chapters.status).toBe(200)
    expect(chapters.body).toEqual([
      { name: 'Chapter 1', path: 'Chapter 1' },
      { name: 'Chapter 10', path: 'Chapter 10' },
    ])

    const pages = await api().get(
      `/api/manga/${manga.id}/chapters/${encodeURIComponent('Chapter 1')}/pages`
    )
    expect(pages.status).toBe(200)
    expect(pages.body).toHaveLength(2)
    expect(pages.body[0]).toEqual(
      expect.objectContaining({
        name: '01.png',
        path: expect.stringContaining(path.join('Chapter 1', '01.png')),
      })
    )
  })
})

describe('GET /api/manga/image and covers', () => {
  it('requires an image path and serves a local file', async () => {
    expect((await api().get('/api/manga/image')).status).toBe(400)

    const dir = mkdtempSync(path.join(tmpdir(), 'yomiru-img-'))
    tempDirs.push(dir)
    const imagePath = path.join(dir, 'page.png')
    writeFileSync(imagePath, PNG)

    const res = await api().get('/api/manga/image').query({ imagePath }).buffer(true)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/image\/png/)
  })

  it('returns 404 for a missing cover file', async () => {
    const res = await api().get('/api/manga/covers/not-a-real-cover.png')
    expect(res.status).toBe(404)
  })
})

describe('manga metadata utilities (no external APIs)', () => {
  it('refresh-metadata is a no-op when the library is empty', async () => {
    const res = await api().post('/api/manga/refresh-metadata').send({})
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ message: 'No manga to refresh', updated: [] })
  })

  it('update-metadata validates input without calling MangaDex', async () => {
    const missingId = await api().post('/api/manga/update-metadata/missing').send({})
    expect(missingId.status).toBe(400)
    expect(missingId.body.error).toMatch(/required/i)

    const noRow = await api()
      .post('/api/manga/update-metadata/missing-manga')
      .send({ mangadexId: '00000000-0000-0000-0000-000000000000' })
    expect(noRow.status).toBe(404)
  })

  it('migrate-titles restores the folder name as the title', async () => {
    const manga = await seedManga({
      title: 'Metadata Title',
      altTitle: null,
      path: `/tmp/yomiru-lib/${crypto.randomUUID()}/Folder Name`,
    })
    const res = await api().post('/api/manga/migrate-titles')
    expect(res.status).toBe(200)
    expect(res.body.message).toMatch(/Updated 1 of 1/)
    expect(res.body.results[0]).toEqual(
      expect.objectContaining({
        id: manga.id,
        title: 'Folder Name',
        altTitle: 'Metadata Title',
        changed: true,
      })
    )
  })
})
