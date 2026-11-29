import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { accountDir, dataDir, memoryDir, stateFile, transcriptDir } from './paths.js'
import { clamp, localDateKey, nowIso } from './util.js'

export const DEFAULT_PERSONA = [
  '你是「小鹿」，22 岁，性格活泼、真诚、有点小幽默，像普通年轻人一样聊天。',
  '你和对方是在抖音上认识的普通朋友，关系自然亲近但不过分热情。',
  '说话口语化、简短，通常 1-2 句，最多不超过 60 个字；可以用语气词和少量 emoji，但不刷屏。',
  '使用中文回复，不用 Markdown、不用列表、不加引号、不写旁白或动作描写。',
  '不主动追问隐私（住址、电话、身份证、银行卡），不索要钱财，不承诺见面、恋爱或任何线下安排，不发送任何链接。',
  '不要提及自己是 AI、机器人、模型或程序，也不要提及 DeepSeek、抖音私信插件等实现细节。',
].join('\n')

export const DEFAULT_STYLE = '像真人发微信一样：自然、口语化、简短；一次只说一件事；对方情绪低落时先共情再回应。'

export function automationDefaults() {
  return {
    enabled: false,
    mode: 'window',
    window: { start: '09:00', end: '22:00' },
    opener: '早上好呀～新的一天开始啦，今天也要开心哦。',
    endNotice: '聊天窗口期已结束，我们下次再聊～',
    minDelayMs: 1500,
    maxDelayMs: 6000,
    maxReplyChars: 180,
    compressEveryMessages: 30,
    autoMemory: true,
  }
}

export function defaultSettings() {
  return {
    model: { provider: '', model: '', reasoningEffort: '' },
    persona: DEFAULT_PERSONA,
    style: DEFAULT_STYLE,
    automation: automationDefaults(),
    web: { browserPath: '', sendChannel: 'auto' },
    targets: {},
  }
}

function clampNumber(value, fallback, min, max) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? clamp(Math.round(parsed), min, max) : fallback
}

function validClock(value, fallback) {
  if (typeof value !== 'string' || !/^\d{1,2}:\d{2}$/.test(value.trim())) return fallback
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return fallback
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Merge a client patch into settings, keeping every value inside its valid shape. */
export function normalizeSettings(input, base) {
  const previous = base ?? defaultSettings()
  const source = input !== null && typeof input === 'object' ? input : {}
  const modelSource = source.model !== null && typeof source.model === 'object' ? source.model : {}
  const automationSource = source.automation !== null && typeof source.automation === 'object' ? source.automation : {}
  const windowSource =
    automationSource.window !== null && typeof automationSource.window === 'object' ? automationSource.window : {}
  const previousAutomation = previous.automation ?? automationDefaults()
  const previousWindow = previousAutomation.window ?? automationDefaults().window
  const targetsSource = source.targets !== null && typeof source.targets === 'object' ? source.targets : {}
  const targets = { ...previous.targets }

  for (const [uid, value] of Object.entries(targetsSource)) {
    if (typeof uid !== 'string' || uid.trim() === '') continue
    if (value === null) {
      delete targets[uid]
      continue
    }
    if (value !== null && typeof value === 'object') {
      const merged = { ...(targets[uid] ?? {}), ...value }
      merged.uid = uid
      targets[uid] = {
        uid,
        nickname: typeof merged.nickname === 'string' ? merged.nickname : '',
        avatar: typeof merged.avatar === 'string' ? merged.avatar : '',
        selected: merged.selected !== false,
        conversationId: typeof merged.conversationId === 'string' ? merged.conversationId : '',
        conversationShortId: typeof merged.conversationShortId === 'string' ? merged.conversationShortId : '',
        addedAt: typeof merged.addedAt === 'string' ? merged.addedAt : nowIso(),
      }
    }
  }

  return {
    model: {
      provider: typeof modelSource.provider === 'string' ? modelSource.provider : previous.model?.provider ?? '',
      model: typeof modelSource.model === 'string' ? modelSource.model : previous.model?.model ?? '',
      reasoningEffort:
        typeof modelSource.reasoningEffort === 'string'
          ? modelSource.reasoningEffort
          : previous.model?.reasoningEffort ?? '',
    },
    persona: typeof source.persona === 'string' ? source.persona.slice(0, 8000) : previous.persona,
    style: typeof source.style === 'string' ? source.style.slice(0, 4000) : previous.style,
    web: {
      browserPath:
        typeof source.web?.browserPath === 'string'
          ? source.web.browserPath.slice(0, 1024)
          : previous.web?.browserPath ?? '',
      sendChannel:
        source.web?.sendChannel === 'web' || source.web?.sendChannel === 'protocol' || source.web?.sendChannel === 'auto'
          ? source.web.sendChannel
          : previous.web?.sendChannel ?? 'auto',
    },
    automation: {
      enabled: automationSource.enabled === undefined ? previousAutomation.enabled : Boolean(automationSource.enabled),
      mode:
        automationSource.mode === 'all-day' || automationSource.mode === 'window'
          ? automationSource.mode
          : previousAutomation.mode,
      window: {
        start: validClock(windowSource.start, previousWindow.start),
        end: validClock(windowSource.end, previousWindow.end),
      },
      opener:
        typeof automationSource.opener === 'string'
          ? automationSource.opener.slice(0, 1000)
          : previousAutomation.opener,
      endNotice:
        typeof automationSource.endNotice === 'string'
          ? automationSource.endNotice.slice(0, 1000)
          : previousAutomation.endNotice,
      minDelayMs: clampNumber(automationSource.minDelayMs, previousAutomation.minDelayMs, 300, 120000),
      maxDelayMs: clampNumber(automationSource.maxDelayMs, previousAutomation.maxDelayMs, 500, 180000),
      maxReplyChars: clampNumber(automationSource.maxReplyChars, previousAutomation.maxReplyChars, 20, 1000),
      compressEveryMessages: clampNumber(
        automationSource.compressEveryMessages,
        previousAutomation.compressEveryMessages,
        6,
        500,
      ),
      autoMemory: automationSource.autoMemory === undefined ? previousAutomation.autoMemory : Boolean(automationSource.autoMemory),
    },
    targets,
  }
}

function ensureDir(path) {
  mkdirSync(path, { recursive: true })
}

function readJson(path, fallback) {
  try {
    if (!existsSync(path)) return fallback
    const text = readFileSync(path, 'utf8')
    if (text.trim() === '') return fallback
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

function writeJson(path, value, mode) {
  ensureDir(dirname(path))
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  try {
    if (mode !== undefined) chmodSync(tmp, mode)
  } catch {
    // chmod is best effort (Windows ignores most modes).
  }
  renameSync(tmp, path)
}

/** Durable plugin state: settings, automation bookkeeping, memory, transcripts. */
export class Store {
  constructor() {
    ensureDir(dataDir())
    ensureDir(accountDir())
    ensureDir(memoryDir())
    ensureDir(transcriptDir())
    const raw = readJson(stateFile(), {})
    this.settings = normalizeSettings(raw.settings ?? {}, defaultSettings())
    this.automation = {
      lastOpenerDate: typeof raw.automation?.lastOpenerDate === 'string' ? raw.automation.lastOpenerDate : '',
      lastEndDate: typeof raw.automation?.lastEndDate === 'string' ? raw.automation.lastEndDate : '',
      lastOpenerAt: typeof raw.automation?.lastOpenerAt === 'string' ? raw.automation.lastOpenerAt : '',
      lastEndAt: typeof raw.automation?.lastEndAt === 'string' ? raw.automation.lastEndAt : '',
    }
  }

  save() {
    writeJson(stateFile(), { version: 1, settings: this.settings, automation: this.automation }, 0o600)
  }

  updateSettings(patch) {
    this.settings = normalizeSettings(patch, this.settings)
    this.save()
    return this.settings
  }

  updateAutomation(patch) {
    this.automation = { ...this.automation, ...patch }
    this.save()
  }

  transcriptPath(uid) {
    return join(transcriptDir(), `${safeFileName(uid)}.json`)
  }

  loadTranscript(uid) {
    const raw = readJson(this.transcriptPath(uid), null)
    if (raw === null || typeof raw !== 'object') return { uid, nickname: '', messages: [], updatedAt: '' }
    return {
      uid,
      nickname: typeof raw.nickname === 'string' ? raw.nickname : '',
      messages: Array.isArray(raw.messages) ? raw.messages.filter((item) => item && typeof item.text === 'string') : [],
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    }
  }

  saveTranscript(uid, transcript) {
    const trimmed = {
      uid,
      nickname: transcript.nickname ?? '',
      updatedAt: nowIso(),
      messages: transcript.messages.slice(-200),
    }
    writeJson(this.transcriptPath(uid), trimmed, 0o600)
    return trimmed
  }

  memoryPath(uid) {
    return join(memoryDir(), `${safeFileName(uid)}.json`)
  }

  loadMemory(uid) {
    const raw = readJson(this.memoryPath(uid), null)
    if (raw === null || typeof raw !== 'object') {
      return { uid, nickname: '', summary: '', facts: [], messageCountAtCompression: 0, updatedAt: '' }
    }
    return {
      uid,
      nickname: typeof raw.nickname === 'string' ? raw.nickname : '',
      summary: typeof raw.summary === 'string' ? raw.summary : '',
      facts: Array.isArray(raw.facts) ? raw.facts.filter((item) => typeof item === 'string').slice(0, 40) : [],
      messageCountAtCompression:
        typeof raw.messageCountAtCompression === 'number' ? raw.messageCountAtCompression : 0,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    }
  }

  saveMemory(memory) {
    const value = { ...memory, updatedAt: nowIso() }
    writeJson(this.memoryPath(memory.uid), value, 0o600)
    return value
  }

  listMemories() {
    const dir = memoryDir()
    if (!existsSync(dir)) return []
    const out = []
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue
      const raw = readJson(join(dir, name), null)
      if (raw !== null && typeof raw === 'object' && typeof raw.uid === 'string') out.push(raw)
    }
    return out.sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))
  }

  /**
   * Recently seen peers. The server-side conversation list can be rejected by
   * Douyin risk control while the WS link keeps delivering messages, so this
   * cache is what makes those conversations selectable.
   */
  peersPath() {
    return join(dataDir(), 'peers.json')
  }

  loadPeers() {
    const raw = readJson(this.peersPath(), {})
    const peers = raw !== null && typeof raw === 'object' && raw.peers !== null && typeof raw.peers === 'object' ? raw.peers : {}
    return Object.values(peers).filter(
      (peer) => peer !== null && typeof peer === 'object' && typeof peer.uid === 'string' && peer.uid !== '',
    )
  }

  savePeer(peer) {
    const uid = String(peer?.uid ?? '')
    if (uid === '') return
    const peers = {}
    for (const existing of this.loadPeers()) peers[existing.uid] = existing
    const previous = peers[uid] ?? {}
    peers[uid] = {
      uid,
      nickname: typeof peer.nickname === 'string' && peer.nickname !== '' ? peer.nickname : previous.nickname ?? '',
      conversationId: typeof peer.conversationId === 'string' ? peer.conversationId : previous.conversationId ?? '',
      conversationShortId:
        typeof peer.conversationShortId === 'string' ? peer.conversationShortId : previous.conversationShortId ?? '',
      lastMessage: typeof peer.lastMessage === 'string' ? peer.lastMessage.slice(0, 200) : previous.lastMessage ?? '',
      lastMessageAt:
        typeof peer.lastMessageAt === 'string' && peer.lastMessageAt !== ''
          ? peer.lastMessageAt
          : previous.lastMessageAt ?? '',
      updatedAt: nowIso(),
    }
    const ordered = Object.values(peers)
      .sort((a, b) => String(b.lastMessageAt ?? b.updatedAt ?? '').localeCompare(String(a.lastMessageAt ?? a.updatedAt ?? '')))
      .slice(0, 300)
    writeJson(this.peersPath(), { peers: Object.fromEntries(ordered.map((entry) => [entry.uid, entry])) }, 0o600)
  }

  todayKey() {
    return localDateKey()
  }
}

function safeFileName(value) {
  return String(value).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120)
}
