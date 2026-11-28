import type { Profile } from '@prisma/client'

export const MAX_PROFILES = 5
export const DEFAULT_PROFILE_COLOR = '#197a7a'
const COLOR_PATTERN = /^#([0-9a-fA-F]{6})$/
const NAME_MAX_LENGTH = 32

export type PublicProfile = {
  id: string
  name: string
  initials: string
  color: string
  locked: boolean
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) {
    return '?'
  }
  if (parts.length === 1) {
    const word = parts[0]
    return word.length <= 2 ? word.toUpperCase() : word[0].toUpperCase()
  }
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function normalizeName(name: unknown): string | null {
  if (typeof name !== 'string') {
    return null
  }
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > NAME_MAX_LENGTH) {
    return null
  }
  return trimmed
}

export function normalizeColor(color: unknown): string | null {
  if (color === undefined || color === null || color === '') {
    return DEFAULT_PROFILE_COLOR
  }
  if (typeof color !== 'string' || !COLOR_PATTERN.test(color)) {
    return null
  }
  return color.toLowerCase()
}

export function normalizeInitials(initials: unknown, name: string): string {
  if (typeof initials === 'string') {
    const trimmed = initials.trim()
    if (trimmed.length >= 1 && trimmed.length <= 2) {
      return trimmed
    }
  }
  return initialsFromName(name)
}

export function toPublicProfile(profile: Profile, activeProfileId: string | null): PublicProfile {
  return {
    id: profile.id,
    name: profile.name,
    initials: profile.initials,
    color: profile.color,
    locked: Boolean(profile.pinHash),
    isActive: profile.id === activeProfileId,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  }
}

export function sortProfilesByCreatedAt<T extends { createdAt: Date; id: string }>(
  profiles: T[]
): T[] {
  return [...profiles].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime()
    const timeB = new Date(b.createdAt).getTime()
    if (timeA !== timeB) return timeA - timeB
    return a.id.localeCompare(b.id)
  })
}
