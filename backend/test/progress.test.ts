import { describe, expect, it } from 'vitest'
import { api, seedManga, seedMangaWithChapters } from './helpers'

describe('/api/progress', () => {
  it('creates progress and keeps the farthest chapter when going backwards', async () => {
    const manga = await seedManga()
    const first = await api()
      .post('/api/progress')
      .send({ mangaId: manga.id, chapterPath: 'Chapter 5', pageNumber: 10 })
    expect(first.status).toBe(200)
    expect(first.body).toEqual(
      expect.objectContaining({
        mangaId: manga.id,
        lastChapterPath: 'Chapter 5',
        lastPageNumber: 10,
        farthestChapterPath: 'Chapter 5',
        farthestPageNumber: 10,
      })
    )

    const back = await api()
      .post('/api/progress')
      .send({ mangaId: manga.id, chapterPath: 'Chapter 2', pageNumber: 1 })
    expect(back.status).toBe(200)
    expect(back.body.lastChapterPath).toBe('Chapter 2')
    expect(back.body.lastPageNumber).toBe(1)
    expect(back.body.farthestChapterPath).toBe('Chapter 5')
    expect(back.body.farthestPageNumber).toBe(10)

    const gotten = await api().get(`/api/progress/manga/${manga.id}`)
    expect(gotten.status).toBe(200)
    expect(gotten.body.lastChapterPath).toBe('Chapter 2')
    expect(gotten.body.farthestChapterPath).toBe('Chapter 5')
    expect(gotten.body).toEqual(
      expect.objectContaining({
        overallProgress: expect.any(Number),
        chapterProgress: null,
        chapterPageCount: 0,
        chapterPageNumber: 0,
      })
    )
  })

  it('returns chapter progress for the last-read chapter, not overall series progress', async () => {
    const manga = await seedMangaWithChapters({ 'Chapter 1': 10, 'Chapter 2': 24 })

    await api()
      .post('/api/progress')
      .send({ mangaId: manga.id, chapterPath: 'Chapter 2', pageNumber: 7 })

    const res = await api().get(`/api/progress/manga/${manga.id}`)
    expect(res.status).toBe(200)
    expect(res.body.chapterPageCount).toBe(24)
    expect(res.body.chapterPageNumber).toBe(8)
    expect(res.body.chapterProgress).toBeCloseTo((8 / 24) * 100, 5)
    // farthest is also chapter 2 page 7: (1 + 8/24) / 2 * 100
    expect(res.body.overallProgress).toBeCloseTo(((1 + 8 / 24) / 2) * 100, 5)
    expect(res.body.overallProgress).not.toBeCloseTo(res.body.chapterProgress, 5)
  })

  it('returns 100% chapter progress when the last-read chapter is finished', async () => {
    const manga = await seedMangaWithChapters({ 'Chapter 1': 10, 'Chapter 2': 24 })

    await api()
      .post('/api/progress')
      .send({ mangaId: manga.id, chapterPath: 'Chapter 2', pageNumber: 23 })

    const res = await api().get(`/api/progress/manga/${manga.id}`)
    expect(res.status).toBe(200)
    expect(res.body.chapterPageCount).toBe(24)
    expect(res.body.chapterPageNumber).toBe(24)
    expect(res.body.chapterProgress).toBe(100)
    expect(res.body.overallProgress).toBe(100)
  })

  it('returns null chapter progress when the last-read chapter is missing from disk', async () => {
    const manga = await seedMangaWithChapters({ 'Chapter 1': 10 })

    await api()
      .post('/api/progress')
      .send({ mangaId: manga.id, chapterPath: 'Chapter 99', pageNumber: 2 })

    const res = await api().get(`/api/progress/manga/${manga.id}`)
    expect(res.status).toBe(200)
    expect(res.body.chapterProgress).toBeNull()
    expect(res.body.chapterPageCount).toBe(0)
    expect(res.body.chapterPageNumber).toBe(0)
    expect(res.body.overallProgress).toBe(0)
  })

  it('returns null when there is no progress yet', async () => {
    const manga = await seedManga()
    const res = await api().get(`/api/progress/manga/${manga.id}`)
    expect(res.status).toBe(200)
    expect(res.body).toBeNull()
  })

  it('rejects missing fields', async () => {
    const res = await api().post('/api/progress').send({ mangaId: 'x' })
    expect(res.status).toBe(400)
  })

  it('scopes progress by X-Profile-Id', async () => {
    const manga = await seedManga()
    const defaultProfile = (await api().get('/api/profiles/active')).body
    const other = (await api().post('/api/profiles').send({ name: 'Guest' })).body

    await api()
      .post('/api/progress')
      .set('X-Profile-Id', defaultProfile.id)
      .send({ mangaId: manga.id, chapterPath: 'Ch 1', pageNumber: 2 })
    await api()
      .post('/api/progress')
      .set('X-Profile-Id', other.id)
      .send({ mangaId: manga.id, chapterPath: 'Ch 8', pageNumber: 4 })

    const forDefault = await api()
      .get(`/api/progress/manga/${manga.id}`)
      .set('X-Profile-Id', defaultProfile.id)
    const forGuest = await api()
      .get(`/api/progress/manga/${manga.id}`)
      .set('X-Profile-Id', other.id)
    expect(forDefault.body.lastChapterPath).toBe('Ch 1')
    expect(forGuest.body.lastChapterPath).toBe('Ch 8')
  })
})
