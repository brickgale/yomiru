import express from 'express'
import cors from 'cors'
import { PrismaClient } from '@prisma/client'
import { apiReference } from '@scalar/express-api-reference'
import swaggerJSDoc from 'swagger-jsdoc'
import mangaRoutes from './routes/manga'
import historyRoutes from './routes/history'
import bookmarkRoutes from './routes/bookmark'
import progressRoutes from './routes/progress'
import settingsRoutes from './routes/settings'
import profileRoutes from './routes/profile'
import path from 'path'
import { readFileSync } from 'fs'
import { APP_CONFIG } from './constants/app'

export const app = express()
const PORT = parseInt(process.env.PORT || '3000', 10)

// Read version from package.json files
const backendPackageJson = JSON.parse(
  readFileSync(path.join(__dirname, '..', 'package.json'), 'utf-8')
)
const VERSION = backendPackageJson.version || '1.0.0'

// Validate frontend/backend version sync
try {
  const frontendPackageJson = JSON.parse(
    readFileSync(path.join(__dirname, '..', '..', 'frontend', 'package.json'), 'utf-8')
  )
  const frontendVersion = frontendPackageJson.version || '1.0.0'

  if (VERSION !== frontendVersion) {
    console.warn('⚠️  VERSION MISMATCH DETECTED!')
    console.warn(`   Backend:  v${VERSION}`)
    console.warn(`   Frontend: v${frontendVersion}`)
    console.warn('   Please sync versions in both package.json files')
  }
} catch (error) {
  console.warn('⚠️  Could not validate frontend version')
}

export const prisma = new PrismaClient()

const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: `${APP_CONFIG.name} API`,
      version: VERSION,
      description: `API documentation for the ${APP_CONFIG.name} application`,
    },
    servers: [
      {
        url: '/api',
        description: 'Local development server',
      },
    ],
  },
  apis: [path.join(__dirname, 'routes', '*.{ts,js}')], // Path to the API route files (works in src and dist)
}

const swaggerSpec = swaggerJSDoc(swaggerOptions)

if (process.env.NODE_ENV !== 'production') {
  app.use(
    '/api/docs',
    apiReference({
      spec: {
        content: swaggerSpec,
      },
    })
  )
}

// Middleware
app.use(cors())
app.use(express.json())

// Routes
app.use('/api/manga', mangaRoutes)
app.use('/api/history', historyRoutes)
app.use('/api/bookmarks', bookmarkRoutes)
app.use('/api/progress', progressRoutes)
app.use('/api/settings', settingsRoutes)
app.use('/api/profiles', profileRoutes)

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' })
})

// Version endpoint
app.get('/api/version', (req, res) => {
  res.json({ version: VERSION })
})

// Config endpoint
app.get('/api/config', (req, res) => {
  res.json({
    mangaStoragePath: process.env.MANGA_STORAGE_PATH || '/manga',
  })
})

// Serve static files from frontend build.
// Keep the service worker and web manifest uncached so clients pick up updates.
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist')
app.use(
  express.static(frontendDist, {
    setHeaders(res, filePath) {
      const filename = path.basename(filePath)
      if (
        filename === 'sw.js' ||
        filename === 'registerSW.js' ||
        filename.endsWith('.webmanifest')
      ) {
        res.setHeader('Cache-Control', 'no-cache')
      }
      if (filename.endsWith('.webmanifest')) {
        res.setHeader('Content-Type', 'application/manifest+json')
      }
    },
  })
)

// Catch-all route for SPA - serve index.html for all non-API routes
app.use((req, res) => {
  res.sendFile(path.join(frontendDist, 'index.html'))
})

// Start server (skipped when the API test suite imports the app)
if (process.env.VITEST !== 'true' && process.env.NODE_ENV !== 'test') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`)
  })
}

// Graceful shutdown
process.on('SIGINT', async () => {
  await prisma.$disconnect()
  process.exit(0)
})
