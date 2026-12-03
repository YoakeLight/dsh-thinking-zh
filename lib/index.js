export const name = 'dsh-thinking-zh'

export const inject = ['systemPrompt']

const DEFAULT_ORDER = 12000

const SECTION_NAME = 'dsh-thinking-zh'

const SECTION_TEXT = `思考语言要求：
思考（thinking / reasoning）全程使用简体中文，禁止先用英文思考再翻译，提问、代码、日志、文件名、工具结果即使是英文，思考过程也不例外；英文原文原样引用，不翻译，引用之外仍用简体中文。`

const ANCHOR_TEXT = '内部思考用简体中文；英文原文原样引用'

const NOTICE_SUMMARY = '中文思考提醒'

let sequence = 0

function anchorMessage(anchorText) {
  sequence += 1

  return {
    id: `dsh-thinking-zh-${Date.now().toString(36)}-${sequence}`,
    role: 'user',
    content: [{ type: 'text', text: anchorText }],
    source: {
      kind: name,
      form: 'notice',
      summary: NOTICE_SUMMARY,
    },
  }
}

export function apply(ctx, config = {}) {
  if (config?.enabled === false) return

  const order = Number.isFinite(config?.order) ? config.order : DEFAULT_ORDER
  const sectionText = typeof config?.text === 'string' && config.text.trim() !== '' ? config.text : SECTION_TEXT
  const anchorText = config?.anchor === false
    ? null
    : typeof config?.anchor === 'string' && config.anchor.trim() !== '' ? config.anchor : ANCHOR_TEXT

  ctx.systemPrompt.section({
    name: SECTION_NAME,
    order,
    interpolate: false,
    text: sectionText,
  })

  if (anchorText === null) return

  ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next()

    try {
      if (!decision || decision.kind === 'reject') return decision
      if (payload?.signal?.aborted) return decision
      if (payload?.step !== 1) return decision

      const messages = decision.messages
      if (!messages?.length) return decision

      return { ...decision, messages: [...messages, anchorMessage(anchorText)] }
    } catch (error) {
      ctx.logger?.warn?.('dsh-thinking-zh: pre-step 注入失败', error)
      return decision
    }
  }, { prepend: true })
}
