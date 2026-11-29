/** Shared helpers: time, ids, small formatting utilities. */

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Random integer in [min, max]. */
export function randInt(min, max) {
  const lo = Math.ceil(min)
  const hi = Math.floor(max)
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return Math.max(0, Math.floor(min) || 0)
  return lo + Math.floor(Math.random() * (hi - lo + 1))
}

export function nowIso() {
  return new Date().toISOString()
}

/** Local YYYY-MM-DD. */
export function localDateKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** "HH:MM" -> minutes since midnight, or null. */
export function parseClock(value) {
  if (typeof value !== 'string') return null
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const hours = Number(m[1])
  const minutes = Number(m[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function formatClock(minutes) {
  const safe = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

/**
 * Window state for a start/end pair. A start later than the end crosses
 * midnight, so the window stays one contiguous interval.
 */
export function windowState(startMinutes, endMinutes, now = new Date()) {
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (startMinutes === endMinutes) return { active: true, crossesMidnight: false, start: startMinutes, end: endMinutes }
  const crossesMidnight = startMinutes > endMinutes
  const active = crossesMidnight
    ? minutes >= startMinutes || minutes < endMinutes
    : minutes >= startMinutes && minutes < endMinutes
  return { active, crossesMidnight, start: startMinutes, end: endMinutes }
}

export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function oneLine(value, max = 120) {
  const text = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/** Strip common model artifacts so a chat reply looks like a human text. */
export function cleanReply(text, maxChars = 180) {
  let out = String(text ?? '')
    .replace(/\r/g, '')
    .trim()
  // Drop wrapping quotes, code fences and markdown emphasis.
  out = out.replace(/^```[\s\S]*?```$/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').trim())
  out = out.replace(/^["“'‘]|["”'’]$/g, '').trim()
  out = out.replace(/\*\*([^*]+)\*\*/g, '$1')
  out = out.replace(/[`~]/g, '')
  // Keep only the first paragraph when the model writes an essay.
  const firstPara = out.split(/\n{2,}/)[0]
  if (firstPara && firstPara.trim() !== '') out = firstPara
  out = out.replace(/\n+/g, ' ')
  if (out.length > maxChars) out = out.slice(0, maxChars)
  return out.trim()
}

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Tolerant JSON extraction from a model reply. */
export function parseLooseJson(text) {
  const raw = String(text ?? '').trim()
  if (raw === '') return null
  const candidates = [raw]
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw)
  if (fence) candidates.push(fence[1])
  const firstBrace = raw.indexOf('{')
  const lastBrace = raw.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(raw.slice(firstBrace, lastBrace + 1))
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      if (parsed !== null && typeof parsed === 'object') return parsed
    } catch {
      // try the next candidate
    }
  }
  return null
}

/**
 * Conservative high-risk patterns for Douyin private messages. Used to explain
 * a 10509 rejection and to drop unsafe auto-generated replies before sending.
 */
export function riskyContentReasons(text) {
  const value = String(text ?? '')
  if (value.trim() === '') return []
  const reasons = []
  if (/https?:\/\/|www\.|\.com\b|\.cn\b/i.test(value)) reasons.push('包含链接或网址')
  if (/微信|薇信|vx|wx号|加\s*v|扣扣|qq号|私聊我|加我|联系方式/i.test(value)) reasons.push('包含站外联系方式')
  if (/转账|红包|借钱|投资|理财|返利|刷单|兼职|日赚|贷款|博彩|赌博|彩票/i.test(value)) reasons.push('包含金钱/营销敏感词')
  if (/\d{6,}/.test(value) && !/^\d{4}[-/]\d{1,2}/.test(value)) reasons.push('包含较长数字串（可能被识别为号码）')
  if (/二维码|扫码|点击领取|免费领|福利群/i.test(value)) reasons.push('包含引流/领取类话术')
  return reasons
}

/**
 * Turns a raw IM message `content` field into display text. Douyin mixes plain
 * text with JSON payloads (shares, system tips, cards); the settings list must
 * never show the raw JSON blob.
 */
export function displayMessageText(raw, maxChars = 120) {
  const text = String(raw ?? '').trim()
  if (text === '') return ''
  if (!text.startsWith('{') && !text.startsWith('[')) return text.slice(0, maxChars)
  try {
    const value = JSON.parse(text)
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      if (typeof value.text === 'string' && value.text.trim() !== '') return value.text.trim().slice(0, maxChars)
      if (typeof value.tips === 'string' && value.tips.trim() !== '') {
        return value.tips.replace(/\{\{\d+\}\}/g, '').trim().slice(0, maxChars)
      }
      const aweType = Number(value.aweType ?? 0)
      if (aweType === 800 || value.cover_url || value.itemId) return '[分享视频]'
      if (aweType === 115) return '[系统提示]'
      if (aweType === 256) return '[互动提示]'
      if (typeof value.content_name === 'string' && value.content_name !== '') {
        return `[分享] ${value.content_name.slice(0, 40)}`
      }
      if (typeof value.emoji === 'string') return value.emoji
      return '[卡片消息]'
    }
  } catch {
    // fall through to the raw text
  }
  return text.slice(0, maxChars)
}
