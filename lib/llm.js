/**
 * Thin facade over the Harness `llm` service plus the live model catalog.
 * All calls go through the profile's configured provider credentials, so the
 * plugin never stores API keys.
 */
export class LlmGateway {
  constructor(ctx, logger) {
    this.ctx = ctx
    this.logger = logger
  }

  service() {
    return this.ctx.get('llm')
  }

  defaultModelService() {
    return this.ctx.get('agentDefaultModel')
  }

  currentSelection() {
    try {
      const selection = this.defaultModelService()?.currentSelection?.()
      if (selection !== null && typeof selection === 'object') {
        return {
          provider: typeof selection.provider === 'string' ? selection.provider : '',
          model: typeof selection.model === 'string' ? selection.model : '',
          reasoningEffort: typeof selection.reasoningEffort === 'string' ? selection.reasoningEffort : '',
        }
      }
    } catch {
      // fall through to empty selection
    }
    return { provider: '', model: '', reasoningEffort: '' }
  }

  /** Provider list with per-provider models; failures stay per-provider. */
  async catalog() {
    const llm = this.service()
    if (llm === undefined || llm === null) {
      return { available: false, providers: [], error: '当前 profile 未挂载模型服务（llm）' }
    }
    let providers = []
    try {
      providers = llm.listProviders() ?? []
    } catch (error) {
      return { available: false, providers: [], error: errorText(error) }
    }
    const out = []
    for (const provider of providers) {
      const entry = { id: provider.id, name: provider.name ?? provider.id, models: [], error: '' }
      try {
        const models = await llm.listModels(provider.id)
        entry.models = (models ?? []).map((model) => ({
          id: model.id,
          name: model.name ?? model.id,
          description: typeof model.description === 'string' ? model.description : '',
        }))
      } catch (error) {
        entry.error = errorText(error)
      }
      out.push(entry)
    }
    return { available: true, providers: out, error: '' }
  }

  modelUsable(selection) {
    return Boolean(
      selection !== null &&
        typeof selection === 'object' &&
        typeof selection.provider === 'string' &&
        selection.provider !== '' &&
        typeof selection.model === 'string' &&
        selection.model !== '',
    )
  }

  /**
   * Reasoning-effort choices advertised by the adapter that owns one exact
   * route. Models without reasoning control return an empty list instead of
   * failing the settings page.
   */
  async modelReasoning(selection) {
    if (!this.modelUsable(selection)) return { efforts: [], defaultEffort: '' }
    const llm = this.service()
    if (llm === undefined || llm === null) throw new Error('当前 profile 未挂载模型服务（llm）')
    const info = await llm.resolveModelInfo(selection.provider, selection.model, AbortSignal.timeout(15000))
    const reasoning = info?.reasoning
    const efforts = Array.isArray(reasoning?.efforts)
      ? reasoning.efforts
          .filter((effort) => effort !== null && typeof effort === 'object' && typeof effort.id === 'string')
          .map((effort) => ({
            id: effort.id,
            name: typeof effort.name === 'string' && effort.name !== '' ? effort.name : effort.id,
            description: typeof effort.description === 'string' ? effort.description : '',
          }))
      : []
    return {
      efforts,
      defaultEffort: typeof reasoning?.defaultEffort === 'string' ? reasoning.defaultEffort : '',
    }
  }

  /**
   * Streams one model call and returns the concatenated text. `messages` is a
   * single user turn carrying the transcript, which keeps history handling
   * independent of provider-specific message schemas.
   */
  async generate({ selection, system, user, maxTokens = 400, temperature = 0.8, signal }) {
    if (!this.modelUsable(selection)) throw new Error('尚未选择模型：请先在「模型与人设」里选择供应商和模型')
    const llm = this.service()
    if (llm === undefined || llm === null) throw new Error('当前 profile 未挂载模型服务（llm）')
    const options = {
      provider: selection.provider,
      model: selection.model,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
      maxTokens,
      temperature,
      ...(typeof selection.reasoningEffort === 'string' && selection.reasoningEffort !== ''
        ? { reasoningEffort: selection.reasoningEffort }
        : {}),
      ...(signal === undefined ? {} : { signal }),
    }
    let text = ''
    let failure = ''
    for await (const chunk of llm.stream(options)) {
      if (chunk === null || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta') text += chunk.text
      else if (chunk.type === 'finish') {
        const reason = chunk.reason
        if (reason?.kind === 'error' || reason?.kind === 'aborted') {
          failure = reason.failure?.message
            ? `${reason.failure.message}${reason.failure.code ? ` (${reason.failure.code})` : ''}`
            : reason.kind === 'aborted'
              ? '模型请求已取消'
              : '模型请求失败'
        }
      }
    }
    if (failure !== '') throw new Error(failure)
    return text.trim()
  }
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}
