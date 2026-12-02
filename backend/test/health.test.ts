import { describe, expect, it } from 'vitest'
import { api } from './helpers'

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await api().get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok' })
  })
})

describe('GET /api/version', () => {
  it('returns the backend package version', async () => {
    const res = await api().get('/api/version')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ version: expect.any(String) })
    expect(res.body.version).toMatch(/^\d+\.\d+\.\d+/)
  })
})

describe('GET /api/config', () => {
  it('returns the manga storage path', async () => {
    const res = await api().get('/api/config')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      mangaStoragePath: expect.any(String),
    })
  })
})
