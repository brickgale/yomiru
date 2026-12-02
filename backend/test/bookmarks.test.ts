import { describe, expect, it } from 'vitest'
import { api, seedManga } from './helpers'

describe('/api/bookmarks', () => {
  it('creates, lists, updates, and deletes a bookmark for the active profile', async () => {
    const manga = await seedManga({ title: 'The World After the Fall' })
    const created = await api()
      .post('/api/bookmarks')
      .send({ mangaId: manga.id, chapterPath: 'Ch 2', pageNumber: 9, note: 'great panel' })
    expect(created.status).toBe(200)
    expect(created.body).toEqual(
      expect.objectContaining({
        mangaId: manga.id,
        chapterPath: 'Ch 2',
        pageNumber: 9,
        note: 'great panel',
        profileId: expect.any(String),
      })
    )

    const list = await api().get('/api/bookmarks')
    expect(list.status).toBe(200)
    expect(list.body.data).toHaveLength(1)
    expect(list.body.data[0].manga.title).toBe('The World After the Fall')

    const updated = await api().put(`/api/bookmarks/${created.body.id}`).send({ note: 'updated' })
    expect(updated.status).toBe(200)
    expect(updated.body.note).toBe('updated')

    const byManga = await api().get(`/api/bookmarks/manga/${manga.id}`)
    expect(byManga.status).toBe(200)
    expect(byManga.body).toHaveLength(1)

    const deleted = await api().delete(`/api/bookmarks/${created.body.id}`)
    expect(deleted.status).toBe(200)
    expect(deleted.body).toEqual({ success: true })
    expect((await api().get('/api/bookmarks')).body.data).toHaveLength(0)
  })

  it('rejects missing fields and unknown ids', async () => {
    expect((await api().post('/api/bookmarks').send({ mangaId: 'x' })).status).toBe(400)
    expect((await api().put('/api/bookmarks/missing').send({ note: 'n' })).status).toBe(404)
    expect((await api().delete('/api/bookmarks/missing')).status).toBe(404)
  })

  it('scopes bookmarks by X-Profile-Id', async () => {
    const manga = await seedManga()
    const defaultProfile = (await api().get('/api/profiles/active')).body
    const other = (await api().post('/api/profiles').send({ name: 'Kids' })).body

    const mine = await api()
      .post('/api/bookmarks')
      .set('X-Profile-Id', defaultProfile.id)
      .send({ mangaId: manga.id, chapterPath: 'A', pageNumber: 1, note: 'mine' })
    await api()
      .post('/api/bookmarks')
      .set('X-Profile-Id', other.id)
      .send({ mangaId: manga.id, chapterPath: 'B', pageNumber: 2, note: 'theirs' })

    const forDefault = await api().get('/api/bookmarks').set('X-Profile-Id', defaultProfile.id)
    const forKids = await api().get('/api/bookmarks').set('X-Profile-Id', other.id)
    expect(forDefault.body.data).toHaveLength(1)
    expect(forDefault.body.data[0].note).toBe('mine')
    expect(forKids.body.data).toHaveLength(1)
    expect(forKids.body.data[0].note).toBe('theirs')

    const blocked = await api()
      .delete(`/api/bookmarks/${mine.body.id}`)
      .set('X-Profile-Id', other.id)
    expect(blocked.status).toBe(404)
  })
})
