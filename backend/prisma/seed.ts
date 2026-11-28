import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const DEFAULT_PROFILE_ID = '00000000-0000-4000-8000-000000000001'

async function main() {
  console.log('Seeding database...')

  // Seed AppSettings - ensure only one row exists
  const existingSettings = await prisma.appSettings.findUnique({
    where: { id: 1 },
  })

  if (!existingSettings) {
    await prisma.appSettings.create({
      data: {
        id: 1,
        // All other fields will use their default values
      },
    })
    console.log('✓ Created default app settings')
  } else {
    console.log('✓ App settings already exist')
  }

  // Ensure a default profile exists for existing libraries (issue #3)
  let defaultProfile = await prisma.profile.findUnique({
    where: { id: DEFAULT_PROFILE_ID },
  })
  if (!defaultProfile) {
    defaultProfile = await prisma.profile.findFirst({ orderBy: { createdAt: 'asc' } })
  }
  if (!defaultProfile) {
    defaultProfile = await prisma.profile.create({
      data: {
        id: DEFAULT_PROFILE_ID,
        name: 'Default',
        initials: 'D',
        color: '#197a7a',
      },
    })
    console.log('✓ Created default profile')
  } else {
    console.log('✓ Profile already exists')
  }

  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } })
  if (settings && !settings.activeProfileId) {
    await prisma.appSettings.update({
      where: { id: 1 },
      data: { activeProfileId: defaultProfile.id },
    })
    console.log('✓ Set active profile')
  }

  console.log('Seeding completed!')
}

main()
  .catch(e => {
    console.error('Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
