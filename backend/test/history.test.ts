import { describe, expect, it } from 'vitest'
import { api, seedManga } from './helpers'

describe('/api/history', () => {
  it('creates and lists history for the active profile', async () => {
    const manga = await seedManga({ title: 'Overgeared' })
    const created = await api()
      .post('/api/history')
      .send({ mangaId: manga.id, chapterPath: 'Chapter 1', pageNumber: 3 })
    expect(created.status).toBe(200)
    expect(created.body).toEqual(
      expect.objectContaining({
        mangaId: manga.id,
        chapterPath: 'Chapter 1',
        pageNumber: 3,
        profileId: expect.any(String),
        id: expect.any(String),
      })
    )

    const list = await api().get('/api/history')
    expect(list.status).toBe(200)
    expect(list.body.data).toHaveLength(1)
    expect(list.body.data[0].manga.title).toBe('Overgeared')
    expect(list.body.pagination).toEqual(expect.objectContaining({ totalItems: 1, currentPage: 1 }))
  })

  it('updates the existing entry for the same profile and manga', async () => {
    const manga = await seedManga()
    await api().post('/api/history').send({ mangaId: manga.id, chapterPath: 'Ch 1', pageNumber: 1 })
    const updated = await api()
      .post('/api/history')
      .send({ mangaId: manga.id, chapterPath: 'Ch 2', pageNumber: 8 })
    expect(updated.status).toBe(200)
    expect(updated.body.chapterPath).toBe('Ch 2')
    expect(updated.body.pageNumber).toBe(8)
    const list = await api().get('/api/history')
    expect(list.body.data).toHaveLength(1)
  })

  it('rejects missing fields', async () => {
    const res = await api().post('/api/history').send({ mangaId: 'x' })
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/required/i)
  })

  it('returns history for one manga and 404s when deleting an unknown entry', async () => {
    const manga = await seedManga()
    await api().post('/api/history').send({ mangaId: manga.id, chapterPath: 'Ch 1', pageNumber: 1 })
    const byManga = await api().get(`/api/history/manga/${manga.id}`)
    expect(byManga.status).toBe(200)
    expect(byManga.body).toHaveLength(1)

    const missing = await api().delete('/api/history/not-a-real-id')
    expect(missing.status).toBe(404)
  })

  it('scopes history by X-Profile-Id and rejects unknown profiles', async () => {
    const manga = await seedManga()
    const defaultProfile = (await api().get('/api/profiles/active')).body
    const other = (await api().post('/api/profiles').send({ name: 'Kim' })).body

    await api()
      .post('/api/history')
      .set('X-Profile-Id', defaultProfile.id)
      .send({ mangaId: manga.id, chapterPath: 'Default Ch', pageNumber: 1 })
    await api()
      .post('/api/history')
      .set('X-Profile-Id', other.id)
      .send({ mangaId: manga.id, chapterPath: 'Kim Ch', pageNumber: 9 })

    const forDefault = await api().get('/api/history').set('X-Profile-Id', defaultProfile.id)
    const forKim = await api().get('/api/history').set('X-Profile-Id', other.id)
    expect(forDefault.body.data).toHaveLength(1)
    expect(forDefault.body.data[0].chapterPath).toBe('Default Ch')
    expect(forKim.body.data).toHaveLength(1)
    expect(forKim.body.data[0].chapterPath).toBe('Kim Ch')

    const unknown = await api().get('/api/history').set('X-Profile-Id', 'missing-profile')
    expect(unknown.status).toBe(404)
    expect(unknown.body.error).toMatch(/profile not found/i)

    const defaultEntryId = forDefault.body.data[0].id
    const blocked = await api()
      .delete(`/api/history/${defaultEntryId}`)
      .set('X-Profile-Id', other.id)
    expect(blocked.status).toBe(404)

    const deleted = await api()
      .delete(`/api/history/${defaultEntryId}`)
      .set('X-Profile-Id', defaultProfile.id)
    expect(deleted.status).toBe(200)
    expect(deleted.body).toEqual({ success: true })
  })
})
