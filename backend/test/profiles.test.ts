import { describe, expect, it } from 'vitest'
import { api, expectPublicProfile, prisma } from './helpers'

describe('GET /api/profiles', () => {
  it('lists the default profile first and does not leak pinHash', async () => {
    const res = await api().get('/api/profiles')
    expect(res.status).toBe(200)
    expect(res.body.profiles).toHaveLength(1)
    expect(res.body.profiles[0].name).toBe('Default')
    expect(res.body.profiles[0].isActive).toBe(true)
    expect(res.body.activeProfileId).toBe(res.body.profiles[0].id)
    expectPublicProfile(res.body.profiles[0])
  })

  it('returns profiles oldest-first by createdAt', async () => {
    await api().post('/api/profiles').send({ name: 'Kim' }).expect(201)
    await api().post('/api/profiles').send({ name: 'Kids' }).expect(201)
    const res = await api().get('/api/profiles')
    expect(res.body.profiles.map((p: { name: string }) => p.name)).toEqual([
      'Default',
      'Kim',
      'Kids',
    ])
  })
})

describe('GET /api/profiles/active', () => {
  it('returns the active profile', async () => {
    const res = await api().get('/api/profiles/active')
    expect(res.status).toBe(200)
    expect(res.body.name).toBe('Default')
    expect(res.body.isActive).toBe(true)
    expectPublicProfile(res.body)
  })
})

describe('POST /api/profiles', () => {
  it('creates a profile with derived initials and default color', async () => {
    const res = await api().post('/api/profiles').send({ name: '  Kim  ' })
    expect(res.status).toBe(201)
    expect(res.body.name).toBe('Kim')
    expect(res.body.initials).toBe('K')
    expect(res.body.color).toBe('#197a7a')
    expect(res.body.locked).toBe(false)
    expectPublicProfile(res.body)
  })

  it('accepts custom initials, color, and a 4-6 digit PIN without returning the hash', async () => {
    const res = await api()
      .post('/api/profiles')
      .send({ name: 'Kids', initials: 'Ki', color: '#7C3AED', pin: '1234' })
    expect(res.status).toBe(201)
    expect(res.body.initials).toBe('Ki')
    expect(res.body.color).toBe('#7c3aed')
    expect(res.body.locked).toBe(true)
    expectPublicProfile(res.body)

    const stored = await prisma.profile.findUnique({ where: { id: res.body.id } })
    expect(stored?.pinHash).toBeTruthy()
    expect(stored?.pinHash).not.toBe('1234')
    expect(stored?.pinHash).toMatch(/^scrypt:/)
  })

  it('rejects a missing or too-long name', async () => {
    expect((await api().post('/api/profiles').send({})).status).toBe(400)
    expect((await api().post('/api/profiles').send({ name: '' })).status).toBe(400)
    expect(
      (
        await api()
          .post('/api/profiles')
          .send({ name: 'x'.repeat(33) })
      ).status
    ).toBe(400)
  })

  it('rejects an invalid color or PIN', async () => {
    const color = await api().post('/api/profiles').send({ name: 'A', color: 'red' })
    expect(color.status).toBe(400)
    expect(color.body.error).toMatch(/hex/i)

    const pin = await api().post('/api/profiles').send({ name: 'B', pin: '12' })
    expect(pin.status).toBe(400)
    expect(pin.body.error).toMatch(/4-6 digits/i)

    const letters = await api().post('/api/profiles').send({ name: 'C', pin: 'abcd' })
    expect(letters.status).toBe(400)
  })

  it('rejects a sixth profile', async () => {
    for (const name of ['Two', 'Three', 'Four', 'Five']) {
      expect((await api().post('/api/profiles').send({ name })).status).toBe(201)
    }
    const res = await api().post('/api/profiles').send({ name: 'Six' })
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/maximum of 5/i)
  })
})

describe('PATCH /api/profiles/:id', () => {
  it('updates name, initials, and color', async () => {
    const created = await api().post('/api/profiles').send({ name: 'Kim' })
    const res = await api()
      .patch(`/api/profiles/${created.body.id}`)
      .send({ name: 'Kimberly', initials: 'KB', color: '#e11d48' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(
      expect.objectContaining({ name: 'Kimberly', initials: 'KB', color: '#e11d48' })
    )
    expectPublicProfile(res.body)
  })

  it('returns 404 for an unknown id and 400 for invalid fields', async () => {
    expect((await api().patch('/api/profiles/missing').send({ name: 'X' })).status).toBe(404)
    const existing = (await api().get('/api/profiles/active')).body
    const bad = await api().patch(`/api/profiles/${existing.id}`).send({ name: '' })
    expect(bad.status).toBe(400)
  })
})

describe('DELETE /api/profiles/:id', () => {
  it('refuses to delete the last profile', async () => {
    const active = (await api().get('/api/profiles/active')).body
    const res = await api().delete(`/api/profiles/${active.id}`)
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/last profile/i)
  })

  it('deletes a profile and reassigns the active profile when needed', async () => {
    const extra = await api().post('/api/profiles').send({ name: 'Guest' })
    const active = (await api().get('/api/profiles/active')).body
    const res = await api().delete(`/api/profiles/${active.id}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ success: true })

    const after = await api().get('/api/profiles/active')
    expect(after.status).toBe(200)
    expect(after.body.id).toBe(extra.body.id)
  })

  it('returns 404 for an unknown id', async () => {
    expect((await api().delete('/api/profiles/missing')).status).toBe(404)
  })
})
