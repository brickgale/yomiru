/** Palette shown on the Add / Edit profile screen. */
export const PROFILE_COLORS = [
  '#197a7a',
  '#e11d48',
  '#7c3aed',
  '#f59e0b',
  '#2563eb',
  '#16a34a',
] as const

export const DEFAULT_PROFILE_COLOR = PROFILE_COLORS[0]

export const PROFILE_NAME_MAX_LENGTH = 32

export const PROFILE_PICKED_SESSION_KEY = 'yomiru.profile-picked'

/** Mirror of the backend initials helper so the edit preview stays in sync. */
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

export function isSafeRedirect(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !path.startsWith('/who')
  )
}

export type ConfirmPinAction = 'delete' | 'unlock' | 'change-pin'

export function sortProfilesByCreatedAt<T extends { createdAt: string; id: string }>(
  profiles: T[]
): T[] {
  return [...profiles].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime()
    const timeB = new Date(b.createdAt).getTime()
    if (timeA !== timeB) return timeA - timeB
    return a.id.localeCompare(b.id)
  })
}
