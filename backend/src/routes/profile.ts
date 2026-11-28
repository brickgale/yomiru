import { Router } from 'express'
import { prisma } from '../index'
import { hashPin, isValidPin, verifyPin } from '../utils/pin'
import {
  MAX_PROFILES,
  normalizeColor,
  normalizeInitials,
  normalizeName,
  toPublicProfile,
  sortProfilesByCreatedAt,
} from '../utils/profile'
import { getStoredActiveProfileId, setStoredActiveProfileId } from '../middleware/profile'

const router = Router()

/**
 * @swagger
 * /profiles:
 *   get:
 *     summary: List profiles on this device
 *     tags: [Profiles]
 *     responses:
 *       200:
 *         description: Profiles and the active profile id
 *       500:
 *         description: Server error
 */
router.get('/', async (req, res) => {
  try {
    const [profiles, activeProfileId] = await Promise.all([
      prisma.profile.findMany(),
      getStoredActiveProfileId(),
    ])
    res.json({
      profiles: sortProfilesByCreatedAt(profiles).map(profile =>
        toPublicProfile(profile, activeProfileId)
      ),
      activeProfileId,
    })
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch profiles' })
  }
})

/**
 * @swagger
 * /profiles/active:
 *   get:
 *     summary: Get the active profile
 *     tags: [Profiles]
 *     responses:
 *       200:
 *         description: The active profile
 *       404:
 *         description: No active profile
 *       500:
 *         description: Server error
 */
router.get('/active', async (req, res) => {
  try {
    const activeProfileId = await getStoredActiveProfileId()
    if (!activeProfileId) {
      return res.status(404).json({ error: 'No active profile' })
    }
    const profile = await prisma.profile.findUnique({ where: { id: activeProfileId } })
    if (!profile) {
      return res.status(404).json({ error: 'No active profile' })
    }
    res.json(toPublicProfile(profile, activeProfileId))
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch active profile' })
  }
})

/**
 * @swagger
 * /profiles:
 *   post:
 *     summary: Create a profile (maximum 5)
 *     tags: [Profiles]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:
 *                 type: string
 *               initials:
 *                 type: string
 *               color:
 *                 type: string
 *               pin:
 *                 type: string
 *                 description: Optional 4-6 digit PIN
 *     responses:
 *       201:
 *         description: Profile created
 *       400:
 *         description: Invalid input or profile limit reached
 *       500:
 *         description: Server error
 */
router.post('/', async (req, res) => {
  const name = normalizeName(req.body?.name)
  if (!name) {
    return res.status(400).json({ error: 'Name is required and must be 1-32 characters' })
  }

  const color = normalizeColor(req.body?.color)
  if (!color) {
    return res.status(400).json({ error: 'Color must be a 6-digit hex value, e.g. #197a7a' })
  }

  const pin = req.body?.pin
  if (pin !== undefined && pin !== null && pin !== '' && !isValidPin(pin)) {
    return res.status(400).json({ error: 'PIN must be 4-6 digits' })
  }

  try {
    const count = await prisma.profile.count()
    if (count >= MAX_PROFILES) {
      return res.status(400).json({ error: `A maximum of ${MAX_PROFILES} profiles is allowed` })
    }

    const profile = await prisma.profile.create({
      data: {
        name,
        initials: normalizeInitials(req.body?.initials, name),
        color,
        pinHash: isValidPin(pin) ? await hashPin(pin) : null,
      },
    })

    const activeProfileId = await getStoredActiveProfileId()
    res.status(201).json(toPublicProfile(profile, activeProfileId))
  } catch (error) {
    res.status(500).json({ error: 'Failed to create profile' })
  }
})

/**
 * @swagger
 * /profiles/{id}:
 *   patch:
 *     summary: Update a profile name, initials, or color
 *     tags: [Profiles]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Profile updated
 *       400:
 *         description: Invalid input
 *       404:
 *         description: Profile not found
 *       500:
 *         description: Server error
 */
router.patch('/:id', async (req, res) => {
  try {
    const existing = await prisma.profile.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    const data: { name?: string; initials?: string; color?: string } = {}

    if (req.body?.name !== undefined) {
      const name = normalizeName(req.body.name)
      if (!name) {
        return res.status(400).json({ error: 'Name must be 1-32 characters' })
      }
      data.name = name
    }

    if (req.body?.color !== undefined) {
      const color = normalizeColor(req.body.color)
      if (!color) {
        return res.status(400).json({ error: 'Color must be a 6-digit hex value, e.g. #197a7a' })
      }
      data.color = color
    }

    if (req.body?.initials !== undefined) {
      data.initials = normalizeInitials(req.body.initials, data.name ?? existing.name)
    }

    const profile = await prisma.profile.update({
      where: { id: existing.id },
      data,
    })
    const activeProfileId = await getStoredActiveProfileId()
    res.json(toPublicProfile(profile, activeProfileId))
  } catch (error) {
    res.status(500).json({ error: 'Failed to update profile' })
  }
})

/**
 * @swagger
 * /profiles/{id}:
 *   delete:
 *     summary: Delete a profile
 *     tags: [Profiles]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               pin:
 *                 type: string
 *                 description: Required when the profile is PIN-locked
 *     responses:
 *       200:
 *         description: Profile deleted
 *       400:
 *         description: Cannot delete the last profile
 *       401:
 *         description: PIN required or invalid
 *       404:
 *         description: Profile not found
 *       500:
 *         description: Server error
 */
router.delete('/:id', async (req, res) => {
  try {
    const existing = await prisma.profile.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    const count = await prisma.profile.count()
    if (count <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last profile' })
    }

    if (existing.pinHash) {
      const pin = req.body?.pin
      if (!isValidPin(pin) || !(await verifyPin(pin, existing.pinHash))) {
        return res.status(401).json({ error: 'PIN required to delete a locked profile' })
      }
    }

    const wasActive = (await getStoredActiveProfileId()) === existing.id
    await prisma.profile.delete({ where: { id: existing.id } })

    if (wasActive) {
      const remaining = sortProfilesByCreatedAt(await prisma.profile.findMany())
      const next = remaining[0]
      if (next) {
        await setStoredActiveProfileId(next.id)
      }
    }

    res.json({ success: true })
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete profile' })
  }
})

/**
 * @swagger
 * /profiles/{id}/pin:
 *   post:
 *     summary: Set or change a profile PIN
 *     tags: [Profiles]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pin]
 *             properties:
 *               pin:
 *                 type: string
 *               currentPin:
 *                 type: string
 *                 description: Required when a PIN is already set
 *     responses:
 *       200:
 *         description: PIN set
 *       400:
 *         description: Invalid PIN
 *       401:
 *         description: Current PIN required or invalid
 *       404:
 *         description: Profile not found
 */
router.post('/:id/pin', async (req, res) => {
  try {
    const existing = await prisma.profile.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    if (!isValidPin(req.body?.pin)) {
      return res.status(400).json({ error: 'PIN must be 4-6 digits' })
    }

    if (existing.pinHash) {
      if (
        !isValidPin(req.body?.currentPin) ||
        !(await verifyPin(req.body.currentPin, existing.pinHash))
      ) {
        return res.status(401).json({ error: 'Current PIN is required to change the PIN' })
      }
    }

    const profile = await prisma.profile.update({
      where: { id: existing.id },
      data: { pinHash: await hashPin(req.body.pin) },
    })
    const activeProfileId = await getStoredActiveProfileId()
    res.json(toPublicProfile(profile, activeProfileId))
  } catch (error) {
    res.status(500).json({ error: 'Failed to set PIN' })
  }
})

/**
 * @swagger
 * /profiles/{id}/pin:
 *   delete:
 *     summary: Remove a profile PIN
 *     tags: [Profiles]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pin]
 *             properties:
 *               pin:
 *                 type: string
 *     responses:
 *       200:
 *         description: PIN removed
 *       401:
 *         description: PIN required or invalid
 *       404:
 *         description: Profile not found
 */
router.delete('/:id/pin', async (req, res) => {
  try {
    const existing = await prisma.profile.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    if (!existing.pinHash) {
      const activeProfileId = await getStoredActiveProfileId()
      return res.json(toPublicProfile(existing, activeProfileId))
    }

    if (!isValidPin(req.body?.pin) || !(await verifyPin(req.body.pin, existing.pinHash))) {
      return res.status(401).json({ error: 'PIN required to remove the lock' })
    }

    const profile = await prisma.profile.update({
      where: { id: existing.id },
      data: { pinHash: null },
    })
    const activeProfileId = await getStoredActiveProfileId()
    res.json(toPublicProfile(profile, activeProfileId))
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove PIN' })
  }
})

/**
 * @swagger
 * /profiles/{id}/verify-pin:
 *   post:
 *     summary: Check a profile PIN (no lockout)
 *     tags: [Profiles]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [pin]
 *             properties:
 *               pin:
 *                 type: string
 *     responses:
 *       200:
 *         description: Whether the PIN matched
 *       404:
 *         description: Profile not found
 */
router.post('/:id/verify-pin', async (req, res) => {
  try {
    const existing = await prisma.profile.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    if (!existing.pinHash) {
      return res.json({ valid: true })
    }

    if (!isValidPin(req.body?.pin)) {
      return res.json({ valid: false })
    }

    res.json({ valid: await verifyPin(req.body.pin, existing.pinHash) })
  } catch (error) {
    res.status(500).json({ error: 'Failed to verify PIN' })
  }
})

/**
 * @swagger
 * /profiles/{id}/activate:
 *   post:
 *     summary: Switch the active profile
 *     tags: [Profiles]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               pin:
 *                 type: string
 *                 description: Required when the profile is PIN-locked
 *     responses:
 *       200:
 *         description: Profile activated
 *       401:
 *         description: PIN required or invalid
 *       404:
 *         description: Profile not found
 */
router.post('/:id/activate', async (req, res) => {
  try {
    const existing = await prisma.profile.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return res.status(404).json({ error: 'Profile not found' })
    }

    if (existing.pinHash) {
      if (!isValidPin(req.body?.pin) || !(await verifyPin(req.body.pin, existing.pinHash))) {
        return res.status(401).json({ error: 'PIN required', locked: true })
      }
    }

    await setStoredActiveProfileId(existing.id)
    res.json(toPublicProfile(existing, existing.id))
  } catch (error) {
    res.status(500).json({ error: 'Failed to activate profile' })
  }
})

export default router
