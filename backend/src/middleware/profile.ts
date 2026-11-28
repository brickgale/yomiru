import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../index'

export type ProfileRequest = Request & { profileId: string }

export async function getStoredActiveProfileId(): Promise<string | null> {
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } })
  if (settings?.activeProfileId) {
    const current = await prisma.profile.findUnique({
      where: { id: settings.activeProfileId },
    })
    if (current) {
      return current.id
    }
  }

  const first = await prisma.profile.findFirst({ orderBy: { createdAt: 'asc' } })
  return first?.id ?? null
}

export async function setStoredActiveProfileId(id: string): Promise<void> {
  await prisma.appSettings.upsert({
    where: { id: 1 },
    update: { activeProfileId: id },
    create: { id: 1, activeProfileId: id },
  })
}

export async function resolveProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const headerId = req.header('X-Profile-Id')?.trim()
    if (headerId) {
      const profile = await prisma.profile.findUnique({ where: { id: headerId } })
      if (!profile) {
        return res.status(404).json({ error: 'Profile not found' })
      }
      ;(req as ProfileRequest).profileId = profile.id
      return next()
    }

    const activeId = await getStoredActiveProfileId()
    if (!activeId) {
      return res.status(500).json({ error: 'No profile is available' })
    }

    ;(req as ProfileRequest).profileId = activeId
    next()
  } catch (error) {
    res.status(500).json({ error: 'Failed to resolve profile' })
  }
}

export function getProfileId(req: Request): string {
  return (req as ProfileRequest).profileId
}
