import type { Profile } from '@/api'

export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  const id = overrides.id ?? 'p1'
  return {
    id,
    name: 'Default',
    initials: 'D',
    color: '#197a7a',
    locked: false,
    isActive: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export const defaultProfile = makeProfile({
  id: 'p1',
  name: 'Default',
  initials: 'D',
  isActive: true,
})

export const alexProfile = makeProfile({
  id: 'p2',
  name: 'Alex',
  initials: 'A',
  color: '#e11d48',
  createdAt: '2026-01-02T00:00:00.000Z',
})

export const lockedProfile = makeProfile({
  id: 'p3',
  name: 'Sam',
  initials: 'S',
  color: '#7c3aed',
  locked: true,
  createdAt: '2026-01-03T00:00:00.000Z',
})
