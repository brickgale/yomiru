import { describe, expect, it } from 'vitest'
import { api } from './helpers'

describe('GET /api/settings', () => {
  it('returns the singleton settings record', async () => {
    const res = await api().get('/api/settings')
    expect(res.status).toBe(200)
    expect(res.body).toEqual(
      expect.objectContaining({
        id: 1,
        theme: 'dark',
        enableChapterView: true,
        enableSideReader: false,
        showPageNumbers: true,
        readingDirection: 'ltr',
        pageFitMode: 'fit-width',
        preloadNextPages: 3,
        autoMarkAsRead: true,
        defaultPageSize: 20,
      })
    )
  })
})

describe('PATCH /api/settings and PUT /api/settings', () => {
  it('updates allowed fields', async () => {
    const res = await api().patch('/api/settings').send({ theme: 'light', defaultPageSize: 30 })
    expect(res.status).toBe(200)
    expect(res.body.theme).toBe('light')
    expect(res.body.defaultPageSize).toBe(30)
    expect(res.body.readingDirection).toBe('ltr')
  })

  it('rejects unknown or invalid values', async () => {
    const unknown = await api().patch('/api/settings').send({ theme: 'light', extra: true })
    expect(unknown.status).toBe(400)
    expect(unknown.body.error).toMatch(/unknown fields/i)

    const invalid = await api().patch('/api/settings').send({ theme: 'purple' })
    expect(invalid.status).toBe(400)
    expect(invalid.body.error).toMatch(/theme/i)
  })

  it('supports a full PUT of valid fields', async () => {
    const res = await api().put('/api/settings').send({
      theme: 'auto',
      enableChapterView: false,
      enableSideReader: true,
      showPageNumbers: false,
      readingDirection: 'rtl',
      pageFitMode: 'fit-height',
      preloadNextPages: 5,
      autoMarkAsRead: false,
      defaultPageSize: 12,
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(
      expect.objectContaining({
        theme: 'auto',
        enableChapterView: false,
        enableSideReader: true,
        readingDirection: 'rtl',
        pageFitMode: 'fit-height',
        preloadNextPages: 5,
        autoMarkAsRead: false,
        defaultPageSize: 12,
      })
    )
  })
})

describe('POST /api/settings/reset', () => {
  it('restores default settings', async () => {
    await api().patch('/api/settings').send({ theme: 'light', defaultPageSize: 50 })
    const res = await api().post('/api/settings/reset')
    expect(res.status).toBe(200)
    expect(res.body).toEqual(
      expect.objectContaining({
        theme: 'dark',
        defaultPageSize: 20,
        readingDirection: 'ltr',
        pageFitMode: 'fit-width',
      })
    )
  })
})
