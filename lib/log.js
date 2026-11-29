import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { logDir } from './paths.js'
import { nowIso } from './util.js'

const MAX_RING = 400
const MAX_FILE_BYTES = 2 * 1024 * 1024

/**
 * Small in-memory ring buffer mirrored to a rotating file. Credentials never
 * reach this logger; callers pass already-safe text.
 */
export class Logger {
  constructor() {
    this.entries = []
    this.file = join(logDir(), 'douyin-message.log')
  }

  ensure() {
    mkdirSync(logDir(), { recursive: true })
  }

  push(level, message, detail) {
    const entry = {
      at: nowIso(),
      level,
      message: String(message ?? '').slice(0, 2000),
      ...(detail === undefined ? {} : { detail: String(detail).slice(0, 4000) }),
    }
    this.entries.push(entry)
    if (this.entries.length > MAX_RING) this.entries.splice(0, this.entries.length - MAX_RING)
    try {
      this.ensure()
      if (existsSync(this.file) && statSync(this.file).size > MAX_FILE_BYTES) {
        renameSync(this.file, `${this.file}.1`)
      }
      const suffix = entry.detail === undefined ? '' : ` | ${entry.detail}`
      appendFileSync(this.file, `[${entry.at}] ${level.toUpperCase()} ${entry.message}${suffix}\n`, 'utf8')
    } catch {
      // Logging must never break the plugin.
    }
    return entry
  }

  info(message, detail) {
    return this.push('info', message, detail)
  }

  warn(message, detail) {
    return this.push('warn', message, detail)
  }

  error(message, detail) {
    return this.push('error', message, detail)
  }

  recent(limit = 100) {
    return this.entries.slice(-limit)
  }
}
