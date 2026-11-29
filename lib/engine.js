import { memoryBlock, compressConversation, transcriptForPrompt } from './memory.js'
import { cleanReply, localDateKey, parseClock, randInt, riskyContentReasons, sleep, windowState } from './util.js'

const TICK_MS = 20 * 1000
const QUIET_WINDOW_MS = 1200
const STALE_INBOUND_MS = 15 * 60 * 1000

/**
 * Auto-chat engine.
 *
 * - All-day mode: replies to every incoming message from the selected contacts.
 * - Window mode: sends one opening message at the window start, keeps chatting
 *   inside the window, and sends the closing notice when the window ends.
 *
 * Replies are paced with a short human-like delay and de-duplicated per server
 * message id. Conversations are compressed into long-term memory on a message
 * count threshold and at window end.
 */
export class AutomationEngine {
  constructor({ store, llm, logger, sendToTarget, getSelectedTargets, getActiveAccount }) {
    this.store = store
    this.llm = llm
    this.logger = logger
    this.sendToTarget = sendToTarget
    this.getSelectedTargets = getSelectedTargets
    this.getActiveAccount = getActiveAccount
    this.timer = undefined
    this.replyTimers = new Map()
    this.memoryTimers = new Map()
    this.blockedUntil = new Map()
    this.seenIds = new Map()
    this.busy = new Set()
    this.pending = new Map()
    this.lastTickAt = ''
    this.lastError = ''
    this.stats = { sent: 0, replies: 0, compressed: 0, openers: 0, endNotices: 0, blocked: 0, failed: 0 }
    this.clock = { activeNow: false, window: null, phaseText: '未启动' }
  }

  start() {
    this.stopTimerOnly()
    this.timer = setInterval(() => {
      this.tick().catch((error) => {
        this.lastError = messageOf(error)
        this.logger.error('自动聊天调度失败', this.lastError)
      })
    }, TICK_MS)
    if (typeof this.timer.unref === 'function') this.timer.unref()
    this.tick().catch(() => undefined)
  }

  stopTimerOnly() {
    if (this.timer !== undefined) {
      clearInterval(this.timer)
      this.timer = undefined
    }
  }

  stop() {
    this.stopTimerOnly()
    for (const timer of this.replyTimers.values()) clearTimeout(timer)
    this.replyTimers.clear()
    for (const timer of this.memoryTimers.values()) clearTimeout(timer)
    this.memoryTimers.clear()
    this.busy.clear()
    this.pending.clear()
  }

  settings() {
    return this.store.settings
  }

  selectedTargets() {
    return (this.getSelectedTargets?.() ?? []).filter((target) => target.selected !== false && target.uid)
  }

  /** Recomputes window state without sending anything. */
  clockState(now = new Date()) {
    const automation = this.settings().automation
    const enabled = Boolean(automation.enabled)
    if (automation.mode === 'all-day') {
      return {
        activeNow: enabled,
        window: { start: '00:00', end: '24:00', active: enabled, crossesMidnight: false },
        phaseText: enabled ? '全天自动聊天中' : '已关闭',
      }
    }
    const start = parseClock(automation.window.start)
    const end = parseClock(automation.window.end)
    if (start === null || end === null) {
      return { activeNow: false, window: null, phaseText: '窗口时间无效' }
    }
    const state = windowState(start, end, now)
    const phaseText = !enabled
      ? '已关闭'
      : state.active
        ? '窗口期内，自动聊天中'
        : `不在窗口期（${automation.window.start}–${automation.window.end}）`
    return {
      activeNow: enabled && state.active,
      window: {
        start: automation.window.start,
        end: automation.window.end,
        active: state.active,
        crossesMidnight: state.crossesMidnight,
      },
      phaseText,
    }
  }

  async tick() {
    const now = new Date()
    this.lastTickAt = now.toISOString()
    this.clock = this.clockState(now)
    const automation = this.settings().automation
    if (!automation.enabled) return
    const account = this.getActiveAccount?.()
    if (account === undefined || account === null) return
    if (automation.mode !== 'window') return

    const bookkeeping = this.store.automation
    const window = this.clock.window
    if (window === null) return
    const startMinutes = parseClock(window.start)
    const endMinutes = parseClock(window.end)
    if (startMinutes === null || endMinutes === null) return
    const sessionDate = windowSessionDate(now, startMinutes, endMinutes)

    if (window.active) {
      if (bookkeeping.lastOpenerDate !== sessionDate) {
        await this.sendOpener(sessionDate, 'window-start')
      }
      return
    }

    // Window ended: notify only when an opener for that window was actually sent.
    const openerDate = bookkeeping.lastOpenerDate
    if (openerDate !== '' && bookkeeping.lastEndDate !== openerDate) {
      const ageMs = Math.abs(now.getTime() - Date.parse(`${openerDate}T12:00:00`))
      if (ageMs < 36 * 60 * 60 * 1000) {
        await this.sendEndNotice(openerDate)
      }
    }
  }

  async sendOpener(dateKey, reason) {
    // A failed attempt (connection still warming up) retries with a backoff
    // instead of hammering the account on every scheduler tick.
    const nowMs = Date.now()
    if (reason === 'window-start' && this.lastOpenerAttemptAt !== undefined && nowMs - this.lastOpenerAttemptAt < 5 * 60 * 1000) {
      return
    }
    this.lastOpenerAttemptAt = nowMs
    const automation = this.settings().automation
    const targets = this.selectedTargets()
    if (targets.length === 0) {
      this.logger.warn('窗口期开场消息未发送：还没有选择私信用户')
      this.lastError = '还没有选择私信用户'
      return
    }
    const text = automation.opener.trim() !== '' ? automation.opener.trim() : '早上好呀～今天也要开心哦。'
    this.logger.info('窗口期开始，发送开场消息', `${reason} targets=${targets.length}`)
    let success = 0
    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]
      if (this.isBlocked(target.uid)) {
        this.logger.warn(`跳过开场消息：该用户发送受限中（${target.nickname || target.uid}）`)
        continue
      }
      try {
        await this.sendToTarget(target.uid, text, { kind: 'opener' })
        success += 1
      } catch (error) {
        this.lastError = messageOf(error)
        this.logger.error(`开场消息发送失败：${target.nickname || target.uid}`, this.lastError)
      }
      if (index < targets.length - 1) await sleep(randInt(800, 2000))
    }
    if (success > 0) {
      this.stats.openers += success
      this.store.updateAutomation({ lastOpenerDate: dateKey, lastOpenerAt: new Date().toISOString() })
    }
  }

  async sendEndNotice(openerDate) {
    const automation = this.settings().automation
    const targets = this.selectedTargets()
    const text = automation.endNotice.trim() !== '' ? automation.endNotice.trim() : '聊天窗口期已结束，我们下次再聊～'
    this.logger.info('窗口期结束，发送结束语', `targets=${targets.length}`)
    let success = 0
    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]
      if (this.isBlocked(target.uid)) {
        this.logger.warn(`跳过结束语：该用户发送受限中（${target.nickname || target.uid}）`)
        continue
      }
      try {
        await this.sendToTarget(target.uid, text, { kind: 'end-notice' })
        success += 1
      } catch (error) {
        this.lastError = messageOf(error)
        this.logger.error(`结束语发送失败：${target.nickname || target.uid}`, this.lastError)
      }
      if (index < targets.length - 1) await sleep(randInt(600, 1500))
    }
    if (success > 0) {
      this.stats.endNotices += success
      this.store.updateAutomation({ lastEndDate: openerDate, lastEndAt: new Date().toISOString() })
    }
    for (const target of targets) {
      this.scheduleMemory(target.uid, 5000)
    }
  }

  /** Manual "send today's opener now" from the settings page. */
  async runOpenerNow() {
    const today = localDateKey()
    await this.sendOpener(today, 'manual')
    return this.snapshot()
  }

  async handleInbound(message) {
    const uid = String(message.senderUid ?? '')
    if (uid === '' || message.conversationType !== 1) return
    // An incoming message means the peer replied, so Douyin's one-message
    // stranger restriction (and any block cooldown) no longer applies.
    this.clearBlocked(uid)
    const account = this.getActiveAccount?.()
    if (account === undefined || account === null) return
    if (uid === String(account.uid)) return

    const seen = this.seenIds.get(uid) ?? new Set()
    const id = String(message.serverMessageId ?? message.messageId ?? '')
    if (id !== '' && seen.has(id)) return
    if (id !== '') {
      seen.add(id)
      if (seen.size > 300) {
        const first = seen.values().next().value
        if (first !== undefined) seen.delete(first)
      }
      this.seenIds.set(uid, seen)
    }

    const target = this.findTarget(uid)
    const now = new Date()
    const createTime = Number(message.createTime ?? 0)
    const at = createTime > 0 ? new Date(createTime) : now
    const text = typeof message.text === 'string' ? message.text : ''
    this.recordMessage(uid, target?.nickname ?? message.senderNickname ?? '', {
      role: 'user',
      text,
      at: at.toISOString(),
      id,
    })

    if (!target?.selected) return
    if (!this.settings().automation.enabled) return
    if (now.getTime() - at.getTime() > STALE_INBOUND_MS) return
    const clock = this.clockState(now)
    this.clock = clock
    if (!clock.activeNow) return

    this.queueReply(uid)
  }

  findTarget(uid) {
    const settings = this.settings()
    if (settings.targets[uid] !== undefined) return settings.targets[uid]
    const contact = this.getSelectedTargets?.().find((item) => item.uid === uid)
    return contact
  }

  queueReply(uid) {
    const existing = this.replyTimers.get(uid)
    if (existing !== undefined) clearTimeout(existing)
    const automation = this.settings().automation
    const delay = randInt(automation.minDelayMs, automation.maxDelayMs) + QUIET_WINDOW_MS
    const timer = setTimeout(() => {
      this.replyTimers.delete(uid)
      this.generateAndSend(uid).catch((error) => {
        this.lastError = messageOf(error)
        this.logger.error('自动回复失败', this.lastError)
      })
    }, delay)
    if (typeof timer.unref === 'function') timer.unref()
    this.replyTimers.set(uid, timer)
  }

  /**
   * Douyin blocked a message for this peer (content review, recipient privacy
   * or rate risk). Pause automatic replies for the peer instead of hammering
   * the API and making the account's risk state worse.
   */
  noteBlocked(uid, minutes = 2 * 60) {
    if (typeof uid !== 'string' || uid === '') return
    this.stats.blocked += 1
    this.blockedUntil.set(uid, Date.now() + minutes * 60 * 1000)
    this.lastError = `发送被抖音拦截：已暂停对该用户自动回复 ${Math.round(minutes / 60)} 小时`
    this.logger.warn('发送被拦截，进入冷却期', `uid=${uid} minutes=${minutes}`)
  }

  isBlocked(uid) {
    const until = this.blockedUntil.get(uid)
    if (until === undefined) return false
    if (Date.now() < until) return true
    this.blockedUntil.delete(uid)
    return false
  }

  clearBlocked(uid) {
    this.blockedUntil.delete(uid)
  }

  async generateAndSend(uid) {
    if (this.isBlocked(uid)) {
      this.logger.warn('该用户处于发送冷却期，跳过自动回复（等对方回复后自动恢复）', `uid=${uid}`)
      return
    }
    if (this.busy.has(uid)) {
      this.pending.set(uid, true)
      return
    }
    this.busy.add(uid)
    try {
      const target = this.findTarget(uid)
      const transcript = this.store.loadTranscript(uid)
      const memory = this.store.loadMemory(uid)
      const automation = this.settings().automation
      const selection = this.settings().model
      if (!this.llm.modelUsable(selection)) throw new Error('尚未选择模型，无法自动回复')
      const dialog = transcriptForPrompt(transcript.messages, 30)
      if (dialog.trim() === '') return
      const now = new Date()
      const timeText = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const system = [
        this.settings().persona,
        this.settings().style !== '' ? `回复风格：${this.settings().style}` : '',
        memoryBlock(memory),
      ]
        .filter((part) => typeof part === 'string' && part.trim() !== '')
        .join('\n\n')
      const user = [
        `当前时间：${timeText}（这是你回复时的真实本地时间，可以自然使用「早上好 / 午安 / 晚安」等）`,
        `你正在和「${target?.nickname || transcript.nickname || '对方'}」私聊。下面是最近的聊天记录：`,
        dialog,
        '',
        '请以你的身份，生成你接下来要发送的最后一条回复。只输出消息正文，不要写「我：」前缀，不要解释。',
      ].join('\n')
      const raw = await this.llm.generate({
        selection,
        system,
        user,
        maxTokens: 320,
        temperature: 0.85,
      })
      const reply = cleanReply(raw, automation.maxReplyChars)
      if (reply === '') {
        this.logger.warn('模型返回空回复，跳过', `uid=${uid}`)
        return
      }
      const risks = riskyContentReasons(reply)
      if (risks.length > 0) {
        this.logger.warn('自动回复包含高风险内容，已丢弃不发送', risks.join('；'))
        this.lastError = `自动回复含高风险内容（${risks.join('、')}），已放弃发送`
        return
      }
      await this.sendToTarget(uid, reply, { kind: 'reply' })
      this.recordMessage(uid, target?.nickname ?? transcript.nickname ?? '', {
        role: 'assistant',
        text: reply,
        at: new Date().toISOString(),
        id: '',
      })
      this.stats.replies += 1
      this.afterReply(uid)
    } finally {
      this.busy.delete(uid)
      if (this.pending.get(uid) === true) {
        this.pending.delete(uid)
        this.queueReply(uid)
      }
    }
  }

  afterReply(uid) {
    const automation = this.settings().automation
    if (!automation.autoMemory) return
    const transcript = this.store.loadTranscript(uid)
    const memory = this.store.loadMemory(uid)
    const delta = transcript.messages.length - memory.messageCountAtCompression
    if (delta >= automation.compressEveryMessages) this.scheduleMemory(uid, 90 * 1000)
  }

  scheduleMemory(uid, delayMs) {
    if (!this.settings().automation.autoMemory) return
    const existing = this.memoryTimers.get(uid)
    if (existing !== undefined) clearTimeout(existing)
    const timer = setTimeout(() => {
      this.memoryTimers.delete(uid)
      this.compressFor(uid, false).catch((error) => {
        this.lastError = messageOf(error)
        this.logger.error('长期记忆压缩失败', this.lastError)
      })
    }, delayMs)
    if (typeof timer.unref === 'function') timer.unref()
    this.memoryTimers.set(uid, timer)
  }

  /** Compresses one conversation into long-term memory and returns the memory. */
  async compressFor(uid, force = false) {
    const transcript = this.store.loadTranscript(uid)
    const target = this.findTarget(uid)
    const selection = this.settings().model
    if (!this.llm.modelUsable(selection)) throw new Error('尚未选择模型，无法压缩长期记忆')
    const result = await compressConversation({
      llm: this.llm,
      store: this.store,
      uid,
      nickname: target?.nickname ?? transcript.nickname ?? '',
      persona: this.settings().persona,
      selection,
      transcript,
      logger: this.logger,
      force,
    })
    if (!result.skipped) {
      this.stats.compressed += 1
      this.logger.info('已压缩生成长期记忆', `uid=${uid}`)
    }
    return result
  }

  recordMessage(uid, nickname, message) {
    const transcript = this.store.loadTranscript(uid)
    transcript.nickname = nickname !== '' ? nickname : transcript.nickname
    transcript.messages.push({
      role: message.role,
      text: String(message.text ?? '').slice(0, 2000),
      at: message.at ?? new Date().toISOString(),
      ...(message.id !== undefined && message.id !== '' ? { id: message.id } : {}),
    })
    this.store.saveTranscript(uid, transcript)
    return transcript
  }

  /** Records an outbound message sent outside the engine (manual send). */
  recordOutbound(uid, text) {
    const target = this.findTarget(uid)
    this.recordMessage(uid, target?.nickname ?? '', {
      role: 'assistant',
      text,
      at: new Date().toISOString(),
      id: '',
    })
  }

  snapshot() {
    const settings = this.settings()
    const clock = this.clockState()
    this.clock = clock
    const today = localDateKey()
    return {
      enabled: Boolean(settings.automation.enabled),
      mode: settings.automation.mode,
      window: clock.window,
      activeNow: clock.activeNow,
      phaseText: clock.phaseText,
      lastOpenerDate: this.store.automation.lastOpenerDate,
      lastEndDate: this.store.automation.lastEndDate,
      lastOpenerAt: this.store.automation.lastOpenerAt,
      lastEndAt: this.store.automation.lastEndAt,
      todayOpenerSent: this.store.automation.lastOpenerDate === today,
      targetCount: this.selectedTargets().length,
      busyCount: this.busy.size,
      stats: { ...this.stats },
      lastTickAt: this.lastTickAt,
      lastError: this.lastError,
    }
  }
}

/** The date an overnight window started on, so its opener fires once per window. */
function windowSessionDate(now, startMinutes, endMinutes) {
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (startMinutes > endMinutes && minutes < endMinutes) {
    return localDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))
  }
  return localDateKey(now)
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}
