import { hookLabels, type ShareCard } from './shareCodec'

export type CardRatio = 'portrait' | 'square'
export type CardTheme = 'paper' | 'slate'

const palettes = {
  paper: { paper: '#FAF8F5', ink: '#1C1917', muted: '#5F584C', accent: '#3F6212', rule: '#DAD2C2', quote: '#F0ECE3', pill: '#E8EEDC' },
  slate: { paper: '#1C1917', ink: '#FAF8F5', muted: '#DACDC1', accent: '#C9DBA9', rule: '#574D43', quote: '#2B2520', pill: '#37422B' },
}

const pixelRatio = 2
const width = 540
const inset = 36
const innerWidth = width - 2 * inset
const serif = 'Georgia, "Times New Roman", serif'
const sans = '"Segoe UI", system-ui, sans-serif'
const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null
const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

function wrap(context: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = []
  let line = ''
  const fits = (value: string) => context.measureText(value.trimEnd()).width <= max
  const segments = words?.segment(text) ?? text.split(/(\s+)/).map((segment) => ({ segment }))
  for (const { segment } of segments) {
    const candidate = line + (line ? segment : segment.trimStart())
    if (fits(candidate)) {
      line = candidate
      continue
    }
    if (line.trim()) lines.push(line.trimEnd())
    line = ''
    const token = segment.trimStart()
    const characters = graphemes?.segment(token) ?? Array.from(token, (character) => ({ segment: character }))
    for (const { segment: character } of characters) {
      if (line && !fits(line + character)) {
        lines.push(line.trimEnd())
        line = ''
      }
      line += character
    }
  }
  if (line.trim()) lines.push(line.trimEnd())
  return lines
}

export function renderShareCard(canvas: HTMLCanvasElement, card: ShareCard, ratio: CardRatio, theme: CardTheme) {
  const height = ratio === 'portrait' ? 675 : 540
  canvas.width = width * pixelRatio
  canvas.height = height * pixelRatio
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is unavailable.')
  const ctx = context
  ctx.scale(pixelRatio, pixelRatio)
  ctx.textBaseline = 'alphabetic'
  const colors = palettes[theme]

  function box(x: number, y: number, w: number, h: number, radius: number, color: string) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radius)
    ctx.fillStyle = color
    ctx.fill()
  }

  function rule(y: number) {
    ctx.beginPath()
    ctx.moveTo(inset, y)
    ctx.lineTo(width - inset, y)
    ctx.strokeStyle = colors.rule
    ctx.lineWidth = 1
    ctx.stroke()
  }

  function label(text: string, y: number, x = inset) {
    ctx.font = '700 11px ' + sans
    ctx.fillStyle = colors.accent
    ctx.fillText(text, x, y)
  }

  ctx.fillStyle = colors.paper
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = colors.rule
  ctx.strokeRect(13.5, 13.5, width - 27, height - 27)
  box(inset, 30, 35, 35, 8, colors.pill)
  ctx.strokeStyle = colors.accent
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.arc(inset + 16, 46, 6.5, 0, Math.PI * 2)
  ctx.moveTo(inset + 21, 51)
  ctx.lineTo(inset + 25, 55)
  ctx.stroke()
  label('DECONSTRUCTED WITH LENS & LOOM', 51, inset + 47)
  rule(77)

  ctx.font = '600 11px ' + sans
  const pills: { text: string; width: number; x: number; row: number }[] = []
  let nextX = inset
  let row = 0
  for (const hook of card.hooks) {
    const text = hookLabels[hook]
    const pillWidth = Math.ceil(ctx.measureText(text).width) + 21
    if (nextX + pillWidth > width - inset) {
      nextX = inset
      row++
    }
    pills.push({ text, width: pillWidth, x: nextX, row })
    nextX += pillWidth + 6
  }
  const hookHeight = pills.length ? row * 25 + 21 : 17
  const pivot = card.pivot === 'steelman' ? card.steelman : card.curiosity
  const textBlocks = [
    { label: 'THE CLAIM', text: card.claim, size: ratio === 'portrait' ? 30 : 26, quoted: true },
    { label: 'THE MISSING QUESTION', text: card.verification, size: ratio === 'portrait' ? 25 : 22, quoted: false },
    { label: 'CURIOSITY PIVOT', text: pivot, size: ratio === 'portrait' ? 25 : 22, quoted: false },
  ]

  function layout(scale: number) {
    return textBlocks.map((block) => {
      const size = Math.max(9, Math.round(block.size * scale))
      const font = size + 'px ' + serif
      ctx.font = font
      const lines = wrap(ctx, block.text, innerWidth - (block.quoted ? 37 : 0))
      return { ...block, size, font, lines, leading: Math.ceil(size * 1.27) }
    })
  }

  const startY = 100
  const footerY = height - 61
  const textY = (block: ReturnType<typeof layout>[number]) => block.quoted ? 18 + block.size : 10 + block.size
  const blockHeight = (block: ReturnType<typeof layout>[number]) =>
    textY(block) + Math.max(0, block.lines.length - 1) * block.leading + (block.quoted ? 18 : 7)
  const totalHeight = (blocks: ReturnType<typeof layout>) =>
    blocks.reduce((total, block) => total + blockHeight(block), 0) + hookHeight + 17 + 3 * 17
  const available = footerY - startY - 15
  let scale = 1
  let blocks = layout(scale)
  while (totalHeight(blocks) > available && scale > 0.4) {
    scale -= 0.05
    blocks = layout(scale)
  }

  const gap = 17 + Math.min(16, Math.max(0, Math.floor((available - totalHeight(blocks)) / 3)))
  let y = startY
  for (const [index, block] of blocks.entries()) {
    label(block.label, y)
    if (block.quoted) {
      box(inset, y + 10, innerWidth, blockHeight(block) - 10, 8, colors.quote)
      ctx.fillStyle = colors.accent
      ctx.fillRect(inset, y + 17, 2, blockHeight(block) - 24)
    }
    ctx.font = block.font
    ctx.fillStyle = colors.ink
    block.lines.forEach((line, lineIndex) => {
      ctx.fillText(line, inset + (block.quoted ? 17 : 0), y + textY(block) + lineIndex * block.leading)
    })
    y += blockHeight(block) + gap
    if (index !== 0) continue
    label('ATTENTION HOOKS FLAGGED', y)
    if (pills.length) {
      ctx.font = '600 11px ' + sans
      for (const pill of pills) {
        const top = y + 9 + pill.row * 25
        box(pill.x, top, pill.width, 21, 10, colors.pill)
        ctx.fillStyle = colors.accent
        ctx.fillText(pill.text, pill.x + 10, top + 14)
      }
    } else {
      ctx.font = '13px ' + sans
      ctx.fillStyle = colors.muted
      ctx.fillText('No common hooks flagged', inset, y + 21)
    }
    y += hookHeight + 17 + gap
  }

  rule(footerY)
  ctx.fillStyle = colors.ink
  ctx.font = 'italic 17px ' + serif
  ctx.fillText('Pause the scroll. Think deeper.', inset, footerY + 28)
  ctx.fillStyle = colors.muted
  ctx.font = '600 11px ' + sans
  ctx.textAlign = 'right'
  ctx.fillText('LENS & LOOM', width - inset, footerY + 28)
}

export function cardPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG export is unavailable.')), 'image/png')
  })
}
