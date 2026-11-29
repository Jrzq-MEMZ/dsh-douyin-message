import { join } from 'node:path'
import { accountDir } from './paths.js'
import { nowIso } from './util.js'

const QR_LOGIN_TIMEOUT_MS = 5 * 60 * 1000

/**
 * Owns the Douyin account session: QR login with auxiliary verification,
 * SMS/password second factor, cookie import and sign-out.
 *
 * The underlying SDK streams the QR payload, the local official-verification
 * page URL and MFA challenges through callbacks; this class turns them into a
 * pollable snapshot the settings page renders.
 */
export class LoginController {
  constructor({ sdk, logger, onAccountReady }) {
    this.sdk = sdk
    this.logger = logger
    this.onAccountReady = onAccountReady
    this.manager = undefined
    this.abort = undefined
    this.mfaResolver = undefined
    this.state = {
      phase: 'idle',
      status: '',
      qr: null,
      verifyUrl: '',
      mfa: null,
      error: '',
      startedAt: '',
      updatedAt: '',
      account: null,
      busy: false,
    }
  }

  snapshot() {
    return {
      phase: this.state.phase,
      status: this.state.status,
      qr: this.state.qr,
      verifyUrl: this.state.verifyUrl,
      mfa: this.state.mfa,
      error: this.state.error,
      startedAt: this.state.startedAt,
      updatedAt: this.state.updatedAt,
      account: this.state.account,
      busy: this.state.busy,
    }
  }

  setState(patch) {
    this.state = { ...this.state, ...patch, updatedAt: nowIso() }
  }

  async ensureManager() {
    if (this.manager !== undefined) return this.manager
    const { createAccountManager } = await this.sdk()
    this.manager = createAccountManager({ accountsDir: accountDir() })
    return this.manager
  }

  accountSummary(account) {
    if (account === null || account === undefined) return null
    let record
    try {
      record = this.manager?.store?.load(account.platformUid)
    } catch {
      record = undefined
    }
    return {
      uid: String(account.platformUid ?? ''),
      nickname: account.config?.name ?? record?.screenName ?? record?.userData?.screen_name ?? '',
      avatar: record?.userData?.avatar_url ?? '',
    }
  }

  async restore() {
    const manager = await this.ensureManager()
    try {
      await manager.restore()
    } catch (error) {
      // The SDK warms up each saved account and rethrows the first failure;
      // sessions already built stay usable, so wire whatever exists.
      this.logger.warn('账号会话预热失败，继续使用已加载的会话', errorText(error))
    }
    const accounts = [...manager.accounts.values()]
    for (const account of accounts) {
      this.onAccountReady?.(account, 'restore')
    }
    return accounts.map((account) => this.accountSummary(account))
  }

  async startQr() {
    if (this.state.phase === 'starting' || this.state.phase === 'waiting' || this.state.phase === 'scanned' || this.state.phase === 'verifying' || this.state.phase === 'mfa') {
      return this.snapshot()
    }
    this.cancel({ silent: true })
    const manager = await this.ensureManager()
    const controller = new AbortController()
    this.abort = controller
    this.setState({
      phase: 'starting',
      status: '',
      qr: null,
      verifyUrl: '',
      mfa: null,
      error: '',
      startedAt: nowIso(),
      busy: true,
    })
    this.logger.info('开始抖音扫码登录')

    const run = async () => {
      try {
        const account = await manager.loginByQr({
          signal: controller.signal,
          timeoutMs: QR_LOGIN_TIMEOUT_MS,
          onQr: (info) => {
            const expiresAt = normalizeExpire(info?.expireTime)
            this.setState({
              phase: 'waiting',
              status: 'new',
              qr: {
                dataUrl: toDataUrl(info?.qrcodeBase64 ?? ''),
                expiresAt,
                indexUrl: typeof info?.qrcodeIndexUrl === 'string' ? info.qrcodeIndexUrl : '',
              },
            })
            this.logger.info('二维码已获取，等待手机扫码')
          },
          onStatus: (status) => {
            const value = String(status ?? '')
            const phase =
              value === 'scanned'
                ? 'scanned'
                : value === 'confirmed'
                  ? 'starting'
                  : value === 'expired'
                    ? 'expired'
                    : 'waiting'
            this.setState({ status: value, phase })
            if (value === 'scanned') this.logger.info('已扫码，等待手机端确认')
            if (value === 'expired') this.logger.warn('二维码已过期')
          },
          onVerifyUrl: (url) => {
            this.setState({ phase: 'verifying', verifyUrl: String(url ?? '') })
            this.logger.info('登录触发了官方安全验证，请在验证页完成滑块')
          },
          onMfa: (info) => this.waitForMfa(info),
        })
        if (controller.signal.aborted) return
        this.setState({
          phase: 'success',
          qr: null,
          verifyUrl: '',
          mfa: null,
          busy: false,
          account: this.accountSummary(account),
          status: 'confirmed',
        })
        this.logger.info('抖音登录成功', `uid=${account.platformUid}`)
        this.onAccountReady?.(account, 'qr')
      } catch (error) {
        if (controller.signal.aborted) {
          this.setState({ phase: 'idle', qr: null, verifyUrl: '', mfa: null, busy: false })
          return
        }
        const message = errorText(error)
        this.setState({
          phase: 'error',
          error: message,
          qr: null,
          verifyUrl: '',
          mfa: null,
          busy: false,
        })
        this.logger.error('抖音登录失败', message)
      } finally {
        if (this.abort === controller) this.abort = undefined
      }
    }

    this.pending = run()
    return this.snapshot()
  }

  waitForMfa(info) {
    const kind = info?.kind === 'password' ? 'password' : 'sms'
    this.setState({
      phase: 'mfa',
      mfa: { kind, maskedMobile: String(info?.maskedMobile ?? '') },
      busy: true,
    })
    this.logger.info(kind === 'password' ? '登录需要账号密码二次验证' : '登录需要短信验证码')
    return new Promise((resolve, reject) => {
      this.mfaReject = reject
      this.mfaResolver = (value) => {
        this.mfaResolver = undefined
        this.mfaReject = undefined
        this.setState({ mfa: null, phase: 'starting', busy: true })
        resolve(value)
      }
      this.abort?.signal.addEventListener(
        'abort',
        () => {
          const rejectFn = this.mfaReject
          this.mfaResolver = undefined
          this.mfaReject = undefined
          rejectFn?.(new Error('登录已取消'))
        },
        { once: true },
      )
    })
  }

  submitMfa(value) {
    const text = String(value ?? '').trim()
    if (text === '') throw new Error('请输入验证码或密码')
    if (this.mfaResolver === undefined) throw new Error('当前没有等待中的二次验证')
    this.mfaResolver(text)
    return this.snapshot()
  }

  cancel({ silent = false } = {}) {
    const hadSession =
      this.abort !== undefined ||
      this.state.phase === 'starting' ||
      this.state.phase === 'waiting' ||
      this.state.phase === 'scanned' ||
      this.state.phase === 'verifying' ||
      this.state.phase === 'mfa'
    this.mfaReject?.(new Error('登录已取消'))
    this.mfaReject = undefined
    this.mfaResolver = undefined
    try {
      this.abort?.abort()
    } catch {
      // ignore
    }
    this.abort = undefined
    if (hadSession && !silent) this.logger.info('已取消抖音登录')
    this.setState({
      phase: this.state.phase === 'success' ? 'success' : 'idle',
      qr: null,
      verifyUrl: '',
      mfa: null,
      busy: false,
      error: '',
    })
    return this.snapshot()
  }

  /** Imports a browser cookie string as an authorized desktop-IM session. */
  async loginWithCookie(cookie) {
    const raw = String(cookie ?? '').trim()
    if (raw === '') throw new Error('请先粘贴抖音网页 Cookie')
    if (raw.length < 20) throw new Error('Cookie 太短，请粘贴完整的 Cookie')
    if (/\r|\n/.test(raw) && !/;/.test(raw)) throw new Error('Cookie 格式不正确，应为 key=value; key=value 的形式')
    const manager = await this.ensureManager()
    const sdk = await this.sdk()
    this.cancel({ silent: true })
    this.setState({ phase: 'importing', busy: true, error: '', mfa: null, qr: null, verifyUrl: '' })
    this.logger.info('尝试使用 Cookie 登录抖音')
    try {
      const http = new sdk.DouyinHttp({ initialCookies: raw })
      await sdk.setupDesktopDevice(join(accountDir(), 'device.json'), http).catch(() => undefined)
      await sdk.desktopTtwidCheck(http).catch(() => undefined)
      await sdk.runPassportWarmup(http).catch(() => undefined)
      let profile
      let profileError = ''
      try {
        profile = await sdk.fetchDesktopSelfProfile(http)
      } catch (error) {
        profileError = errorText(error)
      }
      // uid must come from the cookie jar: the profile JSON is parsed with
      // Number precision, which truncates 19-digit uids.
      const uid = readUid(http) || validUid(profile?.uid) || parseUidFromCookie(raw)
      if (uid === '') {
        throw new Error('Cookie 中没有可识别的 uid_tt，请确认复制的是已登录抖音网页的完整 Cookie')
      }
      const account = manager.importSession(
        {
          platformUid: uid,
          cookies: http.getCookies(),
          userData: {
            user_id_str: uid,
            ...(profile?.nickname ? { screen_name: profile.nickname } : {}),
            ...(profile?.avatar ? { avatar_url: profile.avatar } : {}),
          },
        },
        undefined,
      )
      this.setState({
        phase: 'success',
        busy: false,
        status: 'cookie',
        account: this.accountSummary(account),
      })
      this.logger.info('Cookie 登录成功', `uid=${uid}${profileError === '' ? '' : `（资料接口提示：${profileError}）`}`)
      this.onAccountReady?.(account, 'cookie')
      return this.snapshot()
    } catch (error) {
      const message = errorText(error)
      this.setState({ phase: 'error', busy: false, error: message })
      this.logger.error('Cookie 登录失败', message)
      throw new Error(message)
    }
  }

  logout(uid) {
    const manager = this.manager
    if (manager === undefined) return
    const targets = uid === undefined || uid === '' ? [...manager.accounts.keys()] : [String(uid)]
    for (const target of targets) {
      manager.logout(target)
      this.logger.info('已退出抖音账号', `uid=${target}`)
    }
    this.setState({ phase: 'idle', account: null, qr: null, verifyUrl: '', mfa: null, error: '' })
  }

  stop() {
    this.cancel({ silent: true })
    try {
      this.manager?.stop()
    } catch {
      // ignore
    }
    this.manager = undefined
  }
}

function normalizeExpire(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return new Date(Date.now() + 3 * 60 * 1000).toISOString()
  const ms = numeric < 1e12 ? numeric * 1000 : numeric
  return new Date(ms).toISOString()
}

function toDataUrl(base64) {
  const value = String(base64 ?? '').trim()
  if (value === '') return ''
  if (value.startsWith('data:')) return value
  return `data:image/png;base64,${value}`
}

function validUid(value) {
  const text = String(value ?? '').trim()
  return /^[1-9]\d{4,24}$/.test(text) ? text : ''
}

function readUid(http) {
  try {
    const jar = http?.jar
    if (jar !== undefined && typeof jar.get === 'function') {
      for (const name of ['uid_tt', 'uid_tt_ss']) {
        const raw = jar.get(name)
        if (typeof raw !== 'string' || raw === '') continue
        let decoded = raw
        try {
          decoded = decodeURIComponent(raw)
        } catch {
          decoded = raw
        }
        const uid = validUid(decoded)
        if (uid !== '') return uid
      }
    }
  } catch {
    // fall through to the cookie-string parser
  }
  return ''
}

export function parseUidFromCookie(cookie) {
  const text = String(cookie ?? '')
  for (const name of ['uid_tt_ss', 'uid_tt', 'uid']) {
    const match = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(text)
    if (match) {
      let value = match[1].trim()
      try {
        value = decodeURIComponent(value)
      } catch {
        // keep the raw value
      }
      const uid = validUid(value)
      if (uid !== '') return uid
    }
  }
  return ''
}

function errorText(error) {
  if (error instanceof Error) {
    const cause = typeof error.cause === 'object' && error.cause !== null && 'message' in error.cause
      ? ` (${String(error.cause.message)})`
      : ''
    return `${error.message}${cause}`
  }
  return String(error)
}
