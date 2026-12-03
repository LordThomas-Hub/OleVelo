import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cookieParser from 'cookie-parser'
import express from 'express'
import multer from 'multer'
import { createStore } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const dataDir = path.join(rootDir, 'data')
const dbPath = path.join(dataDir, 'db.json')

function loadEnv() {
  const envPath = path.join(rootDir, '.env')
  if (!fs.existsSync(envPath)) return
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim()
    const value = line.slice(eq + 1).trim()
    if (key && process.env[key] == null) process.env[key] = value
  }
}

loadEnv()

const PORT = Number(process.env.PORT || 3001)
const APP_PASSWORD = process.env.APP_PASSWORD || 'velolager'
const APP_SECRET = process.env.APP_SECRET || 'skift-denne-hemmelighed'

const store = createStore({
  dataDir,
  dbPath,
  databaseUrl: process.env.DATABASE_URL,
})

function sessionToken() {
  return crypto.createHmac('sha256', APP_SECRET).update(APP_PASSWORD).digest('hex')
}

function id() {
  return crypto.randomUUID()
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new Error('Kun billeder er tilladt'))
      return
    }
    cb(null, true)
  },
})

const app = express()
app.use(express.json({ limit: '2mb' }))
app.use(cookieParser())
app.use('/uploads', express.static(store.uploadDir))

function requireAuth(req, res, next) {
  if (req.cookies.velo_session === sessionToken()) {
    next()
    return
  }
  res.status(401).json({ error: 'Ikke logget ind' })
}

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

app.get('/api/me', (req, res) => {
  res.json({ ok: req.cookies.velo_session === sessionToken() })
})

app.post('/api/login', (req, res) => {
  const password = String(req.body?.password || '')
  if (password !== APP_PASSWORD) {
    res.status(401).json({ error: 'Forkert adgangskode' })
    return
  }
  res.cookie('velo_session', sessionToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 * 180,
  })
  res.json({ ok: true })
})

app.post('/api/logout', (req, res) => {
  res.clearCookie('velo_session')
  res.json({ ok: true })
})

app.get(
  '/api/data',
  requireAuth,
  asyncRoute(async (_req, res) => {
    res.json(await store.readDb())
  }),
)

app.post(
  '/api/categories',
  requireAuth,
  asyncRoute(async (req, res) => {
    const name = String(req.body?.name || '').trim()
    if (!name) {
      res.status(400).json({ error: 'Navn mangler' })
      return
    }
    const db = await store.readDb()
    const category = { id: id(), name, subcategories: [] }
    db.categories.push(category)
    await store.writeDb(db)
    res.json(category)
  }),
)

app.patch(
  '/api/categories/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const db = await store.readDb()
    const category = db.categories.find((c) => c.id === req.params.id)
    if (!category) {
      res.status(404).json({ error: 'Kategori findes ikke' })
      return
    }
    const name = String(req.body?.name || '').trim()
    if (!name) {
      res.status(400).json({ error: 'Navn mangler' })
      return
    }
    category.name = name
    await store.writeDb(db)
    res.json(category)
  }),
)

app.delete(
  '/api/categories/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const db = await store.readDb()
    const category = db.categories.find((c) => c.id === req.params.id)
    if (!category) {
      res.status(404).json({ error: 'Kategori findes ikke' })
      return
    }
    const subIds = new Set(category.subcategories.map((s) => s.id))
    const removedItems = db.items.filter((item) => subIds.has(item.subcategoryId))
    for (const item of removedItems) store.deleteImageRef(item.image)
    db.items = db.items.filter((item) => !subIds.has(item.subcategoryId))
    db.categories = db.categories.filter((c) => c.id !== req.params.id)
    await store.writeDb(db)
    res.json({ ok: true })
  }),
)

app.post(
  '/api/categories/:id/subcategories',
  requireAuth,
  asyncRoute(async (req, res) => {
    const name = String(req.body?.name || '').trim()
    if (!name) {
      res.status(400).json({ error: 'Navn mangler' })
      return
    }
    const db = await store.readDb()
    const category = db.categories.find((c) => c.id === req.params.id)
    if (!category) {
      res.status(404).json({ error: 'Kategori findes ikke' })
      return
    }
    const subcategory = { id: id(), name }
    category.subcategories.push(subcategory)
    await store.writeDb(db)
    res.json(subcategory)
  }),
)

app.patch(
  '/api/subcategories/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const db = await store.readDb()
    const found = findSubcategory(db, req.params.id)
    if (!found) {
      res.status(404).json({ error: 'Underkategori findes ikke' })
      return
    }
    const name = String(req.body?.name || '').trim()
    if (!name) {
      res.status(400).json({ error: 'Navn mangler' })
      return
    }
    found.subcategory.name = name
    await store.writeDb(db)
    res.json(found.subcategory)
  }),
)

app.delete(
  '/api/subcategories/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const db = await store.readDb()
    const found = findSubcategory(db, req.params.id)
    if (!found) {
      res.status(404).json({ error: 'Underkategori findes ikke' })
      return
    }
    const removedItems = db.items.filter((item) => item.subcategoryId === req.params.id)
    for (const item of removedItems) store.deleteImageRef(item.image)
    db.items = db.items.filter((item) => item.subcategoryId !== req.params.id)
    found.category.subcategories = found.category.subcategories.filter((s) => s.id !== req.params.id)
    await store.writeDb(db)
    res.json({ ok: true })
  }),
)

app.post(
  '/api/items',
  requireAuth,
  upload.single('image'),
  asyncRoute(async (req, res) => {
    const subcategoryId = String(req.body?.subcategoryId || '')
    const name = String(req.body?.name || '').trim()
    const price = Number(req.body?.price)
    const quantity = Number(req.body?.quantity)
    const db = await store.readDb()
    if (!findSubcategory(db, subcategoryId)) {
      res.status(400).json({ error: 'Vælg en underkategori' })
      return
    }
    if (!name) {
      res.status(400).json({ error: 'Navn mangler' })
      return
    }
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Ugyldig pris' })
      return
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      res.status(400).json({ error: 'Ugyldigt antal' })
      return
    }
    const item = {
      id: id(),
      subcategoryId,
      name,
      price,
      quantity,
      image: store.saveUpload(req.file),
      createdAt: new Date().toISOString(),
    }
    db.items.push(item)
    await store.writeDb(db)
    res.json(item)
  }),
)

app.patch(
  '/api/items/:id',
  requireAuth,
  upload.single('image'),
  asyncRoute(async (req, res) => {
    const db = await store.readDb()
    const item = db.items.find((entry) => entry.id === req.params.id)
    if (!item) {
      res.status(404).json({ error: 'Annonce findes ikke' })
      return
    }
    if (req.body?.name != null) {
      const name = String(req.body.name).trim()
      if (!name) {
        res.status(400).json({ error: 'Navn mangler' })
        return
      }
      item.name = name
    }
    if (req.body?.price != null && req.body.price !== '') {
      const price = Number(req.body.price)
      if (!Number.isFinite(price) || price < 0) {
        res.status(400).json({ error: 'Ugyldig pris' })
        return
      }
      item.price = price
    }
    if (req.body?.quantity != null && req.body.quantity !== '') {
      const quantity = Number(req.body.quantity)
      if (!Number.isInteger(quantity) || quantity < 0) {
        res.status(400).json({ error: 'Ugyldigt antal' })
        return
      }
      item.quantity = quantity
    }
    if (req.file) {
      store.deleteImageRef(item.image)
      item.image = store.saveUpload(req.file)
    }
    await store.writeDb(db)
    res.json(item)
  }),
)

app.delete(
  '/api/items/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const db = await store.readDb()
    const item = db.items.find((entry) => entry.id === req.params.id)
    if (!item) {
      res.status(404).json({ error: 'Annonce findes ikke' })
      return
    }
    store.deleteImageRef(item.image)
    db.items = db.items.filter((entry) => entry.id !== req.params.id)
    await store.writeDb(db)
    res.json({ ok: true })
  }),
)

function findSubcategory(db, subcategoryId) {
  for (const category of db.categories) {
    const subcategory = category.subcategories.find((s) => s.id === subcategoryId)
    if (subcategory) return { category, subcategory }
  }
  return null
}

const distDir = path.join(rootDir, 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get(/^(?!\/api\/|\/uploads\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || 'Noget gik galt' })
})

await store.ensureCloudTable()
app.listen(PORT, '0.0.0.0', () => {
  const mode = store.cloud ? 'sky (database)' : 'lokal mappe'
  console.log(`Velo-lager kører på port ${PORT} – lagring: ${mode}`)
})