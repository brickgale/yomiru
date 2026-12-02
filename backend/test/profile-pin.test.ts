import { describe, expect, it } from 'vitest'
import { api, expectPublicProfile, prisma } from './helpers'

async function lockedProfile(pin = '1234') {
  const res = await api().post('/api/profiles').send({ name: 'Kim', pin })
  expect(res.status).toBe(201)
  return res.body as { id: string; locked: boolean }
}

describe('POST /api/profiles/:id/pin', () => {
  it('sets a PIN and reports the profile as locked without returning the hash', async () => {
    const created = await api().post('/api/profiles').send({ name: 'Kim' })
    const res = await api().post(`/api/profiles/${created.body.id}/pin`).send({ pin: '987654' })
    expect(res.status).toBe(200)
    expect(res.body.locked).toBe(true)
    expectPublicProfile(res.body)

    const stored = await prisma.profile.findUnique({ where: { id: created.body.id } })
    expect(stored?.pinHash).toMatch(/^scrypt:/)
    expect(JSON.stringify(res.body)).not.toContain(stored!.pinHash!)
    expect(JSON.stringify(res.body)).not.toContain('987654')
  })

  it('rejects a PIN that is not 4-6 digits', async () => {
    const created = await api().post('/api/profiles').send({ name: 'Kim' })
    for (const pin of ['1', '123', '1234567', '12ab', '']) {
      const res = await api().post(`/api/profiles/${created.body.id}/pin`).send({ pin })
      expect(res.status).toBe(400)
    }
  })

  it('requires the current PIN to change an existing PIN', async () => {
    const profile = await lockedProfile('1234')
    const missing = await api().post(`/api/profiles/${profile.id}/pin`).send({ pin: '4321' })
    expect(missing.status).toBe(401)

    const wrong = await api()
      .post(`/api/profiles/${profile.id}/pin`)
      .send({ pin: '4321', currentPin: '0000' })
    expect(wrong.status).toBe(401)

    const ok = await api()
      .post(`/api/profiles/${profile.id}/pin`)
      .send({ pin: '4321', currentPin: '1234' })
    expect(ok.status).toBe(200)
    expect(ok.body.locked).toBe(true)
  })
})

describe('DELETE /api/profiles/:id/pin', () => {
  it('removes a lock when the current PIN is provided', async () => {
    const profile = await lockedProfile('1234')
    const wrong = await api().delete(`/api/profiles/${profile.id}/pin`).send({ pin: '0000' })
    expect(wrong.status).toBe(401)

    const ok = await api().delete(`/api/profiles/${profile.id}/pin`).send({ pin: '1234' })
    expect(ok.status).toBe(200)
    expect(ok.body.locked).toBe(false)
    expectPublicProfile(ok.body)
  })

  it('is a no-op when the profile is already unlocked', async () => {
    const created = await api().post('/api/profiles').send({ name: 'Guest' })
    const res = await api().delete(`/api/profiles/${created.body.id}/pin`).send({})
    expect(res.status).toBe(200)
    expect(res.body.locked).toBe(false)
  })
})

describe('POST /api/profiles/:id/verify-pin', () => {
  it('returns valid true or false without leaking the hash', async () => {
    const profile = await lockedProfile('1234')
    const ok = await api().post(`/api/profiles/${profile.id}/verify-pin`).send({ pin: '1234' })
    expect(ok.status).toBe(200)
    expect(ok.body).toEqual({ valid: true })

    const wrong = await api().post(`/api/profiles/${profile.id}/verify-pin`).send({ pin: '0000' })
    expect(wrong.status).toBe(200)
    expect(wrong.body).toEqual({ valid: false })

    const malformed = await api().post(`/api/profiles/${profile.id}/verify-pin`).send({ pin: 'ab' })
    expect(malformed.status).toBe(200)
    expect(malformed.body).toEqual({ valid: false })
  })

  it('returns valid true for an unlocked profile', async () => {
    const created = await api().post('/api/profiles').send({ name: 'Guest' })
    const res = await api().post(`/api/profiles/${created.body.id}/verify-pin`).send({})
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ valid: true })
  })

  it('returns 404 for an unknown profile', async () => {
    expect(
      (await api().post('/api/profiles/missing/verify-pin').send({ pin: '1234' })).status
    ).toBe(404)
  })
})

describe('POST /api/profiles/:id/activate', () => {
  it('switches the active profile when it is unlocked', async () => {
    const created = await api().post('/api/profiles').send({ name: 'Guest' })
    const res = await api().post(`/api/profiles/${created.body.id}/activate`)
    expect(res.status).toBe(200)
    expect(res.body.isActive).toBe(true)
    expect((await api().get('/api/profiles/active')).body.id).toBe(created.body.id)
  })

  it('requires the correct PIN to activate a locked profile', async () => {
    const profile = await lockedProfile('1234')
    const missing = await api().post(`/api/profiles/${profile.id}/activate`)
    expect(missing.status).toBe(401)
    expect(missing.body).toEqual({ error: 'PIN required', locked: true })

    const wrong = await api().post(`/api/profiles/${profile.id}/activate`).send({ pin: '0000' })
    expect(wrong.status).toBe(401)

    const ok = await api().post(`/api/profiles/${profile.id}/activate`).send({ pin: '1234' })
    expect(ok.status).toBe(200)
    expect(ok.body.id).toBe(profile.id)
    expect(ok.body.isActive).toBe(true)
    expectPublicProfile(ok.body)
  })
})

describe('DELETE /api/profiles/:id with a PIN', () => {
  it('requires the correct PIN to delete a locked profile', async () => {
    const profile = await lockedProfile('1234')
    const wrong = await api().delete(`/api/profiles/${profile.id}`).send({ pin: '0000' })
    expect(wrong.status).toBe(401)
    expect((await api().get('/api/profiles')).body.profiles).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: profile.id })])
    )

    const ok = await api().delete(`/api/profiles/${profile.id}`).send({ pin: '1234' })
    expect(ok.status).toBe(200)
    const names = (await api().get('/api/profiles')).body.profiles.map(
      (p: { name: string }) => p.name
    )
    expect(names).toEqual(['Default'])
  })
})
