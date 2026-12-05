import { Router } from 'express'
import { prisma } from '../index'
import { promises as fs } from 'fs'
import path from 'path'
import { getProfileId, resolveProfile } from '../middleware/profile'

const router = Router()

router.use(resolveProfile)

// Simple in-memory cache for chapter/page counts per manga
interface MangaCountsCache {
  chapters: string[]
  pageCounts: Record<string, number>
  cachedAt: number
}
const mangaCountsCache = new Map<string, MangaCountsCache>()
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

async function getMangaCounts(mangaId: string, mangaPath: string): Promise<MangaCountsCache> {
  const cached = mangaCountsCache.get(mangaId)
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached
  }

  const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp']
  const entries = await fs.readdir(mangaPath, { withFileTypes: true })
  const chapters = entries
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  const pageCounts: Record<string, number> = {}
  await Promise.all(
    chapters.map(async ch => {
      const chapterPath = path.join(mangaPath, ch)
      const pageEntries = await fs.readdir(chapterPath, { withFileTypes: true })
      pageCounts[ch] = pageEntries.filter(
        e => e.isFile() && imageExtensions.includes(path.extname(e.name).toLowerCase())
      ).length
    })
  )

  const result: MangaCountsCache = { chapters, pageCounts, cachedAt: Date.now() }
  mangaCountsCache.set(mangaId, result)
  return result
}

function clampPercent(value: number): number {
  return Math.min(Math.max(value, 0), 100)
}

/**
 * @swagger
 * /progress/manga/{mangaId}:
 *   get:
 *     summary: Get reading progress for a manga
 *     tags: [Progress]
 *     parameters:
 *       - in: path
 *         name: mangaId
 *         required: true
 *         schema:
 *           type: string
 *         description: Manga ID
 *     responses:
 *       200:
 *         description: Reading progress for the manga
 *       500:
 *         description: Server error
 */
router.get('/manga/:mangaId', async (req, res) => {
  try {
    const profileId = getProfileId(req)
    const progress = await prisma.readingProgress.findUnique({
      where: {
        profileId_mangaId: {
          profileId,
          mangaId: req.params.mangaId,
        },
      },
    })

    if (!progress) {
      return res.json(null)
    }

    // overallProgress: series-wide, based on farthest chapter (manga info page)
    // chapterProgress: last-read page / pages in that chapter (sidebar)
    let overallProgress = 0
    let chapterProgress: number | null = null
    let chapterPageCount = 0
    let chapterPageNumber = 0

    try {
      const manga = await prisma.manga.findUnique({
        where: { id: req.params.mangaId },
      })

      if (manga) {
        const { chapters, pageCounts } = await getMangaCounts(req.params.mangaId, manga.path)

        if (chapters.length > 0) {
          const farthestChapterIndex = chapters.findIndex(ch => ch === progress.farthestChapterPath)

          if (farthestChapterIndex !== -1) {
            const farthestPageCount = pageCounts[progress.farthestChapterPath] ?? 0

            if (farthestPageCount > 0) {
              const completedChapters = farthestChapterIndex
              const farthestChapterProgress = (progress.farthestPageNumber + 1) / farthestPageCount
              const totalProgress = (completedChapters + farthestChapterProgress) / chapters.length
              overallProgress = clampPercent(totalProgress * 100)
            }
          }

          const lastChapterPageCount = pageCounts[progress.lastChapterPath] ?? 0
          if (chapters.includes(progress.lastChapterPath) && lastChapterPageCount > 0) {
            const currentPage = Math.min(
              Math.max(progress.lastPageNumber + 1, 0),
              lastChapterPageCount
            )
            chapterPageCount = lastChapterPageCount
            chapterPageNumber = currentPage
            chapterProgress = clampPercent((currentPage / lastChapterPageCount) * 100)
          }
        }
      }
    } catch (error) {
      console.error('Failed to calculate overall progress:', error)
      // If calculation fails, keep defaults and continue
    }

    res.json({
      ...progress,
      overallProgress,
      chapterProgress,
      chapterPageCount,
      chapterPageNumber,
    })
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch progress' })
  }
})

/**
 * @swagger
 * /progress:
 *   post:
 *     summary: Update or create reading progress
 *     tags: [Progress]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - mangaId
 *               - chapterPath
 *               - pageNumber
 *             properties:
 *               mangaId:
 *                 type: string
 *               chapterPath:
 *                 type: string
 *               pageNumber:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Progress updated/created
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Server error
 */
router.post('/', async (req, res) => {
  const { mangaId, chapterPath, pageNumber } = req.body

  if (!mangaId || !chapterPath || pageNumber === undefined) {
    return res.status(400).json({ error: 'Missing required fields' })
  }

  try {
    const profileId = getProfileId(req)
    const progressKey = { profileId_mangaId: { profileId, mangaId } }

    const existingProgress = await prisma.readingProgress.findUnique({
      where: progressKey,
    })

    let farthestChapterPath = chapterPath
    let farthestPageNumber = pageNumber

    // Compare and update farthest progress if current is further
    if (existingProgress) {
      // Use localeCompare with numeric: true for proper numeric comparison
      // This correctly handles "Chapter 100" > "Chapter 99", etc.
      const chapterComparison = chapterPath.localeCompare(
        existingProgress.farthestChapterPath,
        undefined,
        { numeric: true, sensitivity: 'base' }
      )

      const isFarther =
        chapterComparison > 0 ||
        (chapterComparison === 0 && pageNumber > existingProgress.farthestPageNumber)

      if (isFarther) {
        farthestChapterPath = chapterPath
        farthestPageNumber = pageNumber
      } else {
        farthestChapterPath = existingProgress.farthestChapterPath
        farthestPageNumber = existingProgress.farthestPageNumber
      }
    }

    const progress = await prisma.readingProgress.upsert({
      where: progressKey,
      update: {
        lastChapterPath: chapterPath,
        lastPageNumber: pageNumber,
        farthestChapterPath,
        farthestPageNumber,
      },
      create: {
        profileId,
        mangaId,
        lastChapterPath: chapterPath,
        lastPageNumber: pageNumber,
        farthestChapterPath: chapterPath,
        farthestPageNumber: pageNumber,
      },
    })

    res.json(progress)
  } catch (error) {
    res.status(500).json({ error: 'Failed to update progress' })
  }
})

export default router
