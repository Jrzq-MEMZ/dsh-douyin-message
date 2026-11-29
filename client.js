window.__ModuleLoader__.load({
  id: 'dsh-douyin-message',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback } = React

    const NS = 'dsh-douyin-message'
    const API = '/douyin-message'

    /* ------------------------------------------------------------------ *
     * Locale dictionaries
     * ------------------------------------------------------------------ */
    const zh = {
      nav: '抖音私信',
      title: '抖音私信',
      subtitle: '接管抖音私信：扫码/Cookie 登录、辅助验证、模型与人设、私信选人、全天或窗口期自动聊天、长期记忆。',
      tabLogin: '登录',
      tabEnv: '环境检查',
      tabModel: '模型与人设',
      tabContacts: '私信列表',
      tabAuto: '自动聊天',
      tabMemory: '长期记忆',
      account: '账号',
      notLoggedIn: '未登录',
      loggedOut: '未登录抖音账号',
      logout: '退出登录',
      logoutConfirm: '确认退出？',
      cancel: '取消',
      refresh: '刷新',
      save: '保存',
      saved: '已保存',
      saving: '保存中…',
      loading: '加载中…',
      loadFailed: '加载失败',
      copy: '复制',
      copied: '已复制',
      openInNewTab: '在新标签页打开',
      loginHintLoggedOut: '请使用下方二维码或 Cookie 登录抖音账号。',
      qrTitle: '扫码登录',
      reLoginQr: '重新扫码 / 切换账号',
      qrHint: '用手机抖音 App 扫描下方二维码；扫码后请在手机上确认登录。',
      startQr: '获取二维码',
      refreshQr: '重新获取二维码',
      qrExpired: '二维码已过期，请重新获取。',
      qrWaiting: '等待扫码…',
      qrScanned: '已扫码，请在手机上确认',
      qrConfirmed: '登录成功，正在建立私信连接…',
      qrError: '登录失败',
      qrStarting: '正在获取二维码…',
      qrExpiresAt: '过期时间',
      cookieTitle: 'Cookie 登录',
      cookieHint: '适用于已登录抖音网页版的情况。打开 douyin.com 登录后，在开发者工具 → 网络 → 任意请求 → 请求头里复制整段 Cookie 粘贴到这里。Cookie 只保存在本机插件数据目录。',
      cookiePlaceholder: '粘贴完整 Cookie，例如：ttwid=...; sessionid=...; ...',
      cookieLogin: '使用 Cookie 登录',
      webTitle: '网页版发送通道',
      webHint: '协议直发被抖音风控拦截时，用无头浏览器登录网页版抖音，由网页端真实发送。登录需要手机扫码；网页画面会镜像到下方，可用于辅助验证。',
      webPhaseOff: '未启动',
      webPhaseStarting: '启动浏览器…',
      webPhaseLogin: '等待扫码',
      webPhaseReady: '已登录',
      webPhaseError: '失败',
      webStart: '启动网页登录',
      webRefresh: '刷新二维码',
      webCancel: '关闭浏览器',
      webLogout: '退出网页登录',
      webOpenChat: '打开私信页',
      webShowFrame: '显示网页画面',
      webHideFrame: '隐藏网页画面',
      webQrHint: '用抖音 App 扫描下方二维码登录网页版（与协议登录相互独立）。',
      webClickHint: '可以在画面上点击（用于关闭弹窗/滑块）；需要输入时先点一下网页里的输入框，再在下方输入内容并发送。',
      webTypePlaceholder: '输入要填到网页里的文字…',
      webTypeSend: '输入到网页',
      webPressEnter: '回车',
      webBrowser: '浏览器',
      webLoginState: '网页登录态',
      webStateSaved: '已保存',
      webStateMissing: '未登录',
      webBrowserPath: '浏览器路径',
      webBrowserPathHint: '默认自动查找 Edge/Chrome/Chromium；Debian 容器可 apt-get install -y chromium，或填 /usr/bin/chromium。',
      webDockerHint: 'Docker 也可用：容器需能出网访问抖音，$DSH_HOME/douyin-message 挂持久卷保存网页登录态。',
      webSendChannel: '发送通道',
      webChannelAuto: '自动（网页优先，失败回退协议）',
      webChannelProtocol: '仅协议',
      webChannelWeb: '仅网页版',
      cookieInvalid: 'Cookie 无效或已过期',
      verifyTitle: '辅助验证',
      verifyHint: '抖音触发了官方安全验证。请在下框中拖动滑块完成验证；若下方框加载不出来，请点击「在新标签页打开」完成验证，验证成功后本页会自动继续登录。',
      verifyNoUrl: '当前没有待完成的验证',
      mfaTitle: '二次验证',
      smsCode: '短信验证码',
      password: '账号密码',
      submitMfa: '提交',
      mfaHint: '抖音要求额外验证，请输入收到的验证码或账号密码。',
      envTitle: '环境检查',
      envHint: '检查运行时、网络、SDK、账号、模型与自动聊天配置是否能正常工作。',
      runCheck: '运行检查',
      checkedAt: '检查时间',
      checkOk: '正常',
      checkWarn: '注意',
      checkError: '异常',
      allGood: '全部通过',
      hasProblems: '存在异常项',
      modelTitle: '模型与人设',
      modelHint: '自动回复使用 DSH 已配置的模型供应商，无需在这里填写 API Key。',
      provider: '供应商',
      model: '模型',
      currentDefault: '当前会话默认模型',
      useDefault: '使用默认',
      persona: '人设',
      personaHint: '描述这个账号以什么身份、什么性格聊天。这段文字会作为系统提示词的一部分。',
      replyStyle: '回复风格',
      replyStyleHint: '例如：口语化、简短、不用 Markdown、每次只回 1-2 句。',
      testModel: '测试模型',
      testing: '测试中…',
      testResult: '模型回复',
      contactsTitle: '私信列表',
      contactsHint: '刷新后从抖音拉取好友与陌生人会话，勾选需要自动聊天的用户。',
      contactSearch: '搜索昵称或 uid',
      refreshContacts: '刷新列表',
      noContacts: '还没有会话。可先刷新列表，或等对方发来私信。',
      selectedCount: '已选',
      select: '选为自动聊天对象',
      unread: '未读',
      lastMessage: '最后消息',
      chatPreview: '会话预览',
      importHistory: '导入最近历史',
      compressMemory: '压缩为长期记忆',
      manualSend: '手动发送',
      manualSendPlaceholder: '输入要发送的内容，回车发送',
      send: '发送',
      emptyChat: '还没有本地聊天记录',
      autoTitle: '自动聊天',
      autoHint: '开启后会自动回复所选用户。窗口期模式还会在每天窗口期开始时发送一条开场消息，结束时发送结束语。',
      enableAuto: '启用自动聊天',
      autoWarning: '自动聊天会向已选用户真实发送抖音私信，请确认人设、对象与窗口期后再保存。',
      modeAllDay: '全天',
      modeWindow: '窗口期',
      allDayHint: '全天保持自动回复，不发送开场/结束消息。',
      windowHint: '每天在窗口期内自动回复，并发送开场与结束语。',
      windowStart: '窗口开始',
      windowEnd: '窗口结束',
      opener: '每日开场消息',
      openerHint: '窗口期开始时发给每个已选用户。',
      endNotice: '窗口期结束语',
      endNoticeHint: '窗口期结束时发给每个已选用户。',
      pacing: '回复节奏',
      minDelay: '最短延迟(ms)',
      maxDelay: '最长延迟(ms)',
      maxReplyChars: '回复最大字数',
      autoMemory: '自动压缩长期记忆',
      compressEvery: '每 N 条消息压缩一次',
      statSent: '已发送',
      statReplies: '自动回复',
      statOpeners: '开场',
      statEndNotices: '结束语',
      statCompressed: '记忆压缩',
      statBlocked: '被拦截',
      status: '运行状态',
      activeNow: '当前生效',
      inactive: '当前不生效',
      phase: '阶段',
      lastOpener: '最近开场',
      lastEnd: '最近结束',
      todayOpenerSent: '今日开场',
      yes: '已发送',
      no: '未发送',
      sendOpenerNow: '立即发送今日开场',
      logs: '运行日志',
      noLogs: '暂无日志',
      targetCount: '自动聊天对象',
      targetMissing: '还没有选择自动聊天对象，请到「私信列表」勾选',
      unsaved: '有未保存修改',
      memoryTitle: '长期记忆',
      memoryHint: '聊天记录达到阈值或手动压缩后，会生成每个用户的长期记忆摘要，供后续聊天使用。',
      noMemory: '还没有长期记忆。先聊天或手动压缩一次。',
      updatedAt: '更新时间',
      facts: '关键事实',
      memoryEmpty: '暂无摘要',
      loginStatusIdle: '空闲',
      loginStatusStarting: '正在启动',
      loginStatusWaiting: '等待扫码',
      loginStatusScanned: '已扫码',
      loginStatusVerifying: '辅助验证中',
      loginStatusMfa: '等待二次验证',
      loginStatusImporting: '导入 Cookie',
      loginStatusSuccess: '登录成功',
      loginStatusError: '登录失败',
      loginStatusExpired: '二维码已过期',
      sec: '秒',
      uid: 'uid',
      kindFriend: '好友',
      kindStranger: '陌生人',
      kindSaved: '已保存',
      kindRecent: '最近私信',
      sendBlocked: '发送受限',
      unblockSend: '解除发送受限',
      addUser: '添加',
      manualAddPlaceholder: '手动添加：输入对方数字 uid',
      manualAddHint: '数字 uid 可在对方抖音主页/分享链接里找到；对方先给你发过消息后最稳妥。',
      contactsUnavailableHint: '抖音暂时拒绝了会话列表接口（常见于风控或会话信任等级不足）。可以：等对方先发来一条私信（会自动出现在列表里）、重新扫码登录，或手动添加 uid。',
      contactsUnavailableTitle: '会话列表接口被抖音拒绝，已启用本地兜底',
      waitingPeerMessage: '等对方发来消息后即可发送',
      dataDir: '数据目录',
      wsOff: '未连接',
      wsConnecting: '连接中',
      wsConnected: '已连接',
      wsError: '连接错误',
      processError: '操作失败',
      loginRequired: '请先登录抖音账号',
      confirmSendOpener: '今日开场消息已发送过，仍要再发一次吗？',
      confirm: '确认发送',
      close: '关闭',
      savingSettings: '设置已保存',
      modelUnselected: '未选择',
      reasoningEffort: '思考强度',
      defaultEffort: '默认（模型自带）',
      noReasoning: '当前模型不支持选择思考强度',
      invalidEffort: '当前模型不支持',
      testHyphen: '—',
      browserOpenHint: '如果验证框空白，说明页面禁止嵌入，请用新标签页完成验证。',
      qrOpenHint: '二维码由抖音官方接口下发，3 分钟内有效。',
    }

    const en = {
      nav: 'Douyin messages',
      title: 'Douyin messages',
      subtitle:
        'Take over Douyin DMs: QR/cookie sign-in, auxiliary verification, model and persona, contact picker, all-day or windowed auto chat, and long-term memory.',
      tabLogin: 'Sign in',
      tabEnv: 'Environment',
      tabModel: 'Model & persona',
      tabContacts: 'Contacts',
      tabAuto: 'Auto chat',
      tabMemory: 'Memory',
      account: 'Account',
      notLoggedIn: 'Not signed in',
      loggedOut: 'No Douyin account signed in',
      logout: 'Sign out',
      logoutConfirm: 'Sign out?',
      cancel: 'Cancel',
      refresh: 'Refresh',
      save: 'Save',
      saved: 'Saved',
      saving: 'Saving…',
      loading: 'Loading…',
      loadFailed: 'Failed to load',
      copy: 'Copy',
      copied: 'Copied',
      openInNewTab: 'Open in new tab',
      loginHintLoggedOut: 'Sign in below with a QR code or a browser cookie.',
      qrTitle: 'Sign in with QR code',
      reLoginQr: 'Re-scan / switch account',
      qrHint: 'Scan the QR code with the Douyin app on your phone, then confirm the sign-in there.',
      startQr: 'Get QR code',
      refreshQr: 'Refresh QR code',
      qrExpired: 'The QR code expired. Get a new one.',
      qrWaiting: 'Waiting for scan…',
      qrScanned: 'Scanned — confirm on your phone',
      qrConfirmed: 'Signed in, connecting the DM channel…',
      qrError: 'Sign-in failed',
      qrStarting: 'Requesting a QR code…',
      qrExpiresAt: 'Expires at',
      cookieTitle: 'Cookie sign-in',
      cookieHint:
        'Use this when the Douyin website is already signed in. Open douyin.com, sign in, then copy the whole Cookie header from DevTools → Network → any request. The cookie is stored only in this plugin’s local data directory.',
      cookiePlaceholder: 'Paste the full Cookie string, e.g. ttwid=...; sessionid=...; ...',
      cookieLogin: 'Sign in with cookie',
      webTitle: 'Web send channel',
      webHint: 'When the protocol send is risk-blocked, sign in to the Douyin web client in a headless browser and let the page send for real. Sign-in needs a phone QR scan; the page is mirrored below for auxiliary verification.',
      webPhaseOff: 'Off',
      webPhaseStarting: 'Starting browser…',
      webPhaseLogin: 'Waiting for scan',
      webPhaseReady: 'Signed in',
      webPhaseError: 'Failed',
      webStart: 'Start web sign-in',
      webRefresh: 'Refresh QR code',
      webCancel: 'Close browser',
      webLogout: 'Sign out of web',
      webOpenChat: 'Open chat page',
      webShowFrame: 'Show web page',
      webHideFrame: 'Hide web page',
      webQrHint: 'Scan the QR code below with the Douyin app to sign in to the web client (independent from the protocol sign-in).',
      webClickHint: 'Click the mirrored page to dismiss popups or drag the slider. To type, first click the page input, then type below and send.',
      webTypePlaceholder: 'Text to type into the page…',
      webTypeSend: 'Type into page',
      webPressEnter: 'Enter',
      webBrowser: 'Browser',
      webLoginState: 'Web sign-in',
      webStateSaved: 'saved',
      webStateMissing: 'not signed in',
      webBrowserPath: 'Browser path',
      webBrowserPathHint: 'Auto-detects Edge/Chrome/Chromium; on a Debian container run apt-get install -y chromium or set /usr/bin/chromium.',
      webDockerHint: 'Works in Docker: the container must reach Douyin, and $DSH_HOME/douyin-message should be a persistent volume for the web session.',
      webSendChannel: 'Send channel',
      webChannelAuto: 'Auto (web first, protocol fallback)',
      webChannelProtocol: 'Protocol only',
      webChannelWeb: 'Web only',
      cookieInvalid: 'Cookie is invalid or expired',
      verifyTitle: 'Auxiliary verification',
      verifyHint:
        'Douyin requested its official security verification. Drag the slider inside the frame below. If the frame stays blank, open it in a new tab; this page continues automatically after verification.',
      verifyNoUrl: 'No verification is pending',
      mfaTitle: 'Second factor',
      smsCode: 'SMS code',
      password: 'Account password',
      submitMfa: 'Submit',
      mfaHint: 'Douyin requires an extra step. Enter the code you received or the account password.',
      envTitle: 'Environment check',
      envHint: 'Checks the runtime, network, SDK, account, model and automation configuration.',
      runCheck: 'Run check',
      checkedAt: 'Checked at',
      checkOk: 'OK',
      checkWarn: 'Warning',
      checkError: 'Error',
      allGood: 'All checks passed',
      hasProblems: 'Some checks failed',
      modelTitle: 'Model & persona',
      modelHint: 'Auto replies use the model providers configured in DSH; no API key is stored here.',
      provider: 'Provider',
      model: 'Model',
      currentDefault: 'Current session default',
      useDefault: 'Use default',
      persona: 'Persona',
      personaHint: 'Describe who this account is and how it chats. This text becomes part of the system prompt.',
      replyStyle: 'Reply style',
      replyStyleHint: 'For example: casual, short, no Markdown, one or two sentences per reply.',
      testModel: 'Test model',
      testing: 'Testing…',
      testResult: 'Model reply',
      contactsTitle: 'Contacts',
      contactsHint: 'Refresh to pull friends and stranger conversations from Douyin, then tick the people to auto-chat with.',
      contactSearch: 'Search nickname or uid',
      refreshContacts: 'Refresh contacts',
      noContacts: 'No conversations yet. Refresh, or wait for an incoming DM.',
      selectedCount: 'Selected',
      select: 'Auto-chat with this person',
      unread: 'unread',
      lastMessage: 'Last message',
      chatPreview: 'Conversation preview',
      importHistory: 'Import recent history',
      compressMemory: 'Compress into long-term memory',
      manualSend: 'Send manually',
      manualSendPlaceholder: 'Type a message, press Enter to send',
      send: 'Send',
      emptyChat: 'No local chat history yet',
      autoTitle: 'Auto chat',
      autoHint:
        'When enabled, selected contacts get automatic replies. Window mode also sends an opener at the window start and a closing notice at the window end.',
      enableAuto: 'Enable auto chat',
      autoWarning: 'Auto chat sends real Douyin messages to the selected contacts. Review the persona, contacts and window before saving.',
      modeAllDay: 'All day',
      modeWindow: 'Window',
      allDayHint: 'Reply all day; no opener or closing notice.',
      windowHint: 'Reply inside the daily window, with an opener and a closing notice.',
      windowStart: 'Window start',
      windowEnd: 'Window end',
      opener: 'Daily opener',
      openerHint: 'Sent to every selected contact when the window starts.',
      endNotice: 'Window closing notice',
      endNoticeHint: 'Sent to every selected contact when the window ends.',
      pacing: 'Reply pacing',
      minDelay: 'Min delay (ms)',
      maxDelay: 'Max delay (ms)',
      maxReplyChars: 'Max reply length',
      autoMemory: 'Auto-compress long-term memory',
      compressEvery: 'Compress every N messages',
      statSent: 'Sent',
      statReplies: 'Auto replies',
      statOpeners: 'Openers',
      statEndNotices: 'Closing notices',
      statCompressed: 'Memory compressions',
      statBlocked: 'Blocked',
      status: 'Runtime status',
      activeNow: 'Active now',
      inactive: 'Inactive now',
      phase: 'Phase',
      lastOpener: 'Last opener',
      lastEnd: 'Last closing',
      todayOpenerSent: 'Today’s opener',
      yes: 'Sent',
      no: 'Not sent',
      sendOpenerNow: 'Send today’s opener now',
      logs: 'Runtime log',
      noLogs: 'No log entries yet',
      targetCount: 'Auto-chat targets',
      targetMissing: 'No auto-chat target selected yet — tick contacts in the Contacts tab',
      unsaved: 'Unsaved changes',
      memoryTitle: 'Long-term memory',
      memoryHint: 'When a conversation passes the threshold or you compress manually, a per-contact memory summary is generated for future chats.',
      noMemory: 'No long-term memory yet. Chat a little or compress manually.',
      updatedAt: 'Updated at',
      facts: 'Key facts',
      memoryEmpty: 'No summary',
      loginStatusIdle: 'Idle',
      loginStatusStarting: 'Starting',
      loginStatusWaiting: 'Waiting for scan',
      loginStatusScanned: 'Scanned',
      loginStatusVerifying: 'Verifying',
      loginStatusMfa: 'Waiting for second factor',
      loginStatusImporting: 'Importing cookie',
      loginStatusSuccess: 'Signed in',
      loginStatusError: 'Sign-in failed',
      loginStatusExpired: 'QR code expired',
      sec: 's',
      uid: 'uid',
      kindFriend: 'Friend',
      kindStranger: 'Stranger',
      kindSaved: 'Saved',
      kindRecent: 'Recent DM',
      sendBlocked: 'Send blocked',
      unblockSend: 'Clear send block',
      addUser: 'Add',
      manualAddPlaceholder: 'Add manually: numeric uid',
      manualAddHint: 'The numeric uid appears on the Douyin profile/share link. A peer who messaged you first is the most reliable target.',
      contactsUnavailableHint:
        'Douyin rejected the conversation-list endpoint (risk control or a low-trust session). You can wait for the peer to message you (they then appear here), sign in again with a fresh QR scan, or add a numeric uid manually.',
      contactsUnavailableTitle: 'Conversation-list endpoint rejected — local fallback is active',
      waitingPeerMessage: 'Sendable after the peer messages you',
      dataDir: 'Data directory',
      wsOff: 'Offline',
      wsConnecting: 'Connecting',
      wsConnected: 'Connected',
      wsError: 'Connection error',
      processError: 'Action failed',
      loginRequired: 'Sign in to Douyin first',
      confirmSendOpener: 'Today’s opener was already sent. Send it again?',
      confirm: 'Send',
      close: 'Close',
      savingSettings: 'Settings saved',
      modelUnselected: 'Not selected',
      reasoningEffort: 'Thinking effort',
      defaultEffort: 'Default (model)',
      noReasoning: 'This model has no reasoning-effort control',
      invalidEffort: 'not supported by this model',
      testHyphen: '—',
      browserOpenHint: 'If the frame is blank, the page cannot be embedded; open it in a new tab instead.',
      qrOpenHint: 'The QR code comes from the official Douyin endpoint and is valid for about 3 minutes.',
    }

    /* ------------------------------------------------------------------ *
     * API helpers
     * ------------------------------------------------------------------ */
    async function api(path, options = {}) {
      const init = { cache: 'no-store', headers: {}, ...options }
      if (init.body !== undefined && typeof init.body !== 'string') {
        init.body = JSON.stringify(init.body)
      }
      if (init.method === 'POST' && init.headers['content-type'] === undefined) {
        init.headers['content-type'] = 'application/json'
      }
      const response = await fetch(`${API}${path}`, init)
      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }
      if (!response.ok || (data !== null && data.ok === false && typeof data.error === 'string')) {
        const message = data !== null && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`
        throw new Error(message)
      }
      return data
    }

    const post = (path, body) => api(path, { method: 'POST', body: body ?? {} })

    /* ------------------------------------------------------------------ *
     * Small presentational primitives (own controls, host theme tokens)
     * ------------------------------------------------------------------ */
    function Card({ title, extra, children, tone }) {
      return h(
        'div',
        { className: 'dym-card', 'data-tone': tone },
        (title !== undefined || extra !== undefined) &&
          h(
            'div',
            { className: 'dym-card-title' },
            h('span', null, title),
            extra !== undefined && h('div', { className: 'dym-row' }, extra),
          ),
        children,
      )
    }

    function Button({ children, onClick, disabled, variant, busy, title, type }) {
      return h(
        'button',
        {
          type: type ?? 'button',
          className: 'dym-btn',
          'data-variant': variant,
          onClick,
          disabled: disabled === true || busy === true,
          title,
        },
        busy === true ? h('span', { className: 'dym-spinner' }) : null,
        children,
      )
    }

    function Switch({ checked, onChange, label, disabled }) {
      return h(
        'div',
        { className: 'dym-row', style: { gap: '8px' } },
        h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': checked === true,
          'aria-label': label,
          className: 'dym-switch',
          disabled: disabled === true,
          onClick: () => onChange(!checked),
        }),
        label !== undefined && h('span', { className: 'dym-muted' }, label),
      )
    }

    function Field({ label, hint, children }) {
      return h(
        'label',
        { className: 'dym-field' },
        h('span', { className: 'dym-field-label' }, label),
        children,
        hint !== undefined && hint !== '' && h('span', { className: 'dym-muted' }, hint),
      )
    }

    function Dot({ tone }) {
      return h('span', { className: 'dym-dot', 'data-tone': tone ?? 'idle' })
    }

    function Badge({ children, tone }) {
      return h('span', { className: 'dym-badge', 'data-tone': tone }, children)
    }

    function Empty({ children }) {
      return h('div', { className: 'dym-empty' }, children)
    }

    function formatTime(value) {
      if (typeof value !== 'string' || value === '') return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return value
      return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(
        date.getMinutes(),
      ).padStart(2, '0')}`
    }

    function statusTone(status) {
      if (status === 'ok') return 'ok'
      if (status === 'warn') return 'warn'
      return 'error'
    }

    function wsText(account, t) {
      const ws = account?.ws
      if (ws === 'connected') return t('wsConnected')
      if (ws === 'connecting') return t('wsConnecting')
      if (ws === 'error') return t('wsError')
      return t('wsOff')
    }

    /** Null-safe: the snapshot can be missing while the Host API is unreachable. */
    function hasAccount(account) {
      return account !== null && account !== undefined && typeof account.uid === 'string' && account.uid !== ''
    }

    /* ------------------------------------------------------------------ *
     * Sign-in tab
     * ------------------------------------------------------------------ */
    function LoginTab({ snap, login, t, run, busy }) {
      const [cookie, setCookie] = useState('')
      const [mfaValue, setMfaValue] = useState('')
      const [showCookie, setShowCookie] = useState(false)
      const [confirmLogout, setConfirmLogout] = useState(false)
      const [copied, setCopied] = useState(false)
      const [showFrame, setShowFrame] = useState(false)
      const [frame, setFrame] = useState(null)
      const [webText, setWebText] = useState('')
      const [browserPath, setBrowserPath] = useState(snap?.settings?.web?.browserPath ?? '')

      const phase = login?.phase ?? 'idle'
      const active =
        phase === 'starting' || phase === 'waiting' || phase === 'scanned' || phase === 'verifying' || phase === 'mfa'
      const account = snap?.account ?? null
      const web = snap?.web ?? {}

      useEffect(() => {
        setBrowserPath(snap?.settings?.web?.browserPath ?? '')
      }, [snap?.settings?.web?.browserPath])

      useEffect(() => {
        if (!showFrame) return undefined
        let cancelled = false
        const pull = async () => {
          try {
            const value = await api('/web/frame')
            if (!cancelled) setFrame(value)
          } catch {
            // page may not be running yet
          }
        }
        pull()
        const timer = setInterval(pull, 1500)
        return () => {
          cancelled = true
          clearInterval(timer)
        }
      }, [showFrame, web.phase])

      const copy = async (text) => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        } catch {
          // clipboard may be unavailable
        }
      }

      const phaseLabel = {
        idle: t('loginStatusIdle'),
        starting: t('loginStatusStarting'),
        importing: t('loginStatusImporting'),
        waiting: t('loginStatusWaiting'),
        scanned: t('loginStatusScanned'),
        verifying: t('loginStatusVerifying'),
        mfa: t('loginStatusMfa'),
        success: t('loginStatusSuccess'),
        error: t('loginStatusError'),
        expired: t('loginStatusExpired'),
      }[phase] ?? phase

      const qrPanel = (() => {
        if (login?.verifyUrl) {
          return h(
            'div',
            { className: 'dym-col' },
            h('div', { className: 'dym-card-title' }, t('verifyTitle')),
            h('div', { className: 'dym-muted' }, t('verifyHint')),
            h('iframe', {
              className: 'dym-verify-frame',
              src: login.verifyUrl,
              title: 'douyin-verification',
              referrerPolicy: 'no-referrer',
            }),
            h(
              'div',
              { className: 'dym-row', style: { flexWrap: 'wrap' } },
              h(
                'a',
                { className: 'dym-btn', href: login.verifyUrl, target: '_blank', rel: 'noreferrer' },
                t('openInNewTab'),
              ),
              h(Button, { onClick: () => copy(login.verifyUrl) }, copied ? t('copied') : t('copy')),
              h('span', { className: 'dym-muted' }, t('browserOpenHint')),
            ),
          )
        }
        if (login?.mfa) {
          return h(
            'div',
            { className: 'dym-col' },
            h('div', { className: 'dym-card-title' }, t('mfaTitle')),
            h('div', { className: 'dym-muted' }, `${t('mfaHint')} ${login.mfa.maskedMobile ?? ''}`),
            h(
              'div',
              { className: 'dym-row' },
              h('input', {
                className: 'dym-input',
                type: login.mfa.kind === 'password' ? 'password' : 'text',
                value: mfaValue,
                placeholder: login.mfa.kind === 'password' ? t('password') : t('smsCode'),
                onChange: (event) => setMfaValue(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter' && mfaValue.trim() !== '') {
                    run('mfa', async () => {
                      await post('/login/mfa', { value: mfaValue })
                      setMfaValue('')
                    })
                  }
                },
              }),
              h(
                Button,
                {
                  variant: 'primary',
                  busy: busy === 'mfa',
                  disabled: mfaValue.trim() === '',
                  onClick: () =>
                    run('mfa', async () => {
                      await post('/login/mfa', { value: mfaValue })
                      setMfaValue('')
                    }),
                },
                t('submitMfa'),
              ),
            ),
          )
        }
        if (login?.qr?.dataUrl) {
          return h(
            'div',
            { className: 'dym-col' },
            h(
              'div',
              { className: 'dym-row', style: { alignItems: 'flex-start', gap: '20px', flexWrap: 'wrap' } },
              h(
                'div',
                { className: 'dym-qr' },
                h('img', {
                  src: login.qr.dataUrl,
                  alt: 'douyin qr',
                  style: { width: '100%', height: '100%', objectFit: 'contain' },
                }),
              ),
              h(
                'div',
                { className: 'dym-col', style: { flex: '1 1 220px' } },
                h('div', { className: 'dym-row' }, Dot({ tone: phase === 'expired' ? 'error' : 'warn' }), phaseLabel),
                login.qr.expiresAt &&
                  h('div', { className: 'dym-muted' }, `${t('qrExpiresAt')} ${formatTime(login.qr.expiresAt)}`),
                h('div', { className: 'dym-muted' }, t('qrOpenHint')),
                h(
                  'div',
                  { className: 'dym-row' },
                  h(Button, { onClick: () => run('qr', () => post('/login/qr')), busy: busy === 'qr' }, t('refreshQr')),
                  h(Button, { variant: 'ghost', onClick: () => run('cancel', () => post('/login/cancel')) }, t('cancel')),
                ),
              ),
            ),
          )
        }
        return h(
          'div',
          { className: 'dym-col' },
          h('div', { className: 'dym-muted' }, active ? t('qrStarting') : t('qrHint')),
          phase === 'error' &&
            h(
              'div',
              { className: 'dym-alert', 'data-tone': 'error' },
              `${t('qrError')}：${login?.error ?? ''}`,
            ),
          phase === 'expired' && h('div', { className: 'dym-alert', 'data-tone': 'warn' }, t('qrExpired')),
          h(
            'div',
            { className: 'dym-row' },
            h(
              Button,
              {
                variant: 'primary',
                busy: busy === 'qr' || phase === 'starting',
                disabled: active,
                onClick: () => run('qr', () => post('/login/qr')),
              },
              active ? phaseLabel : t('startQr'),
            ),
            active && h(Button, { onClick: () => run('cancel', () => post('/login/cancel')) }, t('cancel')),
          ),
        )
      })()

      return h(
        React.Fragment,
        null,
        h(
          Card,
          {
            title: t('account'),
            extra:
              hasAccount(account)
                ? h(
                    'div',
                    { className: 'dym-row' },
                    h(Badge, null, `${t('uid')} ${account.uid}`),
                    h(Badge, { tone: account.ws === 'connected' ? 'ok' : 'error' }, wsText(account, t)),
                  )
                : h(Badge, null, t('notLoggedIn')),
          },
          hasAccount(account)
            ? h(
                'div',
                { className: 'dym-row-between' },
                h(
                  'div',
                  { className: 'dym-row' },
                  h(
                    'div',
                    { className: 'dym-avatar' },
                    account.avatar
                      ? h('img', { src: account.avatar, alt: '', className: 'dym-avatar' })
                      : (account.nickname || account.uid || 'D').slice(0, 1).toUpperCase(),
                  ),
                  h(
                    'div',
                    { className: 'dym-col', style: { gap: '2px' } },
                    h('strong', null, account.nickname || account.uid),
                    h('span', { className: 'dym-muted' }, account.wsError || wsText(account, t)),
                  ),
                ),
                h(
                  'div',
                  { className: 'dym-row' },
                  confirmLogout
                    ? h(
                        React.Fragment,
                        null,
                        h(
                          Button,
                          {
                            variant: 'danger',
                            busy: busy === 'logout',
                            onClick: () =>
                              run('logout', async () => {
                                await post('/login/logout')
                                setConfirmLogout(false)
                              }),
                          },
                          t('logoutConfirm'),
                        ),
                        h(Button, { onClick: () => setConfirmLogout(false) }, t('cancel')),
                      )
                    : h(Button, { onClick: () => setConfirmLogout(true) }, t('logout')),
                ),
              )
            : h('div', { className: 'dym-muted' }, t('loginHintLoggedOut')),
        ),
        h(
          Card,
          { title: hasAccount(account) ? t('reLoginQr') : t('qrTitle'), extra: active ? h(Badge, { tone: 'warn' }, phaseLabel) : null },
          qrPanel,
        ),
        h(
          Card,
          {
            title: t('cookieTitle'),
            extra: h(
              Button,
              { onClick: () => setShowCookie(!showCookie) },
              showCookie ? t('close') : t('cookieLogin'),
            ),
          },
          showCookie
            ? h(
                'div',
                { className: 'dym-col' },
                h('div', { className: 'dym-muted' }, t('cookieHint')),
                h('textarea', {
                  className: 'dym-textarea',
                  rows: 5,
                  value: cookie,
                  placeholder: t('cookiePlaceholder'),
                  onChange: (event) => setCookie(event.target.value),
                  spellCheck: false,
                }),
                h(
                  'div',
                  { className: 'dym-row' },
                  h(
                    Button,
                    {
                      busy: busy === 'cookie',
                      disabled: cookie.trim() === '',
                      onClick: () => run('cookie', () => post('/login/cookie', { cookie: cookie.trim() })),
                    },
                    t('cookieLogin'),
                  ),
                  h(Button, { onClick: () => setCookie('') }, t('cancel')),
                ),
              )
            : h('div', { className: 'dym-muted' }, t('cookieHint')),
        ),
        (() => {
          const webPhaseLabel =
            {
              off: t('webPhaseOff'),
              starting: t('webPhaseStarting'),
              login: t('webPhaseLogin'),
              ready: t('webPhaseReady'),
              error: t('webPhaseError'),
            }[web.phase ?? 'off'] ?? web.phase
          return h(
            Card,
            {
              title: t('webTitle'),
              extra: h(
                Badge,
                {
                  tone:
                    web.phase === 'ready'
                      ? 'ok'
                      : web.phase === 'error'
                        ? 'error'
                        : web.phase === 'login' || web.phase === 'starting'
                          ? 'warn'
                          : undefined,
                },
                webPhaseLabel,
              ),
            },
            h('div', { className: 'dym-muted' }, t('webHint')),
            web.error !== '' &&
              h('div', { className: 'dym-alert', 'data-tone': 'error' }, web.error),
            h(
              'div',
              { className: 'dym-status' },
              h('span', null, `${t('webBrowser')}：${web.browser?.path || '—'}`),
              h('span', null, `${t('webLoginState')}：${web.stateSaved ? t('webStateSaved') : t('webStateMissing')}`),
            ),
            h(
              'div',
              { className: 'dym-row', style: { flexWrap: 'wrap' } },
              web.phase === 'off' || web.phase === 'error'
                ? h(
                    Button,
                    {
                      variant: 'primary',
                      busy: busy === 'web-login',
                      onClick: () => run('web-login', () => post('/web/login')),
                    },
                    t('webStart'),
                  )
                : h(
                    Button,
                    { busy: busy === 'web-cancel', onClick: () => run('web-cancel', () => post('/web/cancel')) },
                    t('webCancel'),
                  ),
              web.phase === 'login' &&
                h(
                  Button,
                  { busy: busy === 'web-refresh', onClick: () => run('web-refresh', () => post('/web/refresh')) },
                  t('webRefresh'),
                ),
              h(Button, { onClick: () => setShowFrame(!showFrame) }, showFrame ? t('webHideFrame') : t('webShowFrame')),
              web.loggedIn && h(Button, { busy: busy === 'web-open', onClick: () => run('web-open', () => post('/web/open')) }, t('webOpenChat')),
              web.loggedIn &&
                h(
                  Button,
                  {
                    variant: 'danger',
                    busy: busy === 'web-logout',
                    onClick: () => run('web-logout', () => post('/web/logout')),
                  },
                  t('webLogout'),
                ),
            ),
            h(
              'div',
              { className: 'dym-row', style: { flexWrap: 'wrap' } },
              h('span', { className: 'dym-muted' }, t('webSendChannel')),
              h(
                'div',
                { className: 'dym-seg' },
                ...[
                  ['auto', t('webChannelAuto')],
                  ['protocol', t('webChannelProtocol')],
                  ['web', t('webChannelWeb')],
                ].map(([value, label]) =>
                  h(
                    'button',
                    {
                      key: value,
                      type: 'button',
                      className: 'dym-seg-btn',
                      'data-active': (snap?.settings?.web?.sendChannel ?? 'auto') === value,
                      onClick: () =>
                        run('web-channel', () => post('/settings', { settings: { web: { sendChannel: value } } })),
                    },
                    label,
                  ),
                ),
              ),
            ),
            web.qr !== null && web.qr !== undefined && web.qr.dataUrl !== ''
              ? h(
                  'div',
                  { className: 'dym-col' },
                  h('div', { className: 'dym-muted' }, t('webQrHint')),
                  h(
                    'div',
                    { className: 'dym-qr' },
                    h('img', {
                      src: web.qr.dataUrl,
                      alt: 'web login qr',
                      style: { width: '100%', height: '100%', objectFit: 'contain' },
                    }),
                  ),
                )
              : null,
            showFrame &&
              h(
                'div',
                { className: 'dym-col' },
                frame !== null && frame.dataUrl !== undefined
                  ? h('img', {
                      src: frame.dataUrl,
                      alt: 'web page',
                      style: {
                        width: '100%',
                        borderRadius: '10px',
                        border: '1px solid var(--dsw-alias-border-l1)',
                        cursor: 'crosshair',
                      },
                      onClick: (event) => {
                        const rect = event.currentTarget.getBoundingClientRect()
                        run('web-click', () =>
                          post('/web/click', {
                            x: (event.clientX - rect.left) / rect.width,
                            y: (event.clientY - rect.top) / rect.height,
                          }),
                        )
                      },
                    })
                  : h(Empty, null, t('loading')),
                h('div', { className: 'dym-muted' }, t('webClickHint')),
                h(
                  'div',
                  { className: 'dym-row' },
                  h('input', {
                    className: 'dym-input',
                    value: webText,
                    placeholder: t('webTypePlaceholder'),
                    onChange: (event) => setWebText(event.target.value),
                  }),
                  h(
                    Button,
                    {
                      busy: busy === 'web-type',
                      disabled: webText === '',
                      onClick: () =>
                        run('web-type', async () => {
                          await post('/web/type', { text: webText })
                          setWebText('')
                        }),
                    },
                    t('webTypeSend'),
                  ),
                  h(
                    Button,
                    { busy: busy === 'web-key', onClick: () => run('web-key', () => post('/web/key', { key: 'Enter' })) },
                    t('webPressEnter'),
                  ),
                ),
              ),
            h(
              'div',
              { className: 'dym-col' },
              h(
                Field,
                { label: t('webBrowserPath'), hint: t('webBrowserPathHint') },
                h('input', {
                  className: 'dym-input',
                  value: browserPath,
                  placeholder: 'C:/.../msedge.exe 或 /usr/bin/chromium',
                  onChange: (event) => setBrowserPath(event.target.value),
                }),
              ),
              h(
                'div',
                { className: 'dym-row' },
                h(
                  Button,
                  {
                    busy: busy === 'web-save',
                    onClick: () =>
                      run('web-save', () => post('/settings', { settings: { web: { browserPath: browserPath.trim() } } })),
                  },
                  t('save'),
                ),
                h('span', { className: 'dym-muted' }, t('webDockerHint')),
              ),
            ),
          )
        })(),
      )
    }

    /* ------------------------------------------------------------------ *
     * Environment tab
     * ------------------------------------------------------------------ */
    function EnvTab({ t, snap, run, busy }) {
      const [result, setResult] = useState(null)
      const [checked, setChecked] = useState(false)
      useEffect(() => {
        if (!checked) {
          setChecked(true)
          run('env', async () => {
            const value = await post('/env/check')
            setResult(value)
          })
        }
      }, [checked])

      const checks = result?.checks ?? []
      return h(
        React.Fragment,
        null,
        h(
          Card,
          {
            title: t('envTitle'),
            extra: h(
              'div',
              { className: 'dym-row' },
              result !== null && h(Badge, { tone: result.ok ? 'ok' : 'error' }, result.ok ? t('allGood') : t('hasProblems')),
              h(
                Button,
                {
                  busy: busy === 'env',
                  onClick: () =>
                    run('env', async () => {
                      const value = await post('/env/check')
                      setResult(value)
                    }),
                },
                t('runCheck'),
              ),
            ),
          },
          h('div', { className: 'dym-muted' }, t('envHint')),
          result === null && h(Empty, null, t('loading')),
          checks.length > 0 &&
            h(
              'div',
              { className: 'dym-col' },
              checks.map((check) =>
                h(
                  'div',
                  { key: check.id, className: 'dym-check' },
                  h(
                    'div',
                    { className: 'dym-row-between' },
                    h(
                      'div',
                      { className: 'dym-row' },
                      Dot({ tone: statusTone(check.status) }),
                      h('strong', null, check.label),
                      h(Badge, { tone: statusTone(check.status) }, t(`check${cap(check.status)}`)),
                    ),
                  ),
                  h('div', { className: 'dym-muted', style: { marginLeft: '14px' } }, check.detail),
                  check.hint !== '' && h('div', { className: 'dym-hint', style: { marginLeft: '14px' } }, check.hint),
                ),
              ),
            ),
          result !== null &&
            h('div', { className: 'dym-muted' }, `${t('checkedAt')} ${formatTime(result.checkedAt)}`),
          snap?.platform &&
            h(
              'div',
              { className: 'dym-muted' },
              `${t('dataDir')}: ${snap.platform.dataDir}`,
            ),
        ),
      )
    }

    function cap(value) {
      return String(value ?? '').slice(0, 1).toUpperCase() + String(value ?? '').slice(1)
    }

    /* ------------------------------------------------------------------ *
     * Model & persona tab
     * ------------------------------------------------------------------ */
    function ModelTab({ t, snap, run, busy }) {
      const settings = snap?.settings ?? {}
      const [providers, setProviders] = useState(null)
      const [modelsState, setModelsState] = useState(null)
      const [persona, setPersona] = useState(settings.persona ?? '')
      const [style, setStyle] = useState(settings.style ?? '')
      const [testText, setTestText] = useState('')
      const [error, setError] = useState('')
      const [reasoning, setReasoning] = useState({ efforts: [], defaultEffort: '', loaded: false, error: '' })
      const loadedRef = useRef(false)

      useEffect(() => {
        setPersona(settings.persona ?? '')
        setStyle(settings.style ?? '')
      }, [snap?.settings?.persona, snap?.settings?.style])

      const loadModels = useCallback(async () => {
        try {
          const value = await api('/models')
          setModelsState(value)
          setProviders(value.providers ?? [])
        } catch (e) {
          setError(e.message)
        }
      }, [])

      useEffect(() => {
        if (!loadedRef.current) {
          loadedRef.current = true
          loadModels()
        }
      }, [loadModels])

      const selected = settings.model ?? { provider: '', model: '' }
      const providerId = selected.provider !== '' ? selected.provider : modelsState?.selected?.provider ?? ''
      const provider = (providers ?? []).find((item) => item.id === providerId)
      const modelId = selected.model !== '' ? selected.model : modelsState?.selected?.model ?? ''
      const defaultSelection = modelsState?.defaultSelection ?? null
      const currentEffort = typeof selected.reasoningEffort === 'string' ? selected.reasoningEffort : ''

      useEffect(() => {
        if (providerId === '' || modelId === '') {
          setReasoning({ efforts: [], defaultEffort: '', loaded: true, error: '' })
          return undefined
        }
        let cancelled = false
        setReasoning((current) => ({ ...current, loaded: false }))
        api(`/models/efforts?provider=${encodeURIComponent(providerId)}&model=${encodeURIComponent(modelId)}`)
          .then((value) => {
            if (cancelled) return
            setReasoning({
              efforts: Array.isArray(value.efforts) ? value.efforts : [],
              defaultEffort: typeof value.defaultEffort === 'string' ? value.defaultEffort : '',
              loaded: true,
              error: typeof value.error === 'string' ? value.error : '',
            })
          })
          .catch((e) => {
            if (cancelled) return
            setReasoning({ efforts: [], defaultEffort: '', loaded: true, error: e.message })
          })
        return () => {
          cancelled = true
        }
      }, [providerId, modelId])

      const effortName = (id) => reasoning.efforts.find((item) => item.id === id)?.name ?? id
      const effortOptions = reasoning.efforts.map((item) =>
        h('option', { key: item.id, value: item.id, title: item.description }, item.name),
      )
      const effortKnown = currentEffort === '' || reasoning.efforts.some((item) => item.id === currentEffort)

      const saveModel = (next) =>
        run('model', async () => {
          await post('/settings', {
            settings: {
              model: {
                provider: next.provider ?? providerId,
                model: next.model ?? modelId,
                reasoningEffort:
                  next.reasoningEffort !== undefined ? next.reasoningEffort : currentEffort,
              },
            },
          })
          await loadModels()
        })

      return h(
        React.Fragment,
        null,
        h(
          Card,
          { title: t('modelTitle'), extra: h(Badge, null, modelsState?.available ? `${providers?.length ?? 0}` : t('loadFailed')) },
          h('div', { className: 'dym-muted' }, t('modelHint')),
          error !== '' && h('div', { className: 'dym-alert', 'data-tone': 'error' }, error),
          modelsState?.available === false && h('div', { className: 'dym-alert', 'data-tone': 'error' }, modelsState.error),
          h(
            'div',
            { className: 'dym-grid2' },
            h(
              Field,
              { label: t('provider') },
              h(
                'select',
                {
                  className: 'dym-select',
                  value: providerId,
                  disabled: providers === null,
                  onChange: (event) => {
                    const nextProvider = event.target.value
                    const firstModel = (providers ?? []).find((item) => item.id === nextProvider)?.models?.[0]?.id ?? ''
                    saveModel({ provider: nextProvider, model: firstModel, reasoningEffort: '' })
                  },
                },
                h('option', { value: '' }, providers === null ? t('loading') : t('modelUnselected')),
                (providers ?? []).map((item) =>
                  h('option', { key: item.id, value: item.id }, item.name || item.id),
                ),
              ),
            ),
            h(
              Field,
              { label: t('model') },
              h(
                'select',
                {
                  className: 'dym-select',
                  value: modelId,
                  disabled: provider === undefined || providers === null,
                  onChange: (event) =>
                    saveModel({ provider: providerId, model: event.target.value, reasoningEffort: '' }),
                },
                h('option', { value: '' }, providers === null ? t('loading') : t('modelUnselected')),
                (provider?.models ?? []).map((item) =>
                  h('option', { key: item.id, value: item.id }, item.name || item.id),
                ),
              ),
            ),
            h(
              Field,
              {
                label: t('reasoningEffort'),
                hint:
                  reasoning.loaded && reasoning.efforts.length === 0
                    ? t('noReasoning')
                    : reasoning.defaultEffort !== ''
                      ? `${t('defaultEffort')}：${effortName(reasoning.defaultEffort)}`
                      : '',
              },
              h(
                'select',
                {
                  className: 'dym-select',
                  value: currentEffort,
                  disabled: providers === null || modelId === '' || !reasoning.loaded || reasoning.efforts.length === 0,
                  onChange: (event) =>
                    saveModel({ provider: providerId, model: modelId, reasoningEffort: event.target.value }),
                },
                h('option', { value: '' }, reasoning.loaded ? t('defaultEffort') : t('loading')),
                effortOptions,
                !effortKnown && h('option', { value: currentEffort }, `${currentEffort}（${t('invalidEffort')}）`),
              ),
            ),
          ),
          provider?.error &&
            h('div', { className: 'dym-alert', 'data-tone': 'warn' }, `${t('loadFailed')}：${provider.error}`),
          defaultSelection !== null &&
            defaultSelection.provider !== '' &&
            h(
              'div',
              { className: 'dym-row-between' },
              h(
                'span',
                { className: 'dym-muted' },
                `${t('currentDefault')}：${defaultSelection.provider} / ${defaultSelection.model}`,
              ),
              h(
                Button,
                {
                  onClick: () =>
                    saveModel({
                      provider: defaultSelection.provider,
                      model: defaultSelection.model,
                      reasoningEffort: defaultSelection.reasoningEffort ?? '',
                    }),
                },
                t('useDefault'),
              ),
            ),
          h(
            'div',
            { className: 'dym-row' },
            h(
              Button,
              {
                busy: busy === 'test',
                disabled: providerId === '' || modelId === '',
                onClick: () =>
                  run('test', async () => {
                    const value = await post('/models/test')
                    setTestText(value.text ?? '')
                  }),
              },
              busy === 'test' ? t('testing') : t('testModel'),
            ),
            testText !== '' &&
              h('div', { className: 'dym-test-result' }, `${t('testResult')}：${testText}`),
          ),
        ),
        h(
          Card,
          { title: t('persona') },
          h(
            'div',
            { className: 'dym-col' },
            h('div', { className: 'dym-muted' }, t('personaHint')),
            h('textarea', {
              className: 'dym-textarea',
              rows: 10,
              value: persona,
              onChange: (event) => setPersona(event.target.value),
              spellCheck: false,
            }),
            h(Field, { label: t('replyStyle'), hint: t('replyStyleHint') },
              h('textarea', {
                className: 'dym-textarea',
                rows: 3,
                value: style,
                onChange: (event) => setStyle(event.target.value),
                spellCheck: false,
              }),
            ),
            h(
              'div',
              { className: 'dym-row' },
              h(
                Button,
                {
                  variant: 'primary',
                  busy: busy === 'persona',
                  onClick: () =>
                    run('persona', async () => {
                      await post('/settings', { settings: { persona, style } })
                    }),
                },
                t('save'),
              ),
              h('span', { className: 'dym-muted' }, t('saved')),
            ),
          ),
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Contacts tab
     * ------------------------------------------------------------------ */
    function ContactsTab({ t, snap, run, busy, chatUid, setChatUid }) {
      const [query, setQuery] = useState('')
      const [manualUid, setManualUid] = useState('')
      const [chat, setChat] = useState(null)
      const [manual, setManual] = useState('')
      const contacts = snap?.contacts ?? []
      const filtered = useMemo(() => {
        const text = query.trim().toLowerCase()
        if (text === '') return contacts
        return contacts.filter(
          (contact) =>
            String(contact.nickname ?? '').toLowerCase().includes(text) ||
            String(contact.uid ?? '').includes(text),
        )
      }, [contacts, query])

      const loadChat = useCallback(
        async (uid) => {
          if (uid === '') return
          try {
            const value = await api(`/chat?uid=${encodeURIComponent(uid)}`)
            setChat(value)
          } catch (e) {
            setChat({ uid, nickname: '', messages: [], memory: null, error: e.message })
          }
        },
        [],
      )

      useEffect(() => {
        if (chatUid !== '') loadChat(chatUid)
        else setChat(null)
      }, [chatUid, loadChat, snap?.contactsUpdatedAt])

      const toggle = (contact, next) =>
        run(`target-${contact.uid}`, async () => {
          await post('/targets', { uid: contact.uid, selected: next, nickname: contact.nickname })
        })

      return h(
        React.Fragment,
        null,
        h(
          Card,
          {
            title: t('contactsTitle'),
            extra: h(
              'div',
              { className: 'dym-row' },
              h(Badge, null, `${t('selectedCount')} ${contacts.filter((contact) => contact.selected).length}`),
              h(
                Button,
                {
                  busy: busy === 'contacts',
                  onClick: () => run('contacts', () => post('/contacts/refresh')),
                },
                t('refreshContacts'),
              ),
            ),
          },
          h('div', { className: 'dym-muted' }, t('contactsHint')),
          snap?.contactsError &&
            h(
              'div',
              { className: 'dym-alert', 'data-tone': 'warn' },
              h('div', null, t('contactsUnavailableTitle')),
              h('div', { className: 'dym-muted', style: { marginTop: '2px' } }, snap.contactsError),
              h('div', { className: 'dym-muted', style: { marginTop: '4px' } }, t('contactsUnavailableHint')),
            ),
          h(
            'div',
            { className: 'dym-row' },
            h('input', {
              className: 'dym-input',
              value: manualUid,
              placeholder: t('manualAddPlaceholder'),
              onChange: (event) => setManualUid(event.target.value.replace(/[^\d]/g, '')),
              onKeyDown: (event) => {
                if (event.key === 'Enter' && manualUid.trim() !== '') {
                  run('add-target', async () => {
                    await post('/targets', { uid: manualUid.trim(), selected: true })
                    setManualUid('')
                  })
                }
              },
            }),
            h(
              Button,
              {
                busy: busy === 'add-target',
                disabled: manualUid.trim() === '',
                onClick: () =>
                  run('add-target', async () => {
                    await post('/targets', { uid: manualUid.trim(), selected: true })
                    setManualUid('')
                  }),
              },
              t('addUser'),
            ),
          ),
          h('div', { className: 'dym-muted' }, t('manualAddHint')),
          h('input', {
            className: 'dym-input',
            value: query,
            placeholder: t('contactSearch'),
            onChange: (event) => setQuery(event.target.value),
          }),
          filtered.length === 0
            ? h(Empty, null, t('noContacts'))
            : h(
                'div',
                { className: 'dym-list' },
                filtered.map((contact) =>
                  h(
                    'div',
                    {
                      key: contact.uid,
                      className: 'dym-item',
                      'data-active': chatUid === contact.uid,
                      onClick: () => setChatUid(contact.uid),
                    },
                    h(
                      'div',
                      { className: 'dym-avatar' },
                      contact.avatar
                        ? h('img', { src: contact.avatar, alt: '', className: 'dym-avatar' })
                        : (contact.nickname || '?').slice(0, 1),
                    ),
                    h(
                      'div',
                      { className: 'dym-col', style: { flex: 1, gap: '2px', minWidth: 0 } },
                      h(
                        'div',
                        { className: 'dym-row', style: { gap: '6px' } },
                        h('strong', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, contact.nickname || contact.uid),
                        h(
                          Badge,
                          { tone: contact.kind === 'stranger' ? 'warn' : undefined },
                          contact.kind === 'friend'
                            ? t('kindFriend')
                            : contact.kind === 'stranger'
                              ? t('kindStranger')
                              : contact.kind === 'recent'
                                ? t('kindRecent')
                                : t('kindSaved'),
                        ),
                        contact.unreadCount > 0 && h(Badge, { tone: 'error' }, `${contact.unreadCount} ${t('unread')}`),
                        contact.blockedUntil > 0 && h(Badge, { tone: 'error' }, t('sendBlocked')),
                      ),
                      h(
                        'span',
                        { className: 'dym-muted', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        contact.lastMessage || (contact.conversationId === '' ? t('waitingPeerMessage') : contact.uid),
                      ),
                    ),
                    h(
                      'div',
                      { className: 'dym-switch-wrap' },
                      h(Switch, {
                        checked: contact.selected === true,
                        disabled: busy === `target-${contact.uid}`,
                        onChange: (next) => {
                          toggle(contact, next)
                        },
                      }),
                    ),
                  ),
                ),
              ),
        ),
        chat !== null &&
          h(
            Card,
            {
              title: `${t('chatPreview')} · ${chat.nickname || chat.uid}`,
              extra: h(
                'div',
                { className: 'dym-row' },
                (contacts.find((contact) => contact.uid === chat.uid)?.blockedUntil ?? 0) > Date.now() &&
                  h(
                    Button,
                    {
                      variant: 'danger',
                      busy: busy === 'unblock',
                      onClick: () => run('unblock', () => post('/contacts/unblock', { uid: chat.uid })),
                    },
                    t('unblockSend'),
                  ),
                h(
                  Button,
                  {
                    busy: busy === 'import',
                    onClick: () =>
                      run('import', async () => {
                        await post('/chat/import', { uid: chat.uid })
                        await loadChat(chat.uid)
                      }),
                  },
                  t('importHistory'),
                ),
                h(
                  Button,
                  {
                    busy: busy === 'compress',
                    onClick: () => run('compress', () => post('/memory/compress', { uid: chat.uid })),
                  },
                  t('compressMemory'),
                ),
              ),
            },
            chat.memory && chat.memory.summary !== ''
              ? h(
                  'div',
                  { className: 'dym-memory' },
                  h('div', { className: 'dym-muted' }, `${t('updatedAt')} ${formatTime(chat.memory.updatedAt)}`),
                  h('div', null, chat.memory.summary),
                  chat.memory.facts?.length > 0 &&
                    h(
                      'div',
                      { className: 'dym-muted' },
                      `${t('facts')}：${chat.memory.facts.join('；')}`,
                    ),
                )
              : h('div', { className: 'dym-muted' }, t('memoryEmpty')),
            (chat.messages ?? []).length === 0
              ? h(Empty, null, t('emptyChat'))
              : h(
                  'div',
                  { className: 'dym-chat' },
                  (chat.messages ?? []).slice(-40).map((message, index) =>
                    h(
                      'div',
                      {
                        key: `${message.at}-${index}`,
                        className: 'dym-msg',
                        'data-role': message.role === 'assistant' ? 'assistant' : 'user',
                        title: formatTime(message.at),
                      },
                      message.text,
                    ),
                  ),
                ),
            h(
              'div',
              { className: 'dym-row' },
              h('input', {
                className: 'dym-input',
                value: manual,
                placeholder: t('manualSendPlaceholder'),
                onChange: (event) => setManual(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter' && manual.trim() !== '') {
                    run('send', async () => {
                      await post('/send', { uid: chat.uid, text: manual.trim() })
                      setManual('')
                      await loadChat(chat.uid)
                    })
                  }
                },
              }),
              h(
                Button,
                {
                  variant: 'primary',
                  busy: busy === 'send',
                  disabled: manual.trim() === '',
                  onClick: () =>
                    run('send', async () => {
                      await post('/send', { uid: chat.uid, text: manual.trim() })
                      setManual('')
                      await loadChat(chat.uid)
                    }),
                },
                t('send'),
              ),
            ),
          ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Auto-chat tab
     * ------------------------------------------------------------------ */
    function AutoTab({ t, snap, run, busy }) {
      const automation = snap?.settings?.automation ?? {}
      const [draft, setDraft] = useState(automation)
      const [dirty, setDirty] = useState(false)
      const [confirmOpener, setConfirmOpener] = useState(false)

      useEffect(() => {
        if (!dirty) setDraft(automation)
      }, [snap?.settings?.automation])

      const set = (patch) => {
        setDraft((current) => ({ ...current, ...patch, window: { ...(current.window ?? {}), ...(patch.window ?? {}) } }))
        setDirty(true)
      }

      const saveDraft = () =>
        run('auto-save', async () => {
          await post('/settings', { settings: { automation: draft } })
          setDirty(false)
        })

      const status = snap?.automation ?? {}
      const stats = status.stats ?? {}

      return h(
        React.Fragment,
        null,
        h(
          Card,
          {
            title: t('autoTitle'),
            extra: h(
              'div',
              { className: 'dym-row' },
              dirty && h(Badge, { tone: 'warn' }, t('unsaved')),
              h(Badge, { tone: status.enabled ? (status.activeNow ? 'ok' : 'warn') : undefined }, status.phaseText ?? ''),
              h(
                Button,
                { variant: dirty ? 'primary' : undefined, busy: busy === 'auto-save', onClick: saveDraft },
                dirty ? t('save') : t('saved'),
              ),
            ),
          },
          h('div', { className: 'dym-muted' }, t('autoHint')),
          h(
            'div',
            { className: 'dym-row-between' },
            h('strong', null, t('enableAuto')),
            h(Switch, {
              checked: draft.enabled === true,
              label: draft.enabled ? t('activeNow') : t('inactive'),
              onChange: (next) => set({ enabled: next }),
            }),
          ),
          draft.enabled === true && h('div', { className: 'dym-alert', 'data-tone': 'warn' }, t('autoWarning')),
          h('div', { className: 'dym-sep' }),
          h(
            'div',
            { className: 'dym-seg' },
            h(
              'button',
              {
                type: 'button',
                className: 'dym-seg-btn',
                'data-active': draft.mode !== 'window',
                onClick: () => set({ mode: 'all-day' }),
              },
              t('modeAllDay'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dym-seg-btn',
                'data-active': draft.mode === 'window',
                onClick: () => set({ mode: 'window' }),
              },
              t('modeWindow'),
            ),
          ),
          draft.mode === 'window'
            ? h(
                React.Fragment,
                null,
                h('div', { className: 'dym-muted' }, t('windowHint')),
                h(
                  'div',
                  { className: 'dym-grid2' },
                  h(
                    Field,
                    { label: t('windowStart') },
                    h('input', {
                      className: 'dym-input',
                      type: 'time',
                      value: draft.window?.start ?? '09:00',
                      onChange: (event) => set({ window: { start: event.target.value } }),
                    }),
                  ),
                  h(
                    Field,
                    { label: t('windowEnd') },
                    h('input', {
                      className: 'dym-input',
                      type: 'time',
                      value: draft.window?.end ?? '22:00',
                      onChange: (event) => set({ window: { end: event.target.value } }),
                    }),
                  ),
                ),
                h(
                  Field,
                  { label: t('opener'), hint: t('openerHint') },
                  h('input', {
                    className: 'dym-input',
                    value: draft.opener ?? '',
                    onChange: (event) => set({ opener: event.target.value }),
                  }),
                ),
                h(
                  Field,
                  { label: t('endNotice'), hint: t('endNoticeHint') },
                  h('input', {
                    className: 'dym-input',
                    value: draft.endNotice ?? '',
                    onChange: (event) => set({ endNotice: event.target.value }),
                  }),
                ),
              )
            : h('div', { className: 'dym-muted' }, t('allDayHint')),
          h('div', { className: 'dym-sep' }),
          h('div', { className: 'dym-muted' }, t('pacing')),
          h(
            'div',
            { className: 'dym-grid2' },
            h(
              Field,
              { label: t('minDelay') },
              h('input', {
                className: 'dym-input',
                type: 'number',
                min: 300,
                step: 100,
                value: draft.minDelayMs ?? 1500,
                onChange: (event) => set({ minDelayMs: Number(event.target.value) }),
              }),
            ),
            h(
              Field,
              { label: t('maxDelay') },
              h('input', {
                className: 'dym-input',
                type: 'number',
                min: 500,
                step: 100,
                value: draft.maxDelayMs ?? 6000,
                onChange: (event) => set({ maxDelayMs: Number(event.target.value) }),
              }),
            ),
            h(
              Field,
              { label: t('maxReplyChars') },
              h('input', {
                className: 'dym-input',
                type: 'number',
                min: 20,
                max: 1000,
                step: 10,
                value: draft.maxReplyChars ?? 180,
                onChange: (event) => set({ maxReplyChars: Number(event.target.value) }),
              }),
            ),
            h(
              Field,
              { label: t('compressEvery') },
              h('input', {
                className: 'dym-input',
                type: 'number',
                min: 6,
                max: 500,
                step: 2,
                value: draft.compressEveryMessages ?? 30,
                disabled: draft.autoMemory !== true,
                onChange: (event) => set({ compressEveryMessages: Number(event.target.value) }),
              }),
            ),
          ),
          h(
            'div',
            { className: 'dym-row-between' },
            h('strong', null, t('autoMemory')),
            h(Switch, {
              checked: draft.autoMemory === true,
              onChange: (next) => set({ autoMemory: next }),
            }),
          ),
          h(
            'div',
            { className: 'dym-row', style: { flexWrap: 'wrap' } },
            confirmOpener
              ? h(
                  React.Fragment,
                  null,
                  h('span', { className: 'dym-muted' }, t('confirmSendOpener')),
                  h(
                    Button,
                    {
                      variant: 'danger',
                      busy: busy === 'opener',
                      onClick: () =>
                        run('opener', async () => {
                          await post('/automation/opener')
                          setConfirmOpener(false)
                        }),
                    },
                    t('confirm'),
                  ),
                  h(Button, { onClick: () => setConfirmOpener(false) }, t('cancel')),
                )
              : h(
                  Button,
                  {
                    busy: busy === 'opener',
                    disabled: status.enabled !== true || status.targetCount === 0,
                    onClick: () => {
                      if (status.todayOpenerSent === true) {
                        setConfirmOpener(true)
                        return
                      }
                      run('opener', () => post('/automation/opener'))
                    },
                  },
                  status.todayOpenerSent === true ? `${t('todayOpenerSent')}：${t('yes')}` : t('sendOpenerNow'),
                ),
            status.targetCount === 0 && h('span', { className: 'dym-muted' }, t('targetMissing')),
          ),
        ),
        h(
          Card,
          { title: t('status') },
          h(
            'div',
            { className: 'dym-status' },
            h('span', null, h(Dot, { tone: status.activeNow ? 'ok' : 'idle' }), `${t('phase')}：${status.phaseText ?? '—'}`),
            h('span', null, `${t('targetCount')}：${status.targetCount ?? 0}`),
            h('span', null, `${t('todayOpenerSent')}：${status.todayOpenerSent ? t('yes') : t('no')}`),
            status.lastOpenerAt && h('span', null, `${t('lastOpener')}：${formatTime(status.lastOpenerAt)}`),
            status.lastEndAt && h('span', null, `${t('lastEnd')}：${formatTime(status.lastEndAt)}`),
            h('span', null, `WS：${wsText(snap?.account, t)}`),
            h('span', null, `${t('uid')} ${snap?.account?.uid ?? '—'}`),
          ),
          h(
            'div',
            { className: 'dym-muted' },
            [
              `${t('statSent')} ${stats.sent ?? 0}`,
              `${t('statReplies')} ${stats.replies ?? 0}`,
              `${t('statOpeners')} ${stats.openers ?? 0}`,
              `${t('statEndNotices')} ${stats.endNotices ?? 0}`,
              `${t('statCompressed')} ${stats.compressed ?? 0}`,
              `${t('statBlocked')} ${stats.blocked ?? 0}`,
            ].join(' · '),
          ),
          status.lastError && h('div', { className: 'dym-alert', 'data-tone': 'error' }, status.lastError),
        ),
        h(
          Card,
          { title: t('logs') },
          (snap?.logs ?? []).length === 0
            ? h(Empty, null, t('noLogs'))
            : h(
                'div',
                { className: 'dym-log' },
                (snap?.logs ?? [])
                  .slice()
                  .reverse()
                  .map((entry, index) =>
                    h(
                      'div',
                      { key: `${entry.at}-${index}`, 'data-level': entry.level },
                      `[${formatTime(entry.at)}] ${String(entry.level ?? '').toUpperCase()} ${entry.message}${
                        entry.detail ? ` | ${entry.detail}` : ''
                      }`,
                    ),
                  ),
              ),
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Memory tab
     * ------------------------------------------------------------------ */
    function MemoryTab({ t, snap, run, busy }) {
      const memories = snap?.memories ?? []
      return h(
        Card,
        { title: t('memoryTitle'), extra: h(Badge, null, String(memories.length)) },
        h('div', { className: 'dym-muted' }, t('memoryHint')),
        memories.length === 0
          ? h(Empty, null, t('noMemory'))
          : h(
              'div',
              { className: 'dym-col' },
              memories.map((memory) =>
                h(
                  'div',
                  { key: memory.uid, className: 'dym-memory-card' },
                  h(
                    'div',
                    { className: 'dym-row-between' },
                    h(
                      'div',
                      { className: 'dym-row' },
                      h('strong', null, memory.nickname || memory.uid),
                      h(Badge, null, `${t('uid')} ${memory.uid}`),
                    ),
                    h(
                      'div',
                      { className: 'dym-row' },
                      h('span', { className: 'dym-muted' }, formatTime(memory.updatedAt)),
                      h(
                        Button,
                        {
                          busy: busy === `compress-${memory.uid}`,
                          onClick: () => run(`compress-${memory.uid}`, () => post('/memory/compress', { uid: memory.uid })),
                        },
                        t('compressMemory'),
                      ),
                    ),
                  ),
                  h('div', { className: 'dym-memory' }, memory.summary),
                  memory.facts?.length > 0 &&
                    h(
                      'div',
                      { className: 'dym-muted' },
                      `${t('facts')}：${memory.facts.join('；')}`,
                    ),
                ),
              ),
            ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Section shell
     * ------------------------------------------------------------------ */
    function DouyinSection(props) {
      const t = props.t
      const [snap, setSnap] = useState(null)
      const [error, setError] = useState('')
      const [tab, setTab] = useState('login')
      const [busy, setBusy] = useState('')
      const [toast, setToast] = useState(null)
      const [chatUid, setChatUid] = useState('')
      const toastTimer = useRef(undefined)

      const showToast = useCallback((text, tone) => {
        setToast({ text, tone: tone ?? 'ok' })
        if (toastTimer.current !== undefined) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(null), 3200)
      }, [])

      const refresh = useCallback(async () => {
        try {
          const value = await api('/state')
          setSnap(value)
          setError('')
        } catch (e) {
          setError(e.message)
        }
      }, [])

      useEffect(() => {
        refresh()
        const timer = setInterval(() => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') refresh()
        }, 2500)
        return () => {
          clearInterval(timer)
          if (toastTimer.current !== undefined) clearTimeout(toastTimer.current)
        }
      }, [refresh])

      const run = useCallback(
        async (name, operation, successText) => {
          setBusy(name)
          try {
            const value = await operation()
            if (successText !== undefined) showToast(successText)
            return value
          } catch (e) {
            showToast(e.message, 'error')
            return undefined
          } finally {
            setBusy('')
            refresh()
          }
        },
        [refresh, showToast],
      )

      const tabs = [
        { id: 'login', key: 'tabLogin' },
        { id: 'env', key: 'tabEnv' },
        { id: 'model', key: 'tabModel' },
        { id: 'contacts', key: 'tabContacts' },
        { id: 'auto', key: 'tabAuto' },
        { id: 'memory', key: 'tabMemory' },
      ]

      const account = snap?.account

      return h(
        'div',
        { className: 'dym' },
        h('style', null, css),
        h(
          'div',
          { className: 'dym-header' },
          h(
            'div',
            { className: 'dym-header-main' },
            h('div', { className: 'dym-logo' }, iconSvg()),
            h(
              'div',
              { className: 'dym-col', style: { gap: '2px' } },
              h('div', { className: 'dym-title' }, t('title')),
              h('div', { className: 'dym-muted' }, t('subtitle')),
            ),
          ),
          h(
            'div',
            { className: 'dym-status' },
            h(
              'span',
              null,
              h(Dot, { tone: hasAccount(account) ? (account.ws === 'connected' ? 'ok' : 'warn') : 'idle' }),
              hasAccount(account)
                ? `${account.nickname || account.uid} · ${wsText(account, t)}`
                : t('notLoggedIn'),
            ),
            h('span', null, `${t('targetCount')}：${snap?.automation?.targetCount ?? 0}`),
            h('span', null, snap?.automation?.phaseText ?? ''),
            h(
              'span',
              null,
              h(Dot, { tone: snap?.automation?.enabled ? (snap?.automation?.activeNow ? 'ok' : 'warn') : 'idle' }),
              snap?.automation?.enabled ? (snap?.automation?.activeNow ? t('activeNow') : t('inactive')) : t('inactive'),
            ),
          ),
        ),
        toast !== null &&
          h(
            'div',
            { className: 'dym-toast', 'data-tone': toast.tone },
            toast.text,
            h('button', {
              type: 'button',
              className: 'dym-toast-close',
              onClick: () => setToast(null),
              'aria-label': t('close'),
            }, '×'),
          ),
        error !== '' &&
          h(
            'div',
            { className: 'dym-alert', 'data-tone': 'error' },
            `${t('processError')}：${error}（Host 插件可能尚未启用，请到「插件」里确认 dsh-douyin-message 已启用并重启宿主）`,
          ),
        h(
          'div',
          { className: 'dym-tabs', role: 'tablist' },
          tabs.map((item) =>
            h(
              'button',
              {
                key: item.id,
                type: 'button',
                role: 'tab',
                'aria-selected': tab === item.id,
                className: 'dym-tab',
                'data-active': tab === item.id,
                onClick: () => setTab(item.id),
              },
              t(item.key),
            ),
          ),
        ),
        snap === null
          ? h(Empty, null, error !== '' ? t('loadFailed') : t('loading'))
          : tab === 'login'
            ? h(LoginTab, { snap, login: snap?.login, t, run, busy })
            : tab === 'env'
              ? h(EnvTab, { t, snap, run, busy })
              : tab === 'model'
                ? h(ModelTab, { t, snap, run, busy })
                : tab === 'contacts'
                  ? h(ContactsTab, { t, snap, run, busy, chatUid, setChatUid })
                  : tab === 'auto'
                    ? h(AutoTab, { t, snap, run, busy })
                    : h(MemoryTab, { t, snap, run, busy }),
      )
    }

    function iconSvg() {
      return h(
        'svg',
        { viewBox: '0 0 64 64', width: 30, height: 30, 'aria-hidden': true },
        h(
          'defs',
          null,
          h(
            'linearGradient',
            { id: 'dym-bubble', x1: '8', y1: '8', x2: '56', y2: '56', gradientUnits: 'userSpaceOnUse' },
            h('stop', { offset: '0', stopColor: '#25f4ee' }),
            h('stop', { offset: '0.55', stopColor: '#1fb6d6' }),
            h('stop', { offset: '1', stopColor: '#fe2c55' }),
          ),
        ),
        h('rect', { width: 64, height: 64, rx: 16, fill: '#111318' }),
        h('path', {
          d: 'M14 20.5A8.5 8.5 0 0 1 22.5 12h19a8.5 8.5 0 0 1 8.5 8.5v14A8.5 8.5 0 0 1 41.5 43H31.8l-8.9 7.2a2 2 0 0 1-3.2-1.6V43h-1.2A4.5 4.5 0 0 1 14 38.5z',
          fill: 'url(#dym-bubble)',
        }),
        h('path', {
          d: 'M29.4 22.6c.9-.5 2-.5 3.1-.2 1.5.4 2.4 1.4 2.7 3.1l.2 1.2c.1.6.4 1 .9 1.2.4.2.9.2 1.4-.1l1.2-.6c.5-.3 1.1-.2 1.5.3.3.4.3 1-.1 1.4l-1.7 1.5c-.6.5-.9 1.2-.8 2l.2 1.3c.2 1.4-.6 2.5-1.9 3.1-1.2.6-2.6.5-3.7-.3l-1.2-.9c-.5-.4-1.1-.5-1.7-.3l-1.6.6c-.7.3-1.5.1-2-.5-.5-.6-.5-1.4 0-2l3.9-4.1c.4-.4.4-1 0-1.4l-1.9-2c-.7-.6-.6-1.8.3-2.4z',
          fill: '#fff',
          fillOpacity: 0.92,
        }),
      )
    }

    /* ------------------------------------------------------------------ *
     * Component-local styles, theme-token based only
     * ------------------------------------------------------------------ */
    const css = `
.dym { --dym-bg: var(--dsw-alias-bg-base); display:flex; flex-direction:column; gap:14px; width:100%; max-width:860px; margin:0 auto; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.55; padding-bottom:32px; }
.dym * { box-sizing:border-box; }
.dym-header { display:flex; flex-direction:column; gap:10px; }
.dym-header-main { display:flex; gap:12px; align-items:flex-start; }
.dym-logo { flex:none; width:38px; height:38px; border-radius:10px; overflow:hidden; display:flex; }
.dym-title { font-size:17px; font-weight:700; letter-spacing:0.2px; }
.dym-muted { color:var(--dsw-alias-label-secondary); font-size:12px; }
.dym-col { display:flex; flex-direction:column; gap:8px; }
.dym-row { display:flex; align-items:center; gap:8px; }
.dym-row-between { display:flex; align-items:center; justify-content:space-between; gap:10px; }
.dym-card { background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); border-radius:12px; padding:16px; display:flex; flex-direction:column; gap:12px; }
.dym-card-title { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:14px; font-weight:600; }
.dym-field { display:flex; flex-direction:column; gap:5px; }
.dym-field-label { font-size:12px; font-weight:600; }
.dym-input, .dym-textarea, .dym-select { width:100%; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); border:1px solid var(--dsw-alias-border-l1); border-radius:8px; padding:8px 10px; font:inherit; font-size:13px; outline:none; transition:border-color .12s; }
.dym-input:focus, .dym-textarea:focus, .dym-select:focus { border-color:var(--dsw-alias-brand-primary); }
.dym-textarea { resize:vertical; min-height:80px; font-family:inherit; }
.dym-btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:6px 13px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); cursor:pointer; font:inherit; font-size:12.5px; white-space:nowrap; text-decoration:none; }
.dym-btn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); }
.dym-btn:disabled { opacity:.5; cursor:not-allowed; }
.dym-btn[data-variant="primary"] { background:var(--dsw-alias-brand-primary); border-color:transparent; color:var(--dsw-alias-label-primary-foreground); font-weight:600; }
.dym-btn[data-variant="danger"] { color:var(--dsw-alias-state-error-primary); border-color:var(--dsw-alias-state-error-primary); }
.dym-btn[data-variant="ghost"] { background:transparent; border-color:transparent; }
.dym-spinner { width:11px; height:11px; border-radius:6px; border:2px solid currentColor; border-right-color:transparent; animation:dym-spin .7s linear infinite; display:inline-block; }
@keyframes dym-spin { to { transform:rotate(360deg); } }
.dym-switch { position:relative; width:38px; height:22px; border-radius:11px; border:none; background:var(--dsw-alias-border-l2); cursor:pointer; flex:none; transition:background .15s; padding:0; }
.dym-switch[aria-checked="true"] { background:var(--dsw-alias-brand-primary); }
.dym-switch::after { content:""; position:absolute; top:2px; left:2px; width:18px; height:18px; border-radius:9px; background:#fff; transition:transform .15s; box-shadow:0 1px 2px rgba(0,0,0,.2); }
.dym-switch[aria-checked="true"]::after { transform:translateX(16px); }
.dym-status { display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center; padding:9px 12px; border-radius:10px; background:var(--dsw-alias-bg-layer-2); border:1px solid var(--dsw-alias-border-l1); font-size:12px; }
.dym-dot { width:8px; height:8px; border-radius:4px; display:inline-block; margin-right:5px; vertical-align:middle; }
.dym-dot[data-tone="ok"] { background:var(--dsw-alias-state-success-primary); }
.dym-dot[data-tone="warn"] { background:var(--dsw-alias-state-warn-primary); }
.dym-dot[data-tone="error"] { background:var(--dsw-alias-state-error-primary); }
.dym-dot[data-tone="idle"] { background:var(--dsw-alias-state-idle-primary); }
.dym-badge { display:inline-flex; align-items:center; font-size:11px; padding:1px 7px; border-radius:9px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); border:1px solid var(--dsw-alias-border-l1); white-space:nowrap; }
.dym-badge[data-tone="ok"] { color:var(--dsw-alias-state-success-primary); border-color:var(--dsw-alias-state-success-primary); }
.dym-badge[data-tone="warn"] { color:var(--dsw-alias-state-warn-primary); border-color:var(--dsw-alias-state-warn-primary); }
.dym-badge[data-tone="error"] { color:var(--dsw-alias-state-error-primary); border-color:var(--dsw-alias-state-error-primary); }
.dym-tabs { display:flex; gap:2px; flex-wrap:wrap; border-bottom:1px solid var(--dsw-alias-border-l1); padding-bottom:0; }
.dym-tab { padding:7px 12px; border-radius:8px 8px 0 0; cursor:pointer; color:var(--dsw-alias-label-secondary); border:1px solid transparent; border-bottom:none; background:transparent; font:inherit; font-size:12.5px; }
.dym-tab:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-interactive-bg-hover); }
.dym-tab[data-active="true"] { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1); border-color:var(--dsw-alias-border-l1); font-weight:600; }
.dym-list { display:flex; flex-direction:column; gap:4px; max-height:420px; overflow:auto; padding-right:2px; }
.dym-item { display:flex; gap:10px; align-items:center; padding:8px 10px; border-radius:9px; border:1px solid transparent; cursor:pointer; }
.dym-item:hover { background:var(--dsw-alias-interactive-bg-hover); }
.dym-item[data-active="true"] { border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-interactive-bg-active); }
.dym-avatar { width:34px; height:34px; border-radius:17px; object-fit:cover; background:var(--dsw-alias-bg-layer-2); flex:none; display:flex; align-items:center; justify-content:center; font-size:13px; font-weight:600; color:var(--dsw-alias-label-secondary); overflow:hidden; }
.dym-qr { width:220px; height:220px; border-radius:12px; border:1px solid var(--dsw-alias-border-l1); background:#fff; display:flex; align-items:center; justify-content:center; overflow:hidden; flex:none; }
.dym-verify-frame { width:100%; height:560px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:#fff; }
.dym-chat { display:flex; flex-direction:column; gap:6px; max-height:320px; overflow:auto; padding:10px; background:var(--dsw-alias-bg-layer-2); border-radius:10px; }
.dym-msg { max-width:80%; padding:6px 10px; border-radius:10px; font-size:12px; white-space:pre-wrap; word-break:break-word; }
.dym-msg[data-role="user"] { align-self:flex-start; background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); }
.dym-msg[data-role="assistant"] { align-self:flex-end; background:var(--dsw-alias-brand-primary); color:var(--dsw-alias-label-primary-foreground); }
.dym-log { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:11px; white-space:pre-wrap; word-break:break-all; max-height:240px; overflow:auto; background:var(--dsw-alias-bg-layer-2); border-radius:8px; padding:8px; display:flex; flex-direction:column; gap:2px; }
.dym-log [data-level="error"] { color:var(--dsw-alias-state-error-primary); }
.dym-log [data-level="warn"] { color:var(--dsw-alias-state-warn-primary); }
.dym-alert { padding:8px 11px; border-radius:8px; font-size:12px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); }
.dym-alert[data-tone="error"] { color:var(--dsw-alias-state-error-primary); border-color:var(--dsw-alias-state-error-primary); }
.dym-alert[data-tone="warn"] { color:var(--dsw-alias-state-warn-primary); border-color:var(--dsw-alias-state-warn-primary); }
.dym-toast { position:sticky; top:8px; z-index:20; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 12px; border-radius:9px; font-size:12px; background:var(--dsw-alias-bg-overlay); border:1px solid var(--dsw-alias-border-l2); box-shadow:0 6px 20px rgba(0,0,0,.16); }
.dym-toast[data-tone="error"] { color:var(--dsw-alias-state-error-primary); border-color:var(--dsw-alias-state-error-primary); }
.dym-toast-close { border:none; background:transparent; color:inherit; cursor:pointer; font-size:16px; line-height:1; padding:0 2px; }
.dym-check { display:flex; flex-direction:column; gap:2px; padding:8px 10px; border-radius:9px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); }
.dym-hint { color:var(--dsw-alias-state-warn-primary); font-size:12px; }
.dym-seg { display:inline-flex; gap:2px; padding:2px; border-radius:9px; background:var(--dsw-alias-bg-layer-2); border:1px solid var(--dsw-alias-border-l1); width:fit-content; }
.dym-seg-btn { padding:5px 14px; border-radius:7px; border:none; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font:inherit; font-size:12.5px; }
.dym-seg-btn[data-active="true"] { background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font-weight:600; box-shadow:0 1px 3px rgba(0,0,0,.12); }
.dym-sep { height:1px; background:var(--dsw-alias-border-l1); }
.dym-memory { padding:9px 11px; border-radius:9px; background:var(--dsw-alias-bg-layer-2); border:1px solid var(--dsw-alias-border-l1); white-space:pre-wrap; font-size:12px; }
.dym-memory-card { display:flex; flex-direction:column; gap:8px; padding:12px; border-radius:10px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); }
.dym-test-result { padding:6px 10px; border-radius:8px; background:var(--dsw-alias-bg-layer-2); border:1px solid var(--dsw-alias-border-l1); font-size:12px; max-width:100%; }
.dym-empty { padding:22px 12px; text-align:center; color:var(--dsw-alias-label-secondary); font-size:12px; }
`

    return {
      name: NS,
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${NS}: dictionaries`)
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: NS,
              order: 25,
              label: () => t('nav'),
              locale: NS,
            },
            () => h(DouyinSection, { t }),
          ),
        )
      },
    }
  },
})
