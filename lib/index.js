// 注入简体中文思考规则，并在每轮第一步追加中文锚点消息。
// 规则经 systemPrompt.section 注册；锚点需作为 user 消息进入当步消息，故经 agent/pre-step 追加，并以 notice 形式展示。
// 配置项：enabled（false 关闭）、order（默认 11000）、text、anchor（false 关闭锚点）。
export const name = 'dsh-thinking-zh'
export const inject = ['systemPrompt']
const SECTION_TEXT = '内部思考过程（分析/推理/计划/自检）全程直接用简体中文，不要先用英文想完再翻译；思考中的英文原文、代码、路径、报错等照原样引用，不翻译。'
const ANCHOR_TEXT = '内部思考用简体中文，英文原文原样引用'
let anchorSequence = 0

// 创建中文锚点消息，id 由时间戳与递增序号保证唯一，避免同一毫秒内多条锚点冲突；source 以 notice 形式展示。
function createAnchor(anchorText) {
  anchorSequence += 1
  return {
    id: `${name}-${Date.now().toString(36)}-${anchorSequence}`,
    role: 'user',
    content: [{ type: 'text', text: anchorText }],
    source: {
      kind: name,
      form: 'notice',
      summary: '中文思考提醒'
    }
  }
}

// 按配置注册系统提示段与每轮第一步的锚点注入；prepend 让本监听器先运行，锚点排在当步消息末尾。
export function apply(ctx, config) {
  config = config ?? {}
  if (config.enabled === false) return
  const order = Number.isFinite(config.order) ? config.order : 11000
  const sectionText = typeof config.text === 'string' && config.text.trim()
    ? config.text
    : SECTION_TEXT
  const anchorText = typeof config.anchor === 'string' && config.anchor.trim()
    ? config.anchor
    : ANCHOR_TEXT

  ctx.systemPrompt.section({
    name,
    order,
    interpolate: false,
    text: sectionText
  })
  if (config.anchor === false) return

  // 在每轮第一步追加锚点；next() 异常照常抛出以保留监听器链的异常传播，其余异常保留原决策。
  const handlePreStep = async (payload, next) => {
    const decision = await next()

    try {
      if (!decision || decision.kind === 'reject') return decision
      if (payload?.signal?.aborted) return decision
      if (payload?.step !== 1) return decision
      const messages = decision.messages
      if (!messages?.length) return decision
      return {
        ...decision,
        messages: [...messages, createAnchor(anchorText)]
      }
    } catch (error) {
      ctx.logger?.warn?.(`${name}: pre-step 注入失败`, error)
      return decision
    }
  }
  ctx.on('agent/pre-step', handlePreStep, { prepend: true })
}
