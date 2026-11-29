import { homedir } from 'node:os'
import { join } from 'node:path'

/** DSH home directory on every platform (Windows, Debian container, macOS). */
export function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv
  return join(homedir(), '.dsh')
}

/** Plugin-owned data root; nothing here belongs to the user's cordis profile. */
export function dataDir() {
  return join(dshHome(), 'douyin-message')
}

export function accountDir() {
  return join(dataDir(), 'accounts')
}

export function memoryDir() {
  return join(dataDir(), 'memory')
}

export function transcriptDir() {
  return join(dataDir(), 'transcripts')
}

export function logDir() {
  return join(dataDir(), 'logs')
}

export function stateFile() {
  return join(dataDir(), 'state.json')
}
