import { cleanReply, displayMessageText, parseLooseJson } from './util.js'

/** Formats recent transcript lines for a model prompt (bounded). */
export function transcriptForPrompt(messages, limit = 40) {
  const recent = messages.slice(-limit)
  const lines = []
  for (const message of recent) {
    const who = message.role === 'assistant' ? '我' : '对方'
    const text = displayMessageText(message.text, 300).replace(/\s+/g, ' ').trim()
    if (text === '') continue
    lines.push(`${who}：${text.slice(0, 300)}`)
  }
  return lines.join('\n')
}

export function memoryBlock(memory) {
  if (memory === null || memory === undefined) return ''
  const parts = []
  if (typeof memory.summary === 'string' && memory.summary.trim() !== '') parts.push(`长期记忆摘要：${memory.summary.trim()}`)
  if (Array.isArray(memory.facts) && memory.facts.length > 0) {
    parts.push(`需要记住的事实：\n${memory.facts.slice(0, 16).map((fact) => `- ${fact}`).join('\n')}`)
  }
  return parts.join('\n')
}

/**
 * Compresses a conversation into a durable memory record. The previous memory is
 * merged so long relationships keep older facts while the summary stays short.
 */
export async function compressConversation({ llm, store, uid, nickname, persona, selection, transcript, logger, force = false }) {
  const messages = Array.isArray(transcript?.messages) ? transcript.messages : []
  const previous = store.loadMemory(uid)
  if (!force && previous.summary !== '' && messages.length - previous.messageCountAtCompression < 8) {
    return { skipped: true, memory: previous }
  }
  if (messages.length < 2) return { skipped: true, memory: previous }

  const history = transcriptForPrompt(messages, 80)
  const previousBlock = memoryBlock(previous)
  const system = [
    persona ?? '',
    '你在维护一段抖音私信的长期记忆。只输出 JSON，不要输出任何解释。',
  ]
    .filter((part) => part !== '')
    .join('\n')
  const user = [
    previousBlock === '' ? '（还没有长期记忆）' : `已有长期记忆：\n${previousBlock}`,
    '',
    '下面是最近一段聊天记录：',
    history,
    '',
    '请把聊天记录压缩成长期记忆，输出严格 JSON：',
    '{"summary":"120-200字的中文总结，包含关系状态、最近聊了什么、对方近期的重要情绪和事件",',
    '"facts":["稳定的个人信息或偏好，例如昵称、城市、职业、爱好；没有就省略", "对方最近提到的具体事情、约定或需要跟进的点"],',
    '"nickname":"对方在聊天中让你称呼的名字，没有就留空"}',
    '要求：facts 最多 10 条，每条不超过 30 字；不要编造；不要包含任何敏感隐私。',
  ].join('\n')

  let raw
  try {
    raw = await llm.generate({ selection, system, user, maxTokens: 900, temperature: 0.3 })
  } catch (error) {
    logger?.warn('长期记忆压缩失败', error instanceof Error ? error.message : String(error))
    return { skipped: true, memory: previous, error: error instanceof Error ? error.message : String(error) }
  }

  const parsed = parseLooseJson(raw)
  let summary = ''
  let facts = []
  let name = ''
  if (parsed !== null) {
    summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : ''
    facts = Array.isArray(parsed.facts)
      ? parsed.facts
          .filter((item) => typeof item === 'string' && item.trim() !== '')
          .map((item) => item.trim().slice(0, 60))
          .slice(0, 10)
      : []
    name = typeof parsed.nickname === 'string' ? parsed.nickname.trim().slice(0, 30) : ''
  }
  if (summary === '') {
    summary = cleanReply(raw, 400)
  }
  if (summary === '') return { skipped: true, memory: previous }

  const memory = store.saveMemory({
    uid,
    nickname: name !== '' ? name : previous.nickname !== '' ? previous.nickname : nickname ?? '',
    summary,
    facts: facts.length > 0 ? facts : previous.facts,
    messageCountAtCompression: messages.length,
  })
  return { skipped: false, memory }
}
