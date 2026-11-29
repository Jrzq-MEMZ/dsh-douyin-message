import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { dataDir } from './paths.js'
import { nowIso, sleep } from './util.js'

const CHAT_URL = 'https://www.douyin.com/chat'
const HOME_URL = 'https://www.douyin.com/'
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000

const WIN_BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
]
const LINUX_BROWSERS = [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/microsoft-edge',
  '/snap/bin/chromium',
]

/**
 * Web channel: drives the real Douyin web client in a headless browser.
 *
 * The desktop-IM protocol send path is certificate-guarded and rejected by
 * Douyin risk control (checkCode 10509), while the web client signs requests
 * inside the page. This channel logs into the web client with a QR code (shown
 * in the settings page), mirrors the page as screenshots for auxiliary
 * verification, and persists the browser storage state.
 */
export class WebChannel {
  constructor({ logger }) {
    this.logger = logger
    this.dir = join(dataDir(), 'web')
    this.stateFile = join(this.dir, 'state.json')
    this.browser = undefined
    this.context = undefined
    this.page = undefined
    this.playwright = undefined
    this.phase = 'off'
    this.error = ''
    this.qr = null
    this.loggedIn = false
    this.pageUrl = ''
    this.startedAt = ''
    this.browserInfo = { path: '', source: '' }
    this.loginTask = undefined
    this.frameAt = ''
    this.queue = Promise.resolve()
  }

  snapshot() {
    return {
      phase: this.phase,
      error: this.error,
      loggedIn: this.loggedIn,
      qr: this.qr,
      pageUrl: this.pageUrl,
      stateSaved: existsSync(this.stateFile),
      browser: this.browserInfo,
      startedAt: this.startedAt,
      playwrightReady: this.playwrightReady === true,
    }
  }

  /** Resolve the Playwright module and a usable Chromium-family browser. */
  async availability(configuredPath = '') {
    let playwrightOk = false
    try {
      if (typeof import.meta.resolve === 'function') import.meta.resolve('playwright-core')
      playwrightOk = true
    } catch {
      playwrightOk = false
    }
    const browser = await this.detectBrowser(configuredPath)
    return { playwright: playwrightOk, browser }
  }

  async detectBrowser(configuredPath = '') {
    const candidates = []
    if (typeof process.env.DYM_BROWSER_PATH === 'string' && process.env.DYM_BROWSER_PATH.trim() !== '') {
      candidates.push({ path: process.env.DYM_BROWSER_PATH.trim(), source: 'env DYM_BROWSER_PATH' })
    }
    if (typeof configuredPath === 'string' && configuredPath.trim() !== '') {
      candidates.push({ path: configuredPath.trim(), source: '插件设置' })
    }
    if (process.platform === 'win32') {
      const local = process.env.LOCALAPPDATA
      if (local !== undefined) candidates.push({ path: join(local, 'Google/Chrome/Application/chrome.exe'), source: '默认路径' })
      for (const path of WIN_BROWSERS) candidates.push({ path, source: '默认路径' })
    } else if (process.platform === 'darwin') {
      candidates.push({ path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', source: '默认路径' })
      candidates.push({ path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', source: '默认路径' })
    } else {
      for (const path of LINUX_BROWSERS) candidates.push({ path, source: '默认路径' })
      for (const path of this.playwrightCacheBrowsers()) candidates.push({ path, source: 'Playwright 缓存' })
    }
    for (const candidate of candidates) {
      if (candidate.path !== '' && existsSync(candidate.path)) return candidate
    }
    return { path: '', source: '' }
  }

  playwrightCacheBrowsers() {
    const out = []
    try {
      const cache = join(homedir(), '.cache', 'ms-playwright')
      if (!existsSync(cache)) return out
      for (const name of readdirSync(cache)) {
        if (!name.startsWith('chromium-')) continue
        out.push(join(cache, name, 'chrome-linux', 'chrome'))
        out.push(join(cache, name, 'chrome-linux64', 'chrome'))
      }
    } catch {
      // ignore
    }
    return out
  }

  async loadPlaywright() {
    if (this.playwright !== undefined) return this.playwright
    try {
      this.playwright = await import('playwright-core')
      return this.playwright
    } catch (error) {
      throw new Error(
        `无法加载 playwright-core：${error instanceof Error ? error.message : String(error)}。` +
          '请在插件目录执行 npm install --omit=dev。',
      )
    }
  }

  async ensureBrowser(configuredPath = '') {
    if (this.browser !== undefined && this.context !== undefined && this.page !== undefined) return this.page
    this.phase = 'starting'
    this.error = ''
    const availability = await this.availability(configuredPath)
    if (!availability.playwright) throw new Error('playwright-core 未安装：请在插件目录执行 npm install --omit=dev')
    if (availability.browser.path === '') {
      this.phase = 'error'
      this.error =
        '未找到 Chromium/Chrome/Edge。Windows 安装 Edge/Chrome 即可；Debian 容器请安装 chromium（apt-get install -y chromium）或用 DYM_BROWSER_PATH 指定浏览器路径。'
      throw new Error(this.error)
    }
    this.browserInfo = availability.browser
    const playwright = await this.loadPlaywright()
    mkdirSync(this.dir, { recursive: true })
    let storageState
    if (existsSync(this.stateFile)) {
      try {
        storageState = JSON.parse(readFileSync(this.stateFile, 'utf8'))
      } catch {
        storageState = undefined
      }
    }
    this.browser = await playwright.chromium.launch({
      executablePath: availability.browser.path,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--disable-gpu',
        '--lang=zh-CN',
      ],
    })
    this.context = await this.browser.newContext({
      viewport: { width: 1360, height: 900 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      userAgent: USER_AGENT,
      ...(storageState === undefined ? {} : { storageState }),
    })
    this.page = await this.context.newPage()
    this.page.setDefaultTimeout(25000)
    return this.page
  }

  serialize(operation) {
    const run = this.queue.then(operation, operation)
    this.queue = run.catch(() => undefined)
    return run
  }

  async startLogin(configuredPath = '') {
    return this.serialize(async () => {
      if (this.phase === 'login' || this.phase === 'ready') return this.snapshot()
      this.phase = 'starting'
      this.error = ''
      this.qr = null
      this.startedAt = nowIso()
      try {
        const page = await this.ensureBrowser(configuredPath)
        await page.goto(CHAT_URL, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((error) => {
          this.logger.warn('打开抖音网页版失败', error instanceof Error ? error.message : String(error))
        })
        await sleep(3500)
        this.pageUrl = page.url()
        this.qr = await this.captureQr(page)
        this.phase = 'login'
        this.logger.info('网页版私信通道：等待扫码登录')
        this.loginTask = this.watchLogin()
          .catch((error) => {
            this.phase = 'error'
            this.error = error instanceof Error ? error.message : String(error)
            this.logger.error('网页版登录失败', this.error)
          })
          .finally(() => {
            this.loginTask = undefined
          })
        return this.snapshot()
      } catch (error) {
        this.phase = 'error'
        this.error = error instanceof Error ? error.message : String(error)
        throw error
      }
    })
  }

  /** Re-opens the login dialog and captures a fresh QR code. */
  async refreshQr() {
    if (this.page === undefined) return this.startLogin()
    return this.serialize(async () => {
      this.phase = 'login'
      this.error = ''
      this.qr = null
      await this.page.goto(CHAT_URL, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => undefined)
      await sleep(3000)
      this.pageUrl = this.page.url()
      this.qr = await this.captureQr(this.page)
      this.logger.info('网页版私信通道：二维码已刷新')
      if (this.loginTask === undefined) {
        this.loginTask = this.watchLogin()
          .catch((error) => {
            this.phase = 'error'
            this.error = error instanceof Error ? error.message : String(error)
          })
          .finally(() => {
            this.loginTask = undefined
          })
      }
      return this.snapshot()
    })
  }

  async watchLogin() {
    const deadline = Date.now() + LOGIN_TIMEOUT_MS
    while (Date.now() < deadline) {
      if (this.page === undefined) return
      if (this.phase !== 'login') return
      if (await this.isLoggedIn()) {
        this.loggedIn = true
        this.phase = 'ready'
        this.qr = null
        this.pageUrl = this.page.url()
        await this.saveState()
        this.logger.info('网页版私信通道：登录成功，浏览器状态已保存')
        return
      }
      await sleep(1500)
    }
    this.phase = 'error'
    this.error = '网页版扫码登录超时，请重新获取二维码'
  }

  async isLoggedIn() {
    try {
      const cookies = await this.context.cookies('https://www.douyin.com')
      const hasSession = cookies.some(
        (cookie) => ['sessionid', 'sessionid_ss', 'sid_tt'].includes(cookie.name) && cookie.value !== '',
      )
      if (!hasSession) return false
      const loginVisible = await this.page.evaluate(() => {
        const text = document.body.innerText
        return text.includes('扫码登录') || text.includes('登录后免费畅享高清视频')
      }).catch(() => false)
      return !loginVisible
    } catch {
      return false
    }
  }

  async captureQr(page) {
    // The login dialog renders the QR as an <img> or <canvas>; screenshot the
    // square element so the settings page can show it directly.
    const box = await page
      .evaluate(() => {
        const candidates = []
        for (const element of document.querySelectorAll('img,canvas')) {
          const rect = element.getBoundingClientRect()
          if (rect.width < 100 || rect.height < 100) continue
          if (Math.abs(rect.width - rect.height) > 28) continue
          if (rect.top < 0 || rect.left < 0) continue
          candidates.push({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })
        }
        candidates.sort((a, b) => b.width - a.width)
        return candidates[0] ?? null
      })
      .catch(() => null)
    if (box !== null) {
      try {
        const buffer = await page.screenshot({
          clip: { x: Math.max(0, box.x - 10), y: Math.max(0, box.y - 10), width: box.width + 20, height: box.height + 20 },
          type: 'png',
        })
        return {
          dataUrl: `data:image/png;base64,${buffer.toString('base64')}`,
          at: nowIso(),
          source: 'element',
        }
      } catch {
        // fall through to a full-page screenshot
      }
    }
    return null
  }

  async saveState() {
    try {
      const state = await this.context.storageState()
      mkdirSync(this.dir, { recursive: true })
      const tmp = `${this.stateFile}.${process.pid}.tmp`
      writeFileSync(tmp, `${JSON.stringify(state)}\n`, 'utf8')
      try {
        chmodSync(tmp, 0o600)
      } catch {
        // best effort on non-POSIX filesystems
      }
      renameSync(tmp, this.stateFile)
    } catch (error) {
      this.logger.warn('保存网页版浏览器状态失败', error instanceof Error ? error.message : String(error))
    }
  }

  async logout() {
    return this.serialize(async () => {
      this.loggedIn = false
      this.phase = 'off'
      this.qr = null
      this.error = ''
      try {
        if (this.context !== undefined) await this.context.clearCookies()
      } catch {
        // ignore
      }
      try {
        if (existsSync(this.stateFile)) writeFileSync(this.stateFile, '', 'utf8')
      } catch {
        // ignore
      }
      if (this.page !== undefined) await this.page.goto(HOME_URL, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => undefined)
      return this.snapshot()
    })
  }

  /** Reopens the chat page and reports the current URL (for debugging). */
  async openChat() {
    return this.serialize(async () => {
      const page = await this.ensureBrowser()
      await page.goto(CHAT_URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await sleep(2500)
      this.pageUrl = page.url()
      return { url: this.pageUrl, loggedIn: await this.isLoggedIn() }
    })
  }

  /** Opens the web chat page (relaunching from saved state when needed). */
  async ensureChatPage() {
    const page = await this.ensureBrowser()
    if (!page.url().includes('/chat')) {
      await page.goto(CHAT_URL, { waitUntil: 'domcontentloaded', timeout: 60000 })
    }
    await page
      .locator('[data-e2e="conversation-item"]')
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .catch(() => undefined)
    await sleep(1200)
    this.pageUrl = page.url()
    if (!(await this.isLoggedIn())) {
      this.loggedIn = false
      this.phase = 'login'
      throw new Error('网页版未登录或登录已失效：请先在「登录 → 网页版发送通道」里扫码登录')
    }
    this.loggedIn = true
    this.phase = 'ready'
    return page
  }

  /** Opens the conversation whose title matches the nickname (with search fallback). */
  async openConversation(page, nickname) {
    const name = String(nickname ?? '').trim()
    if (name === '') return false
    const tryClick = async (items) => {
      const count = await items.count()
      for (let index = 0; index < count; index += 1) {
        const item = items.nth(index)
        const titles = item.locator('[class*="ConversationItemtitle"]')
        const titleCount = await titles.count()
        for (let t = 0; t < titleCount; t += 1) {
          const title = titles.nth(t)
          const text = (await title.innerText().catch(() => '')).trim()
          const firstLine = text.split('\n')[0].trim()
          if (firstLine === name || (name.length > 1 && firstLine.includes(name))) {
            await title.click({ force: true })
            await sleep(2500)
            return true
          }
        }
      }
      return false
    }
    const items = page.locator('[data-e2e="conversation-item"]')
    await items.first().waitFor({ state: 'visible', timeout: 12000 }).catch(() => undefined)
    if (await tryClick(items)) return true
    const search = page.locator('input.semi-input').first()
    if ((await search.count()) > 0) {
      await search.click().catch(() => undefined)
      await search.fill(name).catch(() => undefined)
      await sleep(2200)
      if (await tryClick(items)) return true
    }
    const titles = await items
      .locator('[class*="ConversationItemtitle"]')
      .allInnerTexts()
      .catch(() => [])
    this.logger.warn('网页版会话列表未匹配到联系人', `want=${name} have=${titles.slice(0, 12).join(',')}`)
    throw new Error(`网页版会话列表里没找到「${name}」，请先在网页版里打开一次该会话，或确认昵称与网页版一致`)
  }

  /**
   * Sends a private message through the real web client: opens the peer's
   * conversation, types into the Slate editor and clicks the send button.
   */
  async sendMessage({ nickname, text }) {
    const content = String(text ?? '').trim()
    if (content === '') throw new Error('消息内容为空')
    return this.serialize(async () => {
      const page = await this.ensureChatPage()
      const name = String(nickname ?? '').trim()
      if (name === '') throw new Error('网页版发送缺少联系人昵称，无法定位会话')
      await this.openConversation(page, name)
      const editor = page.locator('.messageEditorinputArea[contenteditable="true"]').first()
      if ((await editor.count()) === 0) {
        throw new Error('网页版聊天输入框未出现：请先在网页版打开一个会话后重试')
      }
      await editor.waitFor({ state: 'visible', timeout: 15000 })
      await editor.click({ force: true })
      await sleep(300)
      await page.keyboard.press('Control+A').catch(() => undefined)
      await page.keyboard.press('Backspace').catch(() => undefined)
      // insertText avoids an IME composition session, which would swallow Enter.
      await page.keyboard.insertText(content).catch(() => undefined)
      await sleep(300)
      const readEditor = () =>
        editor
          .evaluate((el) => (el.textContent ?? '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').trim())
          .catch(() => '')
      let typed = await readEditor()
      if (typed === '') {
        await editor.evaluate((el, value) => {
          el.focus()
          document.execCommand('insertText', false, value)
        }, content)
        await sleep(300)
        typed = await readEditor()
      }
      if (typed === '') throw new Error('网页版输入框没有接收到文字，请重试')
      const responsePromise = page
        .waitForResponse((response) => /\/v1\/message\/send/.test(response.url()), { timeout: 10000 })
        .catch(() => null)
      // The Slate editor sends on Enter; the publish button is a fallback.
      await page.keyboard.press('Enter').catch(() => undefined)
      const response = await responsePromise
      await sleep(1200)
      let remaining = await readEditor()
      if (remaining !== '') {
        const sendButton = page.locator('.e2e-send-msg-btn').first()
        if ((await sendButton.count()) > 0) {
          await sendButton.click({ force: true }).catch(() => undefined)
          await sleep(1000)
          remaining = await readEditor()
        }
        if (remaining !== '') {
          await editor.click({ force: true }).catch(() => undefined)
          await page.keyboard.press('Enter').catch(() => undefined)
          await sleep(1200)
          remaining = await readEditor()
        }
      }
      if (response !== null && response.status() >= 400) {
        throw new Error(`网页版发送返回 HTTP ${response.status()}`)
      }
      if (remaining !== '') {
        throw new Error('网页版发送未确认：消息仍停留在输入框，请打开网页画面检查是否被验证拦截')
      }
      this.logger.info('网页版已发送私信', `to=${name} text=${content.slice(0, 40)}`)
      return { channel: 'web', status: response === null ? 0 : response.status(), remaining }
    })
  }

  /** One viewport screenshot for the settings-page mirror. */
  async frame() {    if (this.page === undefined) throw new Error('网页版通道未启动')
    const buffer = await this.page.screenshot({ type: 'jpeg', quality: 60 })
    this.frameAt = nowIso()
    return {
      dataUrl: `data:image/jpeg;base64,${buffer.toString('base64')}`,
      width: 1360,
      height: 900,
      at: this.frameAt,
      url: this.page.url(),
    }
  }

  /** Forwards a normalized click (0..1 of the viewport) to the page. */
  async click(xRatio, yRatio) {
    if (this.page === undefined) throw new Error('网页版通道未启动')
    const x = Math.round(Math.min(0.999, Math.max(0.001, Number(xRatio))) * 1360)
    const y = Math.round(Math.min(0.999, Math.max(0.001, Number(yRatio))) * 900)
    await this.page.mouse.click(x, y)
    return { x, y }
  }

  async type(text) {
    if (this.page === undefined) throw new Error('网页版通道未启动')
    await this.page.keyboard.type(String(text ?? ''), { delay: 80 })
    return { typed: String(text ?? '').length }
  }

  async key(key) {
    if (this.page === undefined) throw new Error('网页版通道未启动')
    await this.page.keyboard.press(String(key ?? 'Enter'))
    return { key: String(key ?? 'Enter') }
  }

  async stop() {
    try {
      if (this.phase === 'ready') await this.saveState()
    } catch {
      // ignore
    }
    this.phase = 'off'
    try {
      if (this.page !== undefined) await this.page.close()
    } catch {
      // ignore
    }
    try {
      if (this.context !== undefined) await this.context.close()
    } catch {
      // ignore
    }
    try {
      if (this.browser !== undefined) await this.browser.close()
    } catch {
      // ignore
    }
    this.page = undefined
    this.context = undefined
    this.browser = undefined
  }
}
