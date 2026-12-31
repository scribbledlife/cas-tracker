// Usage: npm run backup -- "E:\\cas-backups"   (default: ./backups)
import { cpSync, existsSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const running = await new Promise((done) => {
  const s = net.connect(3000, '127.0.0.1')
  s.on('connect', () => { s.destroy(); done(true) }).on('error', () => done(false))
})
if (running) {
  console.error('The app is running (port 3000 is in use). Stop it first: copying a live database can give a broken backup.')
  process.exit(1)
}

const src = path.resolve(process.env.CAS_DATA_DIR || 'data')
if (!existsSync(src)) {
  console.error(`Nothing to back up: ${src} does not exist.`)
  process.exit(1)
}
const dest = path.join(path.resolve(process.argv[2] ?? 'backups'), new Date().toISOString().slice(0, 19).replace(/:/g, '-'))
cpSync(src, dest, { recursive: true, errorOnExist: true, force: false })
console.log(`Backed up to ${dest}`)
