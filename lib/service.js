import { existsSync, mkdirSync, statSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir, dshHome } from './paths.js'
import { Store } from './store.js'
import { Logger } from './log.js'
import { LlmGateway } from './llm.js'
import { LoginController } from './login.js'
import { AutomationEngine } from './engine.js'
import { sdkResolvable, sdkVersion, loadDouyinSdk } from './sdk.js'
import { WebChannel } from './webchannel.js'
import { displayMessageText, nowIso, oneLine, riskyContentReasons } from './util.js'

const PLUGIN_VERSION = '0.1.0'
export const ROUTE_PREFIX = '/douyin-message'

/**
 * Central host coordinator: account session, contact cache, outbound sending,
 * settings and the auto-chat engine. The HTTP layer only translates requests
 * into these methods.
 */
export class DouyinMessageService {
  constructor(ctx) {
    this.ctx = ctx
    this.store = new Store()
    this.logger = new Logger()
    this.llm = new LlmGateway(ctx, this.logger)
    this.login = new LoginController({
      sdk: () => this.sdk(),
      logger: this.logger,
      onAccountReady: (account, source) => this.wireAccount(account, source),
    })
    this.engine = new AutomationEngine({
      store: this.store,
      llm: this.llm,
      logger: this.logger,
      sendToTarget: (uid, text, options) => this.sendToTarget(uid, text, options),
      getSelectedTargets: () => this.selectedTargets(),
      getActiveAccount: () => this.activeAccount(),
    })
    this.sdkModule = undefined
    this.web = new WebChannel({ logger: this.logger })
    this.accounts = []
    this.current = undefined
    this.wsState = 'off'
    this.wsError = ''
    this.startedAt = ''
    this.contactCache = []
    this.contactsUpdatedAt = ''
    this.contactsError = ''
    this.sentCount = 0
    this.refreshingContacts = undefined
    this.sdkApi = undefined
  }

  async sdk() {
    if (this.sdkModule === undefined) this.sdkModule = await loadDouyinSdk()
    return this.sdkModule
  }

  /** Called once by the plugin apply effect. */
  start() {
    this.startedAt = nowIso()
    this.logger.info('抖音私信插件已启动', `data=${dataDir()}`)
    void this.web
      .availability(this.store.settings.web?.browserPath ?? '')
      .then((availability) => {
        this.web.playwrightReady = availability.playwright
        if (availability.browser.path !== '') this.web.browserInfo = availability.browser
      })
      .catch(() => undefined)
    if (!this.llm.modelUsable(this.store.settings.model)) {
      const selection = this.llm.currentSelection()
      if (this.llm.modelUsable(selection)) {
        this.store.updateSettings({ model: selection })
        this.logger.info('已把当前会话默认模型设为自动聊天模型', `${selection.provider}/${selection.model}`)
      }
    }
    this.engine.start()
    this.restoreTask = this.restoreAccounts().catch((error) => {
      const message = messageOf(error)
      this.logger.error('恢复抖音账号失败', message)
      this.wsError = message
    })
    return this
  }

  stop() {
    this.engine.stop()
    this.login.stop()
    void this.web.stop().catch(() => undefined)
    for (const account of this.accounts) {
      try {
        account.client?.stop?.()
      } catch {
        // ignore
      }
    }
    this.accounts = []
    this.current = undefined
    this.wsState = 'off'
  }

  async restoreAccounts() {
    if (!sdkResolvable()) {
      this.logger.warn('未找到抖音 SDK，跳过账号恢复；请在插件目录执行 npm install --omit=dev')
      return
    }
    const accounts = await this.login.restore()
    if (accounts.length === 0) {
      this.logger.info('没有已保存的抖音账号，请先在设置页扫码或粘贴 Cookie 登录')
      return
    }
    const saved = this.store.settings
    this.logger.info('已恢复抖音账号', accounts.map((item) => `${item.nickname || item.uid}`).join(', '))
    void saved
  }

  activeAccount() {
    if (this.current !== undefined) return this.current
    return this.accounts[0]
  }

  accountSnapshot() {
    const account = this.current ?? this.accounts[0]
    const summary = account === undefined ? null : this.login.accountSummary(account)
    return {
      uid: summary?.uid ?? '',
      nickname: summary?.nickname ?? '',
      avatar: summary?.avatar ?? '',
      ws: account === undefined ? 'off' : this.wsState,
      wsError: this.wsError,
      savedCount: this.accounts.length,
      saved: this.accounts.map((item) => this.login.accountSummary(item)).filter((item) => item !== null),
    }
  }

  wireAccount(account, source) {
    const platformUid = String(account.platformUid ?? '')
    if (platformUid === '') return
    if (!this.accounts.some((item) => String(item.platformUid) === platformUid)) {
      this.accounts.push(account)
    }
    this.current = account
    this.wsState = 'connecting'
    this.wsError = ''
    const client = account.client
    try {
      client.on('ready', () => {
        this.wsState = 'connected'
        this.wsError = ''
        this.logger.info('抖音私信长连接已就绪', `uid=${platformUid}`)
      })
      client.on('reconnecting', (event) => {
        this.wsState = 'connecting'
        this.logger.warn('抖音私信长连接重连中', event === undefined ? undefined : JSON.stringify(event).slice(0, 300))
      })
      client.on('close', (event) => {
        this.wsState = 'offline'
        this.logger.warn('抖音私信长连接已断开', event === undefined ? undefined : JSON.stringify(event).slice(0, 300))
      })
      client.on('error', (error) => {
        this.wsState = 'error'
        this.wsError = messageOf(error)
        this.logger.error('抖音私信长连接错误', this.wsError)
      })
      client.on('message', (message) => {
        this.handleInbound(message, account).catch((error) => {
          this.logger.error('处理入站私信失败', messageOf(error))
        })
      })
    } catch (error) {
      this.logger.error('注册私信监听失败', messageOf(error))
    }

    void (async () => {
      try {
        await client.start()
        this.wsState = client.connected ? 'connected' : 'connecting'
        this.logger.info(source === 'restore' ? '抖音账号已恢复并开始接收私信' : '抖音账号已登录并开始接收私信')
        void this.refreshContacts().catch(() => undefined)
      } catch (error) {
        this.wsState = 'error'
        this.wsError = messageOf(error)
        this.logger.error('启动抖音私信长连接失败', this.wsError)
      }
    })()
  }

  async handleInbound(message, account) {
    const senderUid = String(message.senderUid ?? '')
    if (senderUid === '' || senderUid === String(account.platformUid)) return
    if (Number(message.conversationType) !== 1) return
    const conversationId = String(message.conversationId ?? '')
    const conversationShortId = String(message.conversationShortId ?? '')
    const at = normalizeCreateTime(message.createTime)
    // Remember the peer and its conversation address: Douyin can reject the
    // server-side conversation list while messages still arrive over WS.
    this.store.savePeer({
      uid: senderUid,
      nickname: message.senderNickname ?? '',
      conversationId,
      conversationShortId,
      lastMessage: message.text,
      lastMessageAt: at > 0 ? new Date(at).toISOString() : nowIso(),
    })
    const target = this.store.settings.targets[senderUid]
    if (target !== undefined) {
      const patch = {}
      if ((target.nickname === '' || target.nickname === undefined) && message.senderNickname) {
        patch.nickname = message.senderNickname
      }
      if (conversationId !== '' && target.conversationId !== conversationId) {
        patch.conversationId = conversationId
        patch.conversationShortId = conversationShortId
      }
      if (Object.keys(patch).length > 0) this.store.updateSettings({ targets: { [senderUid]: patch } })
    }
    await this.engine.handleInbound({
      senderUid,
      senderNickname: message.senderNickname ?? '',
      conversationId,
      conversationShortId,
      conversationType: Number(message.conversationType),
      text: message.text,
      serverMessageId: message.serverMessageId,
      createTime: at,
    })
    this.logger.info(`收到私信：${oneLine(message.text, 60)}`, `from=${senderUid}`)
  }

  selectedTargets() {
    return Object.values(this.store.settings.targets).filter((target) => target.selected !== false)
  }

  contactFor(uid) {
    return this.contactCache.find((contact) => contact.uid === uid)
  }

  /** Friend + stranger conversations, merged with selection state. */
  async refreshContacts() {
    if (this.refreshingContacts !== undefined) return this.refreshingContacts
    this.refreshingContacts = (async () => {
      const account = this.activeAccount()
      if (account === undefined) {
        this.contactsError = '尚未登录抖音'
        return this.contactsView()
      }
      const client = account.client
      let friends = []
      let strangers = []
      let friendError = ''
      let strangerError = ''
      try {
        friends = (await client.getFriendList()) ?? []
      } catch (error) {
        friendError = messageOf(error)
      }
      try {
        strangers = (await client.getStrangerList()) ?? []
      } catch (error) {
        strangerError = messageOf(error)
      }
      const merged = new Map()
      for (const friend of friends) {
        const uid = String(friend.uid ?? '')
        if (uid === '') continue
        merged.set(uid, {
          uid,
          secUid: String(friend.secUid ?? ''),
          nickname: String(friend.nickname ?? ''),
          conversationId: String(friend.conversationId ?? ''),
          conversationShortId: String(friend.conversationShortId ?? ''),
          unreadCount: Number(friend.unreadCount ?? 0),
          lastMessageTime: normalizeCreateTime(friend.lastMessageTime),
          lastMessage: displayMessageText(friend.lastMessage?.content),
          kind: 'friend',
        })
      }
      for (const stranger of strangers) {
        const uid = String(stranger.uid ?? '')
        if (uid === '' || merged.has(uid)) continue
        merged.set(uid, {
          uid,
          secUid: String(stranger.secUid ?? ''),
          nickname: String(stranger.nickname ?? ''),
          conversationId: String(stranger.conversationId ?? ''),
          conversationShortId: String(stranger.conversationShortId ?? ''),
          unreadCount: Number(stranger.unreadCount ?? 0),
          lastMessageTime: normalizeCreateTime(stranger.lastMessageTime),
          lastMessage: displayMessageText(stranger.lastMessage?.content),
          kind: 'stranger',
        })
      }
      const needProfiles = [...merged.values()].filter((contact) => contact.nickname === '' && contact.secUid !== '')
      if (needProfiles.length > 0) {
        try {
          const sdk = await this.sdk()
          const fetchProfiles = sdk.profile?.fetchUserProfiles
          if (typeof fetchProfiles === 'function') {
            const profiles = await fetchProfiles(account.http, needProfiles.map((contact) => contact.secUid))
            if (profiles instanceof Map) {
              for (const contact of needProfiles) {
                const profile = profiles.get(contact.secUid)
                if (typeof profile?.nickname === 'string' && profile.nickname !== '') contact.nickname = profile.nickname
                if (typeof profile?.avatar === 'string' && profile.avatar !== '') contact.avatar = profile.avatar
              }
            }
          }
        } catch (error) {
          this.logger.warn('拉取联系人资料失败', messageOf(error))
        }
      }
      this.contactCache = [...merged.values()].sort((a, b) => b.lastMessageTime - a.lastMessageTime)
      this.contactsUpdatedAt = nowIso()
      this.contactsError = friendError !== '' ? friendError : strangerError
      if (this.contactsError !== '') this.logger.warn('联系列表部分失败', this.contactsError)
      const profilePatch = {}
      for (const contact of this.contactCache) {
        const saved = this.store.settings.targets[contact.uid]
        if (saved === undefined) continue
        const patch = {}
        if (saved.nickname !== contact.nickname) patch.nickname = contact.nickname
        if (saved.avatar !== contact.avatar) patch.avatar = contact.avatar
        if (contact.conversationId !== '' && saved.conversationId !== contact.conversationId) {
          patch.conversationId = contact.conversationId
          patch.conversationShortId = contact.conversationShortId
        }
        if (Object.keys(patch).length > 0) profilePatch[contact.uid] = patch
      }
      if (Object.keys(profilePatch).length > 0) this.store.updateSettings({ targets: profilePatch })
      return this.contactsView()
    })()
    try {
      return await this.refreshingContacts
    } finally {
      this.refreshingContacts = undefined
    }
  }

  contactsView() {
    const targets = this.store.settings.targets
    const rows = this.contactCache.map((contact) => ({
      ...contact,
      selected: targets[contact.uid] !== undefined && targets[contact.uid].selected !== false,
    }))
    const seen = new Set(rows.map((row) => row.uid))
    for (const target of Object.values(targets)) {
      if (seen.has(target.uid)) continue
      seen.add(target.uid)
      rows.push({
        uid: target.uid,
        nickname: target.nickname,
        conversationId: target.conversationId ?? '',
        conversationShortId: target.conversationShortId ?? '',
        unreadCount: 0,
        lastMessageTime: 0,
        lastMessage: '',
        kind: 'saved',
        selected: target.selected !== false,
      })
    }
    for (const peer of this.store.loadPeers()) {
      if (seen.has(peer.uid)) continue
      seen.add(peer.uid)
      const time = Date.parse(peer.lastMessageAt ?? '')
      rows.push({
        uid: peer.uid,
        nickname: peer.nickname ?? '',
        conversationId: peer.conversationId ?? '',
        conversationShortId: peer.conversationShortId ?? '',
        unreadCount: 0,
        lastMessageTime: Number.isFinite(time) ? time : 0,
        lastMessage: peer.lastMessage ?? '',
        kind: 'recent',
        selected: false,
      })
    }
    const now = Date.now()
    return rows.map((row) => {
      const until = this.engine.blockedUntil.get(row.uid) ?? 0
      return { ...row, blockedUntil: until > now ? until : 0 }
    })
  }

  async resolveAddress(uid) {
    const account = this.activeAccount()
    if (account === undefined) throw new Error('尚未登录抖音')
    const target = this.store.settings.targets[uid]
    if (target !== undefined && typeof target.conversationId === 'string' && target.conversationId !== '') {
      return {
        conversationId: target.conversationId,
        conversationShortId: target.conversationShortId ?? '',
        conversationType: 1,
      }
    }
    const cached = this.contactFor(uid)
    if (cached !== undefined && cached.conversationId !== '') {
      return {
        conversationId: cached.conversationId,
        conversationShortId: cached.conversationShortId,
        conversationType: 1,
      }
    }
    const peer = this.store.loadPeers().find((item) => item.uid === uid)
    if (peer !== undefined && typeof peer.conversationId === 'string' && peer.conversationId !== '') {
      return {
        conversationId: peer.conversationId,
        conversationShortId: peer.conversationShortId ?? '',
        conversationType: 1,
      }
    }
    const sdk = await this.sdk()
    const resolve = sdk.resolveFriendAddress ?? sdk.contact?.resolveFriendAddress
    if (typeof resolve === 'function') {
      const address = await resolve(account.client, uid)
      if (address !== undefined && address !== null && address.conversationId) {
        return { ...address, conversationType: 1 }
      }
    }
    throw new Error(
      '找不到这个用户的会话地址：抖音会话列表接口当前不可用（可能被风控拒绝）。' +
        '请等对方先发来一条私信后再从列表里选择，或重新扫码登录后刷新列表；也可以先让 TA 给你发消息。',
    )
  }

  /** Persists a resolved conversation address so later sends skip the SDK lookup. */
  rememberAddress(uid, address) {
    if (address === null || typeof address !== 'object' || typeof address.conversationId !== 'string') return
    if (address.conversationId === '') return
    const target = this.store.settings.targets[uid]
    if (target === undefined) return
    if (target.conversationId === address.conversationId && target.conversationShortId === (address.conversationShortId ?? '')) {
      return
    }
    this.store.updateSettings({
      targets: {
        [uid]: {
          conversationId: address.conversationId,
          conversationShortId: address.conversationShortId ?? '',
        },
      },
    })
  }

  async sendToTarget(uid, text, options = {}) {
    const content = String(text ?? '').trim()
    if (content === '') throw new Error('消息内容为空')
    const account = this.activeAccount()
    if (account === undefined) throw new Error('尚未登录抖音')
    const webSettings = this.store.settings.web ?? {}
    const webState = this.web.snapshot()
    const webPreferred = webSettings.sendChannel !== 'protocol' && (webState.loggedIn || webState.stateSaved)
    if (webPreferred) {
      const nickname =
        this.store.settings.targets[uid]?.nickname ||
        this.contactFor(uid)?.nickname ||
        this.store.loadPeers().find((peer) => peer.uid === uid)?.nickname ||
        this.store.loadTranscript(uid).nickname ||
        ''
      try {
        await this.web.sendMessage({ nickname, text: content })
        if (options.record !== false) this.engine.recordOutbound(uid, content)
        this.sentCount += 1
        this.logger.info(
          options.kind === 'opener'
            ? '已通过网页版发送窗口期开场消息'
            : options.kind === 'end-notice'
              ? '已通过网页版发送窗口期结束语'
              : options.kind === 'reply'
                ? '已通过网页版发送自动回复'
                : '已通过网页版发送私信',
          `to=${uid} text=${oneLine(content, 60)}`,
        )
        return { statusCode: 0, serverMessageId: '', channel: 'web', review: false }
      } catch (error) {
        const message = messageOf(error)
        this.logger.warn('网页版发送失败', message)
        if (webSettings.sendChannel === 'web') throw new Error(`网页版发送失败：${message}`)
      }
    }
    const address = await this.resolveAddress(uid)
    this.rememberAddress(uid, address)
    const result = await account.client.sendText(address, content)
    // 10502 means the message was accepted but is still under content review;
    // 10509 is an active block (content, recipient privacy or rate risk). Other
    // check/status codes are generic rejections.
    const statusCode = Number(result?.statusCode ?? 0)
    const checkCode = Number(result?.checkCode ?? 0)
    const serverMessageId = String(result?.serverMessageId ?? '')
    const statusMsg = String(result?.statusMsg ?? '')
    const reviewing = checkCode === 10502
    const accepted = statusCode === 0 && (reviewing || (checkCode === 0 && serverMessageId !== ''))
    if (!accepted) {
      const base = `statusCode=${statusCode}${checkCode !== 0 ? ` · checkCode=${checkCode}` : ''}${
        statusMsg !== '' && statusMsg !== 'OK' ? ` · ${statusMsg}` : ''
      }`
      let message
      let kind = 'rejected'
      const risks = riskyContentReasons(content)
      const riskNote = risks.length > 0 ? ` 本条内容检测到：${risks.join('、')}，建议先删掉这些内容再试。` : ''
      if (checkCode === 10509) {
        kind = 'blocked'
        message =
          `发送被抖音拦截（${base}）。可能原因：对方尚未回复/关注时的陌生人限制、内容触发审核、对方私信权限、或账号/设备被风控。` +
          '先用官方抖音 App 给对方发一条：App 也发不出去＝账号被限制（等风控解除）；App 能发＝换更日常的措辞或稍后重试。' +
          riskNote
      } else if (checkCode !== 0) {
        kind = 'content'
        message = `内容审核未通过（${base}）：这条内容被抖音审核拒绝，请修改措辞后再试。`
      } else {
        message = `抖音拒绝了这条消息（${base}）：常见原因是对方隐私设置/陌生人消息限制、账号风控或发送过于频繁。`
      }
      const error = new Error(message)
      error.sendFailure = { statusCode, checkCode, kind, serverMessageId }
      this.lastSendFailure = { at: nowIso(), uid, statusCode, checkCode, kind }
      if (kind === 'blocked') this.engine.noteBlocked(uid)
      this.logger.warn('私信发送被抖音拒绝', `to=${uid} statusCode=${statusCode} checkCode=${checkCode} kind=${kind}`)
      throw error
    }
    if (options.record !== false) this.engine.recordOutbound(uid, content)
    this.sentCount += 1
    if (reviewing) {
      this.logger.warn('消息已提交内容审核（10502），对方可能延迟可见', `to=${uid}`)
    }
    this.logger.info(
      options.kind === 'opener'
        ? '已发送窗口期开场消息'
        : options.kind === 'end-notice'
          ? '已发送窗口期结束语'
          : options.kind === 'reply'
            ? '已发送自动回复'
            : '已发送私信',
      `to=${uid} text=${oneLine(content, 60)}`,
    )
    return { statusCode, serverMessageId, review: reviewing }
  }

  async sendManual(uid, text) {
    const safe = String(text ?? '').trim()
    if (safe === '') throw new Error('消息内容为空')
    if (safe.length > 1000) throw new Error('消息太长（最多 1000 字）')
    return this.sendToTarget(uid, safe, { kind: 'manual' })
  }

  /** Pulls recent server history into the local transcript for context/memory. */
  async importHistory(uid, count = 40) {
    const account = this.activeAccount()
    if (account === undefined) throw new Error('尚未登录抖音')
    const address = await this.resolveAddress(uid)
    const history = (await account.client.getChatHistory(address, { count })) ?? []
    const transcript = this.store.loadTranscript(uid)
    const target = this.store.settings.targets[uid]
    const existingIds = new Set(transcript.messages.map((message) => message.id).filter(Boolean))
    let added = 0
    for (const item of history) {
      const id = String(item.msgId ?? '')
      if (id !== '' && existingIds.has(id)) continue
      const role = String(item.senderUid ?? '') === String(account.platformUid) ? 'assistant' : 'user'
      const createTime = normalizeCreateTime(item.createTime)
      transcript.messages.push({
        role,
        text: displayMessageText(item.content, 500),
        at: createTime > 0 ? new Date(createTime).toISOString() : nowIso(),
        ...(id !== '' ? { id } : {}),
      })
      if (id !== '') existingIds.add(id)
      added += 1
    }
    transcript.messages.sort((a, b) => Date.parse(a.at ?? '') - Date.parse(b.at ?? ''))
    transcript.nickname = target?.nickname ?? transcript.nickname
    this.store.saveTranscript(uid, transcript)
    if (added > 0) this.logger.info('已导入历史消息', `uid=${uid} count=${added}`)
    return { added, total: transcript.messages.length }
  }

  async chatView(uid) {
    const transcript = this.store.loadTranscript(uid)
    const memory = this.store.loadMemory(uid)
    const contact = this.contactFor(uid)
    const target = this.store.settings.targets[uid]
    return {
      uid,
      nickname: contact?.nickname ?? target?.nickname ?? transcript.nickname ?? '',
      contact: contact ?? null,
      selected: target !== undefined && target.selected !== false,
      messages: transcript.messages.slice(-60).map((message) => ({
        ...message,
        text: displayMessageText(message.text, 500),
      })),
      memory,
    }
  }

  async envCheck() {
    const checks = []
    const push = (id, label, status, detail, hint = '') => checks.push({ id, label, status, detail, hint })
    push('platform', '运行平台', 'ok', `${process.platform} ${process.arch} · Node ${process.version}`)
    push(
      'node',
      'Node 运行时',
      meetsNode(process.versions.node, 20, 19) ? 'ok' : 'warn',
      `当前 ${process.version}，SDK 要求 >= 20.19.0`,
      meetsNode(process.versions.node, 20, 19) ? '' : '请升级 DSH 内置 Node 或改用更新版本的 DSH',
    )
    const dataWritable = this.checkDataWritable()
    push('data', '数据目录可写', dataWritable.ok ? 'ok' : 'error', dataWritable.detail, dataWritable.hint)

    const resolvable = sdkResolvable()
    let imported = false
    let importError = ''
    if (resolvable) {
      try {
        const sdk = await this.sdk()
        imported = typeof sdk.createAccountManager === 'function'
        if (!imported) importError = '模块可解析但缺少 createAccountManager 导出'
      } catch (error) {
        importError = messageOf(error)
      }
    }
    push(
      'sdk',
      '抖音 SDK',
      imported ? 'ok' : 'error',
      imported
        ? `@alemonjs/douyin${sdkVersion() === '' ? '' : ` ${sdkVersion()}`} 已加载`
        : resolvable
          ? `加载失败：${importError}`
          : '未安装 @alemonjs/douyin',
      imported ? '' : '在插件目录执行：npm install --omit=dev',
    )

    const douyinReachable = await reachable('https://www.douyin.com/', 8000)
    push(
      'net-douyin',
      '抖音主站连通性',
      douyinReachable.ok ? 'ok' : 'error',
      douyinReachable.detail,
      douyinReachable.ok ? '' : '检查本机网络、代理或容器的 DNS/出网设置',
    )
    const imReachable = await reachable('https://imdesktop.douyin.com/', 8000)
    push(
      'net-im',
      '私信服务连通性',
      imReachable.ok ? 'ok' : 'warn',
      imReachable.detail,
      imReachable.ok ? '' : '私信长连接与登录都依赖该域名，请确认可直连',
    )

    const account = this.accountSnapshot()
    push(
      'account',
      '账号登录状态',
      account.uid === '' ? 'warn' : account.ws === 'connected' ? 'ok' : 'warn',
      account.uid === ''
        ? '未登录（可使用二维码或 Cookie 登录）'
        : `${account.nickname || account.uid} · 长连接 ${account.ws}`,
      account.uid === '' ? '' : account.ws === 'connected' ? '' : '等待长连接就绪，或重新登录',
    )

    if (account.uid !== '') {
      const active = this.activeAccount()
      let channelOk = false
      let channelDetail = '尚未建立账号会话'
      if (active !== undefined) {
        try {
          await active.client.getStrangerList({ count: 1 })
          channelOk = true
          channelDetail = '会话列表/发送共用的私信数据通道可用'
        } catch (error) {
          channelDetail = messageOf(error)
        }
      }
      push(
        'im-channel',
        '私信数据通道',
        channelOk ? 'ok' : 'error',
        channelDetail,
        channelOk
          ? ''
          : '该账号的抖音私信数据接口被拒绝（会话列表与发送共用此通道，长连接收消息不受影响）。可尝试重新扫码登录、稍后再试，或在插件目录升级 @alemonjs/douyin。',
      )
    }

    const webAvailability = await this.web.availability(this.store.settings.web?.browserPath ?? '')
    const webState = this.web.snapshot()
    const browserReady = webAvailability.playwright && webAvailability.browser.path !== ''
    push(
      'browser',
      '网页版发送通道',
      browserReady ? 'ok' : 'error',
      browserReady
        ? `浏览器：${webAvailability.browser.path}${webState.stateSaved ? '（已保存网页登录态）' : '（尚未扫码登录网页版）'}`
        : webAvailability.playwright
          ? '未找到 Chromium/Chrome/Edge'
          : 'playwright-core 未安装',
      browserReady
        ? webState.stateSaved
          ? ''
          : '在「登录 → 网页版通道」扫码登录后即可用于发送'
        : '插件目录执行 npm install --omit=dev；Debian 容器执行 apt-get install -y chromium，或用 DYM_BROWSER_PATH 指定浏览器路径',
    )

    const catalog = await this.llm.catalog()
    const selection = this.store.settings.model
    const modelOk = this.llm.modelUsable(selection)
    push(
      'llm',
      '模型服务',
      catalog.available && modelOk ? 'ok' : catalog.available ? 'warn' : 'error',
      catalog.available
        ? `已挂载 ${catalog.providers.length} 个供应商` +
          (modelOk ? `，已选 ${selection.provider}/${selection.model}` : '，尚未选择模型') +
          (modelOk && selection.reasoningEffort !== '' ? `，思考强度 ${selection.reasoningEffort}` : '')
        : catalog.error,
      catalog.available ? (modelOk ? '' : '在「模型与人设」中选择供应商与模型') : '先在 DSH 的模型设置里配置供应商',
    )

    const automation = this.store.settings.automation
    const clock = this.engine.clockState()
    push(
      'automation',
      '自动聊天',
      automation.enabled ? (clock.activeNow ? 'ok' : 'warn') : 'warn',
      automation.enabled ? `${clock.phaseText} · 已选用户 ${this.selectedTargets().length} 人` : '未开启',
      automation.enabled && this.selectedTargets().length === 0 ? '请在「私信列表」里勾选要自动聊天的用户' : '',
    )

    const ok = checks.every((check) => check.status !== 'error')
    return { ok, checkedAt: nowIso(), checks }
  }

  checkDataWritable() {
    try {
      mkdirSync(dataDir(), { recursive: true })
      const probe = join(dataDir(), `.write-probe-${process.pid}`)
      writeFileSync(probe, 'ok', 'utf8')
      unlinkSync(probe)
      return { ok: true, detail: `可写：${dataDir()}`, hint: '' }
    } catch (error) {
      return { ok: false, detail: `不可写：${messageOf(error)}`, hint: '检查 DSH_HOME 或 ~/.dsh 的目录权限' }
    }
  }

  async models() {
    const catalog = await this.llm.catalog()
    const current = this.store.settings.model
    const defaultSelection = this.llm.currentSelection()
    const selected = current.provider !== '' ? current : defaultSelection
    let reasoning = { efforts: [], defaultEffort: '' }
    let reasoningError = ''
    if (this.llm.modelUsable(selected)) {
      try {
        reasoning = await this.llm.modelReasoning(selected)
      } catch (error) {
        reasoningError = messageOf(error)
      }
    }
    return {
      ...catalog,
      selected,
      defaultSelection,
      reasoning,
      reasoningError,
    }
  }

  /** Reasoning-effort choices for an arbitrary provider/model pair. */
  async modelEfforts(provider, model) {
    if (typeof provider !== 'string' || provider === '' || typeof model !== 'string' || model === '') {
      return { ok: true, efforts: [], defaultEffort: '', error: '' }
    }
    try {
      const reasoning = await this.llm.modelReasoning({ provider, model })
      return { ok: true, ...reasoning, error: '' }
    } catch (error) {
      return { ok: true, efforts: [], defaultEffort: '', error: messageOf(error) }
    }
  }

  async testModel() {
    const selection = this.store.settings.model
    const text = await this.llm.generate({
      selection,
      system: this.store.settings.persona,
      user: '这是一次模型连通性测试。请用一句自然的中文打个招呼。',
      maxTokens: 80,
      temperature: 0.6,
    })
    return { ok: true, text }
  }

  snapshot() {
    return {
      ok: true,
      version: PLUGIN_VERSION,
      now: nowIso(),
      platform: {
        platform: process.platform,
        arch: process.arch,
        node: process.version,
        dshHome: dshHome(),
        dataDir: dataDir(),
      },
      account: this.accountSnapshot(),
      login: this.login.snapshot(),
      settings: this.store.settings,
      web: this.web.snapshot(),
      automation: this.engine.snapshot(),
      contacts: this.contactsView(),
      contactsUpdatedAt: this.contactsUpdatedAt,
      contactsError: this.contactsError,
      memories: this.store.listMemories().map((memory) => ({
        uid: memory.uid,
        nickname: memory.nickname,
        summary: memory.summary,
        facts: memory.facts,
        updatedAt: memory.updatedAt,
      })),
      runtime: {
        startedAt: this.startedAt,
        ws: this.wsState,
        wsError: this.wsError,
        sent: this.sentCount,
        lastError: this.engine.lastError,
        lastSendFailure: this.lastSendFailure ?? null,
        accountCount: this.accounts.length,
      },
      logs: this.logger.recent(100),
    }
  }

  updateSettings(patch) {
    let next = patch
    const modelPatch = patch?.model
    if (modelPatch !== null && typeof modelPatch === 'object') {
      const previous = this.store.settings.model
      const routeChanged =
        (modelPatch.provider !== undefined && modelPatch.provider !== previous.provider) ||
        (modelPatch.model !== undefined && modelPatch.model !== previous.model)
      // A reasoning effort belongs to one concrete model route; clear it when
      // the client switches route without naming a new effort.
      if (routeChanged && modelPatch.reasoningEffort === undefined) {
        next = { ...patch, model: { ...modelPatch, reasoningEffort: '' } }
      }
    }
    const settings = this.store.updateSettings(next)
    this.logger.info('已更新抖音私信设置', Object.keys(patch ?? {}).join(', '))
    return settings
  }

  async compressMemory(uid) {
    if (typeof uid !== 'string' || uid.trim() === '') throw new Error('缺少用户 uid')
    await this.importHistory(uid, 40).catch(() => undefined)
    const result = await this.engine.compressFor(uid, true)
    return {
      skipped: result.skipped,
      memory: result.memory,
    }
  }

  /** Manually lifts a send-block cooldown so the user can retry immediately. */
  clearBlocked(uid) {
    const target = String(uid ?? '').trim()
    if (target === '') throw new Error('缺少用户 uid')
    this.engine.clearBlocked(target)
    this.logger.info('已手动解除发送受限', `uid=${target}`)
    return { automation: this.engine.snapshot(), contacts: this.contactsView() }
  }
}

function meetsNode(version, major, minor) {
  const parts = String(version).split('.').map(Number)
  const currentMajor = parts[0] ?? 0
  const currentMinor = parts[1] ?? 0
  if (currentMajor !== major) return currentMajor > major
  return currentMinor >= minor
}

async function reachable(url, timeoutMs) {
  const started = Date.now()
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'Mozilla/5.0 (dsh-douyin-message env-check)' },
    })
    return {
      ok: response.status < 500,
      detail: `${url} → HTTP ${response.status}（${Date.now() - started}ms）`,
    }
  } catch (error) {
    return { ok: false, detail: `${url} → ${messageOf(error)}` }
  }
}

function normalizeCreateTime(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return 0
  return numeric < 1e12 ? numeric * 1000 : numeric
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function safeExists(path) {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Exported for tests: plugin version marker. */
export { PLUGIN_VERSION }
