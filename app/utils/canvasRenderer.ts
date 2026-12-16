import type { ChartNode, ChartRow, ChartState, ConnectorStyle, ImageCropConfig } from '~/types/chart'
import { loadImageElement } from '~/utils/imageProcessor'
import { PLACEHOLDER_BG_COLOR, PLACEHOLDER_ICON_COLOR, type PlaceholderVariant } from '~/utils/placeholders'

export interface RenderOptions {
  scale?: number
}

export interface RenderResult {
  requestedScale: number
  appliedScale: number
  wasDownscaled: boolean
  canvasWidth: number
  canvasHeight: number
  failedImagesCount: number
}

const FONT_FAMILY = '"Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
const FONT_LOAD_TIMEOUT_MS = 2500
// Keep within iOS Safari / WebKit canvas backing-store limits (~16.7M pixels)
const MAX_CANVAS_DIMENSION = 8192
const MAX_CANVAS_PIXELS = 16_000_000

async function ensureFontsLoaded(timeoutMs = FONT_LOAD_TIMEOUT_MS): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return

  const weights = ['400 16px Pretendard', '500 21px Pretendard', '700 20px Pretendard', '800 46px Pretendard']
  const loadTasks = Promise.allSettled([
    document.fonts.ready,
    ...weights.map((descriptor) => document.fonts.load(descriptor)),
  ])

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      loadTasks,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 3): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []

  const paragraphs = trimmed.split('\n')
  const lines: string[] = []

  for (const para of paragraphs) {
    if (!para) {
      lines.push('')
      continue
    }

    let currentLine = ''
    // Split by characters while respecting spaces so Korean & English both wrap cleanly
    const chars = Array.from(para)
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i]!
      const testLine = currentLine + ch
      if (ctx.measureText(testLine).width > maxWidth && currentLine.length > 0) {
        // Try to break at last space if it's reasonably close
        const lastSpace = currentLine.lastIndexOf(' ')
        if (lastSpace > currentLine.length * 0.45) {
          lines.push(currentLine.slice(0, lastSpace).trimEnd())
          currentLine = currentLine.slice(lastSpace + 1) + ch
        } else {
          lines.push(currentLine.trimEnd())
          currentLine = ch === ' ' ? '' : ch
        }
      } else {
        currentLine = testLine
      }
    }
    if (currentLine.trim().length > 0) {
      lines.push(currentLine.trimEnd())
    }
  }

  if (lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines)
    const last = clipped[maxLines - 1] ?? ''
    clipped[maxLines - 1] = last.length > 1 ? `${last.slice(0, -1)}…` : `${last}…`
    return clipped
  }

  return lines
}

function drawPlaceholderAvatar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  variant: PlaceholderVariant,
) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.clip()

  ctx.fillStyle = PLACEHOLDER_BG_COLOR
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

  ctx.fillStyle = PLACEHOLDER_ICON_COLOR

  if (variant === 'profile') {
    // Twitter default profile avatar: head + rounded shoulders clipped to circle
    ctx.beginPath()
    ctx.arc(cx, cy - radius * 0.29, radius * 0.32, 0, Math.PI * 2)
    ctx.fill()

    ctx.beginPath()
    ctx.ellipse(cx, cy + radius * 1.02, radius * 0.68, radius * 0.84, 0, Math.PI, Math.PI * 2)
    ctx.closePath()
    ctx.fill()
  } else {
    // Camera avatar using unified background & icon colors (normalized to 24x24 viewBox)
    const unit = radius / 12
    ctx.translate(cx - 12 * unit, cy - 12 * unit)
    ctx.scale(unit, unit)

    // Camera viewfinder bump
    ctx.beginPath()
    ctx.moveTo(9, 8.2)
    ctx.lineTo(10.1, 6)
    ctx.lineTo(13.9, 6)
    ctx.lineTo(15, 8.2)
    ctx.closePath()
    ctx.fill()

    // Camera body
    ctx.beginPath()
    ctx.roundRect(5, 8, 14, 10, 2)
    ctx.fill()

    // Lens outer cutout
    ctx.fillStyle = PLACEHOLDER_BG_COLOR
    ctx.beginPath()
    ctx.arc(12, 13, 2.9, 0, Math.PI * 2)
    ctx.fill()

    // Flash dot
    ctx.beginPath()
    ctx.arc(16.5, 10.2, 0.75, 0, Math.PI * 2)
    ctx.fill()

    // Lens inner circle
    ctx.fillStyle = PLACEHOLDER_ICON_COLOR
    ctx.beginPath()
    ctx.arc(12, 13, 1.6, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()

  return {
    requestedScale,
    appliedScale,
    wasDownscaled,
    canvasWidth: targetW,
    canvasHeight: targetH,
    failedImagesCount,
  }
}

function drawCircleImageOrFallback(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  image: ImageCropConfig | null,
  loadedImg: HTMLImageElement | null,
  placeholderVariant: PlaceholderVariant,
  options: {
    borderColor: string
    highlighted: boolean
    highlightColor: string
    cutoutColor?: string
  },
) {
  ctx.save()

  // Background-colored cutout ring to separate overlapping circles cleanly
  if (options.cutoutColor) {
    ctx.beginPath()
    ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2)
    ctx.fillStyle = options.cutoutColor
    ctx.fill()
  }

  // Crisp outer accent ring if highlighted
  if (options.highlighted) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, radius + (options.cutoutColor ? 6 : 5), 0, Math.PI * 2)
    ctx.strokeStyle = options.highlightColor
    ctx.globalAlpha = 0.32
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }

  // Base circle fill
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fillStyle = loadedImg ? '#E2E8F0' : PLACEHOLDER_BG_COLOR
  ctx.fill()

  if (loadedImg) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.clip()

    const imgW = loadedImg.naturalWidth || loadedImg.width
    const imgH = loadedImg.naturalHeight || loadedImg.height
    const baseScale = Math.max((radius * 2) / imgW, (radius * 2) / imgH)
    const zoom = Math.max(1, image?.zoom ?? 1)
    const drawW = imgW * baseScale * zoom
    const drawH = imgH * baseScale * zoom
    const maxPanX = Math.max(0, (drawW - radius * 2) / 2)
    const maxPanY = Math.max(0, (drawH - radius * 2) / 2)
    const offsetX = Math.max(-1, Math.min(1, image?.offsetX ?? 0))
    const offsetY = Math.max(-1, Math.min(1, image?.offsetY ?? 0))

    const dx = cx - drawW / 2 + offsetX * maxPanX
    const dy = cy - drawH / 2 + offsetY * maxPanY

    ctx.drawImage(loadedImg, dx, dy, drawW, drawH)
    ctx.restore()
  } else {
    drawPlaceholderAvatar(ctx, cx, cy, radius, placeholderVariant)
  }

  // Crisp circle border
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.lineWidth = options.highlighted ? 3.5 : 2
  ctx.strokeStyle = options.highlighted ? options.highlightColor : options.borderColor
  ctx.stroke()

  ctx.restore()

  return {
    requestedScale,
    appliedScale,
    wasDownscaled,
    canvasWidth: targetW,
    canvasHeight: targetH,
    failedImagesCount,
  }
}

function drawConnector(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  style: ConnectorStyle,
  color: string,
) {
  if (style === 'none' || x2 - x1 < 4) return

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color

  if (style === 'solid') {
    ctx.lineWidth = 2.5
    ctx.lineCap = 'butt'
    ctx.beginPath()
    ctx.moveTo(x1, y)
    ctx.lineTo(x2, y)
    ctx.stroke()
  } else if (style === 'arrow') {
    const midX = (x1 + x2) / 2
    const gap = Math.min(22, (x2 - x1) * 0.35)

    // Left and right segments if there's enough space; tuck 2px under circle borders for seamless join
    if (x2 - x1 > 46) {
      ctx.lineWidth = 2.5
      ctx.lineCap = 'butt'
      ctx.beginPath()
      ctx.moveTo(x1 - 2, y)
      ctx.lineTo(midX - gap, y)
      ctx.moveTo(midX + gap, y)
      ctx.lineTo(x2 + 2, y)
      ctx.stroke()
    }

    // Draw crisp » symbol
    ctx.font = `700 28px ${FONT_FAMILY}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('»', midX, y - 1)
  }

  ctx.restore()

  return {
    requestedScale,
    appliedScale,
    wasDownscaled,
    canvasWidth: targetW,
    canvasHeight: targetH,
    failedImagesCount,
  }
}

function resolveConnectorStyle(
  node: ChartNode | null,
  state: ChartState,
): ConnectorStyle {
  if (state.style.connectorStyle === 'none') {
    if (node && node.connectorAfter !== 'inherit') return node.connectorAfter
    return 'none'
  }
  if (node && node.connectorAfter !== 'inherit') {
    return node.connectorAfter
  }
  return state.style.connectorStyle
}

function resolveRowOverlap(row: ChartRow, globalOverlap: boolean): boolean {
  if (row.overlapNodes === 'on') return true
  if (row.overlapNodes === 'off') return false
  return globalOverlap
}

interface ComputedRowLayout {
  row: ChartRow
  nodes: ChartNode[]
  radius: number
  profileRadius: number
  firstNodeX: number
  titleFontPx: number
  subFontPx: number
  isOverlapping: boolean
  positionsX: number[] // [profileX, ...nodeXs]
  circleCenterY: number
  rowHeight: number
  titleLinesPerNode: string[][]
  subtitleLinesPerNode: string[][]
  profileLines: string[]
  unifiedCommentLines: string[]
}

const MAX_NODES_PER_ROW = 16

export async function renderChartToCanvas(
  canvas: HTMLCanvasElement,
  state: ChartState,
  options: RenderOptions = {},
): Promise<RenderResult> {
  await ensureFontsLoaded()

  const requestedScale = Math.max(0.25, options.scale ?? 1)
  const width = state.style.canvasWidth || 1600
  const paddingTop = 76
  const paddingBottom = 72

  // Preload all images in parallel
  const imageSrcs = new Set<string>()
  for (const row of state.rows) {
    if (row.profileImage?.src) imageSrcs.add(row.profileImage.src)
    for (const node of row.nodes) {
      if (node.image?.src) imageSrcs.add(node.image.src)
    }
  }

  const loadedImages = new Map<string, HTMLImageElement | null>()
  let failedImagesCount = 0
  await Promise.all(
    Array.from(imageSrcs).map(async (src) => {
      try {
        const img = await loadImageElement(src)
        loadedImages.set(src, img)
      } catch {
        failedImagesCount += 1
        loadedImages.set(src, null)
      }
    }),
  )

  // Use a temporary 2d context for text measurement
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D 캔버스 컨텍스트를 초기화할 수 없습니다.')
  }

  // 1. Measure Header
  const titleLines = (state.header.title || '우리는 어디를 건너\n하나가 되었는가')
    .split('\n')
    .map((l) => l.trim())
    .filter((_, idx, arr) => !(arr.length > 1 && idx === arr.length - 1 && _ === ''))

  const titleFontSize = 46
  const titleLineHeight = 62
  const headerTitleH = Math.max(1, titleLines.length) * titleLineHeight

  const hasSubtitle = Boolean(state.header.subtitle.trim())
  const subtitleFontSize = 21
  const headerSubtitleH = hasSubtitle ? 40 : 0
  const headerTotalH = paddingTop + headerTitleH + headerSubtitleH + 54

  // 2. Compute Row Layouts (supporting per-row overlap overrides)
  const globalOverlapEnabled = state.style.overlapNodes === true
  const pinFirstNodeToProfile = state.style.pinFirstNodeToProfile === true
  const alignOverlapRight = state.style.alignOverlapRight === true
  const rowOverlapFlags = state.rows.map((r) => resolveRowOverlap(r, globalOverlapEnabled))
  const maxCount = Math.max(
    1,
    ...state.rows.map((r, idx) =>
      rowOverlapFlags[idx] ? r.nodes.length : Math.min(MAX_NODES_PER_ROW, r.nodes.length),
    ),
  )
  const overlapMaxCount = Math.max(
    1,
    ...state.rows.filter((_, idx) => rowOverlapFlags[idx]).map((r) => r.nodes.length),
  )
  const nonOverlapMaxCount = Math.max(
    1,
    ...state.rows
      .filter((_, idx) => !rowOverlapFlags[idx])
      .map((r) => Math.min(MAX_NODES_PER_ROW, r.nodes.length)),
  )

  const densityRatio =
    maxCount <= 4 ? 0 : Math.min(1, (maxCount - 4) / (MAX_NODES_PER_ROW - 4))
  const paddingX = Math.round(96 - densityRatio * 40)
  const profileEdgeOffset = Math.round(85 - densityRatio * 40)
  const lastNodeEdgeOffset = Math.round(80 - densityRatio * 38)

  const contentWidth = width - paddingX * 2
  const profileX = paddingX + profileEdgeOffset
  const lastNodeX = width - paddingX - lastNodeEdgeOffset
  const maxRadius = 66

  const hasOverlapRows = rowOverlapFlags.some(Boolean) && overlapMaxCount >= 2
  const hasNonOverlapRows = rowOverlapFlags.some((flag) => !flag) || overlapMaxCount < 2

  // Overlap mode metrics
  const overlapT =
    overlapMaxCount <= 4 ? 0 : Math.min(1, (overlapMaxCount - 4) / (MAX_NODES_PER_ROW - 4))
  const overlapRadius = Math.round(72 - overlapT * 14)
  const overlapFactor = 0.78 - overlapT * 0.14
  const overlapTitleFontPx =
    overlapMaxCount <= 6
      ? 22
      : overlapMaxCount <= 10
        ? 19
        : overlapMaxCount <= 13
          ? 17
          : 16
  const overlapSubFontPx = overlapMaxCount <= 6 ? 16 : overlapMaxCount <= 10 ? 14 : 13

  // Non-overlap mode metrics
  let nonOverlapRadius: number
  let nonOverlapFirstNodeX: number
  let nonOverlapAvailableSpan: number

  if (pinFirstNodeToProfile) {
    const estRadius =
      nonOverlapMaxCount <= 4
        ? maxRadius
        : Math.max(
            30,
            Math.min(
              maxRadius,
              Math.floor((lastNodeX - profileX) / (3.05 + (nonOverlapMaxCount - 1) / 0.37)),
            ),
          )
    const estProfileGap = Math.max(32, Math.round(estRadius * 1.05))
    const estFirstNodeX = profileX + estRadius * 2 + estProfileGap
    const estAvailableSpan = Math.max(200, lastNodeX - estFirstNodeX)
    const estSpacing =
      nonOverlapMaxCount > 1 ? estAvailableSpan / (nonOverlapMaxCount - 1) : estAvailableSpan

    nonOverlapRadius =
      nonOverlapMaxCount <= 4
        ? maxRadius
        : Math.max(30, Math.min(maxRadius, Math.floor(estSpacing * 0.37)))
    const nonOverlapProfileGap = Math.max(32, Math.round(nonOverlapRadius * 1.05))
    nonOverlapFirstNodeX =
      profileX + nonOverlapRadius + nonOverlapProfileGap + nonOverlapRadius
    nonOverlapAvailableSpan = Math.max(200, lastNodeX - nonOverlapFirstNodeX)
  } else {
    const totalSpan = Math.max(200, lastNodeX - profileX)
    const estSpacing = totalSpan / nonOverlapMaxCount
    nonOverlapRadius =
      nonOverlapMaxCount <= 4
        ? maxRadius
        : Math.max(30, Math.min(maxRadius, Math.floor(estSpacing * 0.37)))
    nonOverlapFirstNodeX = profileX + estSpacing
    nonOverlapAvailableSpan = totalSpan
  }

  const nonOverlapTitleFontPx =
    nonOverlapMaxCount <= 5
      ? 20
      : nonOverlapMaxCount <= 8
        ? 17
        : nonOverlapMaxCount <= 12
          ? 15
          : 14
  const nonOverlapSubFontPx =
    nonOverlapMaxCount <= 5 ? 15 : nonOverlapMaxCount <= 12 ? 13 : 12

  // Unify image & text sizes across all rows when overlap and non-overlap rows are mixed
  const radius =
    hasOverlapRows && hasNonOverlapRows
      ? Math.min(overlapRadius, nonOverlapRadius)
      : hasOverlapRows
        ? overlapRadius
        : nonOverlapRadius
  const profileRadius = radius
  const titleFontPx =
    hasOverlapRows && hasNonOverlapRows
      ? Math.min(overlapTitleFontPx, nonOverlapTitleFontPx)
      : hasOverlapRows
        ? overlapTitleFontPx
        : nonOverlapTitleFontPx
  const subFontPx =
    hasOverlapRows && hasNonOverlapRows
      ? Math.min(overlapSubFontPx, nonOverlapSubFontPx)
      : hasOverlapRows
        ? overlapSubFontPx
        : nonOverlapSubFontPx

  const overlapProfileGap = Math.max(18, Math.round(radius * 0.5))
  const overlapFirstNodeX = profileX + profileRadius + overlapProfileGap + radius
  const overlapAvailableSpan = Math.max(200, lastNodeX - overlapFirstNodeX)
  const overlapStep = radius * 2 * overlapFactor

  if (pinFirstNodeToProfile && hasOverlapRows && hasNonOverlapRows) {
    const unifiedProfileGap = Math.max(32, Math.round(radius * 1.05))
    nonOverlapFirstNodeX = profileX + profileRadius + unifiedProfileGap + radius
    nonOverlapAvailableSpan = Math.max(200, lastNodeX - nonOverlapFirstNodeX)
  }

  const rowLayouts: ComputedRowLayout[] = []
  let currentY = headerTotalH

  for (let rIdx = 0; rIdx < state.rows.length; rIdx++) {
    const row = state.rows[rIdx]!
    const rowOverlapEnabled = rowOverlapFlags[rIdx]!
    const nodes = rowOverlapEnabled ? row.nodes : row.nodes.slice(0, MAX_NODES_PER_ROW)
    const count = Math.max(1, nodes.length)
    const rowShouldOverlap = rowOverlapEnabled && count >= 2
    const useOverlapMetrics = rowOverlapEnabled && overlapMaxCount >= 2

    const firstNodeX = useOverlapMetrics ? overlapFirstNodeX : nonOverlapFirstNodeX
    const availableSpan = useOverlapMetrics ? overlapAvailableSpan : nonOverlapAvailableSpan
    const profileLabelMaxW = Math.min(150, Math.max(96, (firstNodeX - profileX) * 0.9))
    const groupCenterX = (firstNodeX + lastNodeX) / 2

    const positionsX: number[] = [profileX]
    let spacing: number
    if (rowShouldOverlap) {
      const rowSpan = Math.min(availableSpan, (count - 1) * overlapStep)
      spacing = rowSpan / (count - 1)
      const rowStartX = alignOverlapRight
        ? lastNodeX - rowSpan
        : groupCenterX - rowSpan / 2
      for (let i = 0; i < count; i++) {
        positionsX.push(rowStartX + i * spacing)
      }
    } else if (pinFirstNodeToProfile) {
      spacing = count > 1 ? availableSpan / (count - 1) : availableSpan
      if (count === 1) {
        positionsX.push(groupCenterX)
      } else {
        for (let i = 0; i < count; i++) {
          positionsX.push(firstNodeX + i * spacing)
        }
      }
    } else {
      spacing = availableSpan / count
      for (let i = 0; i < count; i++) {
        positionsX.push(profileX + (i + 1) * spacing)
      }
    }

    const isOverlapping = count > 1 && spacing < radius * 2
    const labelMaxW = Math.max(
      58,
      Math.min(180, !rowShouldOverlap && count <= 4 ? 176 : spacing * 0.9),
    )

    ctx.font = `700 ${titleFontPx}px ${FONT_FAMILY}`
    const profileLines = wrapText(ctx, row.profileName || '익명', profileLabelMaxW, 2)
    const titleLinesPerNode = nodes.map((n) => wrapText(ctx, n.title || '', labelMaxW, 2))

    ctx.font = `400 ${subFontPx}px ${FONT_FAMILY}`
    const subtitleLinesPerNode = row.useUnifiedComment
      ? nodes.map(() => [])
      : nodes.map((n) => wrapText(ctx, n.subtitle || '', labelMaxW, 2))

    let maxTitleLines = profileLines.length
    let maxSubLines = 0
    titleLinesPerNode.forEach((l) => {
      if (l.length > maxTitleLines) maxTitleLines = l.length
    })
    subtitleLinesPerNode.forEach((l) => {
      if (l.length > maxSubLines) maxSubLines = l.length
    })

    let unifiedCommentLines: string[] = []
    if (row.useUnifiedComment && row.unifiedComment.trim()) {
      ctx.font = `500 18px ${FONT_FAMILY}`
      unifiedCommentLines = wrapText(ctx, row.unifiedComment, contentWidth - 120, 2)
    }

    const circleTopOffset = 18
    const maxR = Math.max(profileRadius, radius)
    const circleCenterY = currentY + circleTopOffset + maxR
    const textBlockH =
      22 +
      maxTitleLines * (titleFontPx * 1.32) +
      (maxSubLines > 0 ? 6 + maxSubLines * (subFontPx * 1.35) : 0) +
      (unifiedCommentLines.length > 0 ? 18 + unifiedCommentLines.length * 26 + 14 : 0)

    const rowHeight = circleTopOffset + maxR * 2 + textBlockH + 34

    rowLayouts.push({
      row,
      nodes,
      radius,
      profileRadius,
      firstNodeX,
      titleFontPx,
      subFontPx,
      isOverlapping,
      positionsX,
      circleCenterY,
      rowHeight,
      titleLinesPerNode,
      subtitleLinesPerNode,
      profileLines,
      unifiedCommentLines,
    })

    currentY += rowHeight
  }

  const contentHeight = currentY + paddingBottom
  const minHeight = Math.round((width * 9) / 16)
  const totalHeight = Math.max(minHeight, contentHeight)
  const verticalOffset = totalHeight > contentHeight ? Math.round((totalHeight - contentHeight) / 2) : 0
  if (verticalOffset > 0) {
    for (const layout of rowLayouts) {
      layout.circleCenterY += verticalOffset
    }
  }

  // 3. Resize canvas with export/DPR scale, clamped to safe browser limits
  let clampedScale = requestedScale
  if (width * clampedScale > MAX_CANVAS_DIMENSION) {
    clampedScale = Math.min(clampedScale, MAX_CANVAS_DIMENSION / width)
  }
  if (totalHeight * clampedScale > MAX_CANVAS_DIMENSION) {
    clampedScale = Math.min(clampedScale, MAX_CANVAS_DIMENSION / totalHeight)
  }
  if (width * totalHeight * clampedScale * clampedScale > MAX_CANVAS_PIXELS) {
    clampedScale = Math.min(clampedScale, Math.sqrt(MAX_CANVAS_PIXELS / (width * totalHeight)))
  }

  const targetW = Math.max(1, Math.floor(width * clampedScale))
  const targetH = Math.max(1, Math.floor(totalHeight * clampedScale))
  const appliedScale = Math.min(targetW / width, targetH / totalHeight)
  const wasDownscaled = appliedScale < requestedScale - 0.01

  canvas.width = targetW
  canvas.height = targetH
  if (canvas.width === 0 || canvas.height === 0) {
    throw new Error('캔버스 크기를 할당할 수 없습니다.')
  }

  ctx.save()
  ctx.scale(appliedScale, appliedScale)

  // 4. Background
  ctx.fillStyle = state.style.backgroundColor || '#FAF8F5'
  ctx.fillRect(0, 0, width, totalHeight)

  // 5. Watermark (Top-Right)
  if (state.header.watermark.trim()) {
    ctx.font = `500 16px ${FONT_FAMILY}`
    ctx.fillStyle = state.style.mutedTextColor
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'
    ctx.fillText(state.header.watermark.trim(), width - 56, 46)
  }

  // 6. Header Title & Subtitle
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = state.style.textColor
  ctx.font = `800 ${titleFontSize}px ${FONT_FAMILY}`

  titleLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, paddingTop + idx * titleLineHeight)
  })

  if (hasSubtitle) {
    ctx.font = `500 ${subtitleFontSize}px ${FONT_FAMILY}`
    ctx.fillStyle = state.style.mutedTextColor
    ctx.fillText(state.header.subtitle.trim(), width / 2, paddingTop + headerTitleH + 10)
  }

  // 7. Draw Rows
  for (let rIdx = 0; rIdx < rowLayouts.length; rIdx++) {
    const layout = rowLayouts[rIdx]!
    const { row, nodes, radius, profileRadius, firstNodeX, titleFontPx, subFontPx, positionsX, circleCenterY } = layout

    // Draw Connectors first (under circles, running seamlessly beneath circular images)
    const pX = positionsX[0]!
    const firstNX = positionsX[1]!
    const profileConnectorStyle: ConnectorStyle =
      state.style.connectorStyle === 'none' ? 'none' : 'solid'
    drawConnector(
      ctx,
      pX,
      firstNX,
      circleCenterY,
      profileConnectorStyle,
      state.style.connectorColor,
    )

    for (let i = 0; i < nodes.length - 1; i++) {
      let connStyle = resolveConnectorStyle(nodes[i]!, state)
      const gapBetweenCenters = positionsX[i + 2]! - positionsX[i + 1]!
      if (connStyle === 'arrow' && gapBetweenCenters < radius * 2 + 16) {
        connStyle = 'solid'
      }
      const x1 = connStyle === 'solid' ? positionsX[i + 1]! : positionsX[i + 1]! + radius
      const x2 = connStyle === 'solid' ? positionsX[i + 2]! : positionsX[i + 2]! - radius
      drawConnector(ctx, x1, x2, circleCenterY, connStyle, state.style.connectorColor)
    }

    // Draw Profile Circle
    const profileImg = row.profileImage?.src ? loadedImages.get(row.profileImage.src) ?? null : null
    drawCircleImageOrFallback(
      ctx,
      pX,
      circleCenterY,
      profileRadius,
      row.profileImage,
      profileImg,
      'profile',
      {
        borderColor: 'rgba(100, 116, 139, 0.45)',
        highlighted: false,
        highlightColor: state.style.highlightColor,
      },
    )

    // Profile Name
    const labelStartY = circleCenterY + Math.max(profileRadius, radius) + 18
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.font = `700 ${titleFontPx}px ${FONT_FAMILY}`
    ctx.fillStyle = state.style.textColor
    layout.profileLines.forEach((line, idx) => {
      ctx.fillText(line, pX, labelStartY + idx * (titleFontPx * 1.32))
    })

    // Draw Node Circles (draw highlighted nodes on top when overlapping)
    const bgColor = state.style.backgroundColor || '#FAF8F5'
    const drawOrder = layout.isOverlapping
      ? [
          ...nodes.map((node, i) => ({ node, i })).filter(({ node }) => !node.highlighted),
          ...nodes.map((node, i) => ({ node, i })).filter(({ node }) => node.highlighted),
        ]
      : nodes.map((node, i) => ({ node, i }))

    for (const { node, i } of drawOrder) {
      const nx = positionsX[i + 1]!
      const nodeImg = node.image?.src ? loadedImages.get(node.image.src) ?? null : null

      drawCircleImageOrFallback(ctx, nx, circleCenterY, radius, node.image, nodeImg, 'camera', {
        borderColor: 'rgba(148, 163, 184, 0.45)',
        highlighted: node.highlighted,
        highlightColor: state.style.highlightColor,
        cutoutColor: layout.isOverlapping ? bgColor : undefined,
      })
    }

    // Draw Node Labels
    let rowBottomTextY = labelStartY + layout.profileLines.length * (titleFontPx * 1.32)

    nodes.forEach((node, i) => {
      const nx = positionsX[i + 1]!
      const tLines = layout.titleLinesPerNode[i] ?? []
      const sLines = layout.subtitleLinesPerNode[i] ?? []

      ctx.font = `700 ${titleFontPx}px ${FONT_FAMILY}`
      ctx.fillStyle = node.highlighted ? state.style.highlightColor : state.style.textColor
      tLines.forEach((line, lIdx) => {
        ctx.fillText(line, nx, labelStartY + lIdx * (titleFontPx * 1.32))
      })

      let nodeEndY = labelStartY + tLines.length * (titleFontPx * 1.32)
      if (sLines.length > 0) {
        ctx.font = `400 ${subFontPx}px ${FONT_FAMILY}`
        ctx.fillStyle = state.style.mutedTextColor
        const subStartY = nodeEndY + 5
        sLines.forEach((line, sIdx) => {
          ctx.fillText(line, nx, subStartY + sIdx * (subFontPx * 1.35))
        })
        nodeEndY = subStartY + sLines.length * (subFontPx * 1.35)
      }

      if (nodeEndY > rowBottomTextY) {
        rowBottomTextY = nodeEndY
      }
    })

    // Draw Unified Row Comment if enabled
    if (layout.unifiedCommentLines.length > 0) {
      const commentY = rowBottomTextY + 18
      const rowFirstNodeX = positionsX[1] ?? firstNodeX
      const rowLastNodeX = positionsX[positionsX.length - 1] ?? lastNodeX
      const boxCenterX = (rowFirstNodeX + rowLastNodeX) / 2

      ctx.save()
      ctx.font = `500 17px ${FONT_FAMILY}`
      ctx.fillStyle = state.style.mutedTextColor
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      layout.unifiedCommentLines.forEach((line, idx) => {
        ctx.fillText(line, boxCenterX, commentY + idx * 26)
      })
      ctx.restore()
    }
  }

  ctx.restore()

  return {
    requestedScale,
    appliedScale,
    wasDownscaled,
    canvasWidth: targetW,
    canvasHeight: targetH,
    failedImagesCount,
  }
}
