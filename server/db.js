import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export function emptyDb() {
  return { categories: [], items: [] }
}

export function createStore({ dataDir, dbPath, databaseUrl }) {
  const uploadDir = path.join(dataDir, 'uploads')
  fs.mkdirSync(uploadDir, { recursive: true })

  const cloud = Boolean(databaseUrl)
  let pool = null

  async function ensureCloudTable() {
    if (!cloud) return
    const { default: pg } = await import('pg')
    pool = new pg.Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('localhost') ? false : { rejectUnauthorized: false },
    })
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_store (
        id int PRIMARY KEY,
        data jsonb NOT NULL
      )
    `)
    await pool.query(`
      INSERT INTO app_store (id, data)
      VALUES (1, $1::jsonb)
      ON CONFLICT (id) DO NOTHING
    `, [JSON.stringify(emptyDb())])
  }

  async function readDb() {
    if (cloud) {
      const result = await pool.query('SELECT data FROM app_store WHERE id = 1')
      const data = result.rows[0]?.data
      return { ...emptyDb(), ...(typeof data === 'object' ? data : {}) }
    }
    if (!fs.existsSync(dbPath)) return emptyDb()
    try {
      return { ...emptyDb(), ...JSON.parse(fs.readFileSync(dbPath, 'utf8')) }
    } catch {
      return emptyDb()
    }
  }

  async function writeDb(db) {
    if (cloud) {
      await pool.query('UPDATE app_store SET data = $1::jsonb WHERE id = 1', [JSON.stringify(db)])
      return
    }
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8')
  }

  function fileRef(value) {
    return value && !value.startsWith('data:') ? value : null
  }

  function deleteImageRef(value) {
    const filename = fileRef(value)
    if (!filename) return
    const filePath = path.join(uploadDir, path.basename(filename))
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
  }

  function saveUpload(file) {
    if (!file) return null
    if (cloud) {
      const base64 = file.buffer.toString('base64')
      const mime = file.mimetype || 'image/jpeg'
      return `data:${mime};base64,${base64}`
    }
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
    const filename = `${crypto.randomUUID()}${ext}`
    const filePath = path.join(uploadDir, filename)
    fs.writeFileSync(filePath, file.buffer)
    return filename
  }

  return {
    cloud,
    uploadDir,
    ensureCloudTable,
    readDb,
    writeDb,
    deleteImageRef,
    saveUpload,
  }
}