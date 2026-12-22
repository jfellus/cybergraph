<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { select } from 'd3-selection'
import { zoom, zoomIdentity } from 'd3-zoom'
import {
  Archive,
  Box,
  Cloud,
  Database,
  HardDrive,
  KeyRound,
  LockKeyhole,
  Mail,
  Network,
  Server,
  Shield,
  Star,
  Terminal,
  TriangleAlert,
  UserRound
} from 'lucide-vue-next'
import { siApple, siLinux } from 'simple-icons'

const props = defineProps({
  graphData: { type: Object, required: true },
  colorBy: { type: String, default: 'status' },
  colorMap: { type: Object, default: () => ({}) },
  edgeColorBy: { type: String, default: 'status' },
  edgeColorMap: { type: Object, default: () => ({}) },
  nodeLabelBy: { type: String, default: 'label' },
  edgeLabelBy: { type: String, default: 'label' }
})
const emit = defineEmits(['select', 'decorator'])

const svg = ref(null)
const wrapper = ref(null)
const hovered = ref(null)
const hoveredEdge = ref(null)
const hoveredZone = ref(null)
const hoveredDecorator = ref(null)
const expandedDecorators = ref(null)
const viewport = ref({ width: 0, height: 0 })
const worldGroup = ref(null)
const hoveredTooltip = ref(null)
const edgeTooltip = ref(null)
const decoratorTooltip = ref(null)
const layout = ref({ zones: [], nodes: new Map(), edges: [], width: 0, height: 0 })
const cameraTransform = { x: 0, y: 0, scale: 1 }
let zoomBehavior
let resizeObserver
let layoutUpdateFrame
let layoutAnimationFrame
let layoutAnimationActive = false
let layoutDirty = false
let collapseDecoratorsTimer
let clearNodeHoverTimer
let clearDecoratorTooltipTimer
let clearEdgeHoverTimer
const layoutAnimationDuration = 360

const statusColors = {
  normal: '#38bdf8',
  warning: '#4ade80',
  critical: '#ec1c69'
}
const allNodes = computed(() => [...layout.value.nodes.values()])
const nodeTextMaxWidth = 72
const nodeTextLineHeight = 10
const nodeTextOffset = 27
const nodeTextCharacterWidth = 5.2
const defaultNodeRowSpacing = 58 * Math.sqrt(3) / 2
const labeledNodeSpacing = 14

function colorValueKey(value) {
  if (value === undefined || value === null || value === '') return '__missing__'
  if (Array.isArray(value)) return `array:${value.map(colorValueKey).join('|')}`
  if (typeof value === 'object') return `object:${JSON.stringify(value)}`
  return `${typeof value}:${String(value)}`
}

function propertyValue(item, key) {
  return item?.[key] ?? item?.properties?.[key]
}

function displayValue(value) {
  if (value === undefined || value === null || value === '') return ''
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function nodeLabel(node) {
  return displayValue(propertyValue(node, props.nodeLabelBy)) || node.id
}

function nodeColor(node) {
  return props.colorMap[colorValueKey(propertyValue(node, props.colorBy))]
    || statusColors[node.status]
    || statusColors.normal
}

function edgeColor(edge, currentLayout) {
  const mapped = props.edgeColorMap[colorValueKey(propertyValue(edge, props.edgeColorBy))]
  if (mapped) return mapped
  const source = currentLayout.nodes.get(edge.source)
  return source ? nodeColor(source) : statusColors[edge.status] || statusColors.critical
}

function nodeTextLines(text, maxWidth = nodeTextMaxWidth) {
  if (typeof text !== 'string' || !text.trim()) return []
  const value = text.trim().replace(/\s+/g, ' ')
  const maxCharacters = Math.floor(maxWidth / nodeTextCharacterWidth)
  const truncate = (line) => (
    line.length > maxCharacters
      ? `${line.slice(0, Math.max(1, maxCharacters - 1))}…`
      : line
  )

  if (!/\s/.test(value)) return [truncate(value)]

  const words = value.split(' ')
  const lines = []
  let current = ''
  words.forEach((word) => {
    const next = current ? `${current} ${word}` : word
    if (next.length <= maxCharacters) {
      current = next
    } else {
      if (current) lines.push(current)
      current = word
    }
  })
  if (current) lines.push(current)
  if (lines.length > 3) {
    lines.length = 3
    lines[2] = `${truncate(lines[2].replace(/…$/, ''))}`.replace(/…?$/, '…')
  }
  return lines.map(truncate)
}

function nodeTextMetrics(node, maxWidth = node?.textMaxWidth || nodeTextMaxWidth) {
  const lines = nodeTextLines(nodeLabel(node), maxWidth)
  return {
    lines,
    lineCount: lines.length,
    width: lines.length ? maxWidth : 0,
    height: lines.length ? nodeTextOffset + lines.length * nodeTextLineHeight : 0
  }
}

function nodeSpacing(nodes, spacing) {
  return nodes.some((node) => nodeTextMetrics(node).lineCount)
    ? spacing + labeledNodeSpacing
    : spacing
}

function rowSpacing(lineCount) {
  return Math.max(
    defaultNodeRowSpacing,
    64 + Math.max(0, lineCount - 1) * nodeTextLineHeight
  )
}

function dagRowSpacing(lineCount) {
  return Math.max(
    defaultNodeRowSpacing + 30,
    88 + Math.max(0, lineCount - 1) * nodeTextLineHeight
  )
}

function spacedRows(points, nodes = []) {
  const rows = new Map()
  points.forEach((point, index) => {
    const row = point.row ?? 0
    const rowPoints = rows.get(row) || []
    rowPoints.push({ point, index })
    rows.set(row, rowPoints)
  })
  const orderedRows = [...rows.entries()].sort(([first], [second]) => first - second)
  const rowOffsets = new Map()
  let offset = 0
  orderedRows.forEach(([row, rowPoints], rowIndex) => {
    rowOffsets.set(row, offset)
    if (rowIndex < orderedRows.length - 1) {
      const maxLines = Math.max(
        0,
        ...rowPoints.map(({ index }) => nodeTextMetrics(nodes[index]).lineCount)
      )
      offset += rowSpacing(maxLines)
    }
  })
  const positioned = points.map((point) => ({
    ...point,
    y: rowOffsets.get(point.row ?? 0) || 0
  }))
  const bounds = boundsOf(positioned)
  const centerX = (bounds.minX + bounds.maxX) / 2
  const centerY = (bounds.minY + bounds.maxY) / 2
  return positioned.map((point) => ({
    ...point,
    x: point.x - centerX,
    y: point.y - centerY
  }))
}

function hexagonalHoneycomb(count, spacing, nodes = []) {
  const radius = Math.ceil((Math.sqrt(12 * count - 3) - 3) / 6)
  const cells = []
  for (let q = -radius; q <= radius; q += 1) {
    for (let r = -radius; r <= radius; r += 1) {
      const distance = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
      if (distance <= radius) cells.push({ q, r, distance })
    }
  }

  const inner = cells.filter(({ distance }) => distance < radius)
  const outer = cells
    .filter(({ distance }) => distance === radius)
    .sort((a, b) => (
      Math.atan2(a.r, a.q + a.r / 2) - Math.atan2(b.r, b.q + b.r / 2)
    ))
  const outerCount = Math.min(count - inner.length, outer.length)
  const selectedOuter = outerCount === outer.length
    ? outer
    : Array.from(
      { length: outerCount },
      (_, index) => outer[Math.floor(index * outer.length / outerCount)]
    )
  const positions = [...inner, ...selectedOuter].map(({ q, r }) => ({
    x: spacing * (q + r / 2),
    y: 0,
    row: r
  }))
  return spacedRows(positions, nodes)
}

function honeycomb(count, spacing = 58, nodes = []) {
  if (!count) return []
  spacing = nodeSpacing(nodes, spacing)
  if (count >= 7) return hexagonalHoneycomb(count, spacing, nodes)

  const candidates = []
  const addCandidate = (rowLengths) => {
    const positions = []
    rowLengths.forEach((length, row) => {
      for (let column = 0; column < length; column += 1) {
        positions.push({
          x: spacing * (column + row / 2),
          y: 0,
          row
        })
      }
    })
    candidates.push({ positions, rows: rowLengths.length })
  }

  const targetRows = count <= 6
    ? Math.max(1, Math.round(Math.sqrt(count)))
    : Math.ceil(Math.sqrt(count))
  const maxRows = Math.min(count, Math.max(6, targetRows))
  for (let rows = 1; rows <= maxRows; rows += 1) {
    const base = Math.floor(count / rows)
    const remainder = count % rows
    const distributions = new Set()
    const addDistribution = (indexes) => {
      const lengths = Array(rows).fill(base)
      indexes.forEach((index) => { lengths[index] += 1 })
      distributions.add(lengths.join(','))
    }

    addDistribution(Array.from({ length: remainder }, (_, index) => index))
    addDistribution(Array.from({ length: remainder }, (_, index) => rows - remainder + index))
    addDistribution(
      Array.from({ length: remainder }, (_, index) => Math.floor((rows - remainder) / 2) + index)
    )
    for (const distribution of distributions) {
      addCandidate(distribution.split(',').map(Number))
    }
  }
  if (count === 1) {
    addCandidate([1])
  }

  // Complete hexagonal shells are the densest honeycomb profiles.
  for (let radius = 1; 1 + 3 * radius * (radius + 1) <= count; radius += 1) {
    const shellSize = 1 + 3 * radius * (radius + 1)
    if (shellSize !== count) continue
    addCandidate([
      radius + 1,
      ...Array.from(
        { length: radius * 2 - 1 },
        (_, index) => radius + 1 + Math.min(index + 1, radius * 2 - index - 1)
      ),
      radius + 1
    ])
  }

  if (!candidates.some((candidate) => candidate.positions.length === count)) {
    addCandidate([count])
  }

  const nodeExtent = 28
  const targetCandidates = candidates.filter(({ rows }) => rows === targetRows)
  const best = (targetCandidates.length ? targetCandidates : candidates).reduce((result, candidate) => {
    const positions = spacedRows(candidate.positions, nodes)
    const boundary = enclosingHull(positions, nodeExtent)
    const area = polygonArea(boundary)
    return !result || area < result.area ? { positions, area } : result
  }, null)
  return spacedRows(best.positions, nodes)
}

function dagPositions(zone, internalEdges, spacing = 160) {
  const nodesById = new Map(zone.nodes.map((node) => [node.id, node]))
  spacing = nodeSpacing(zone.nodes, spacing)
  const connectedIds = new Set(
    internalEdges.flatMap(({ source, target }) => [source, target])
  )
  if (!connectedIds.size) return honeycomb(zone.nodes.length, 58, zone.nodes)

  const outgoing = new Map([...connectedIds].map((id) => [id, []]))
  const indegrees = new Map([...connectedIds].map((id) => [id, 0]))
  internalEdges.forEach(({ source, target }) => {
    if (!outgoing.has(source) || !indegrees.has(target)) return
    outgoing.get(source).push(target)
    indegrees.set(target, indegrees.get(target) + 1)
  })

  const remaining = new Set(connectedIds)
  const ranks = new Map([...connectedIds].map((id) => [id, 0]))
  const ordered = []
  while (remaining.size) {
    const candidates = [...remaining].filter((id) => indegrees.get(id) === 0)
    const id = (candidates.length ? candidates : [...remaining])
      .sort((first, second) => String(first).localeCompare(String(second)))[0]
    remaining.delete(id)
    ordered.push(id)
    outgoing.get(id).forEach((target) => {
      if (!remaining.has(target)) return
      ranks.set(target, Math.max(ranks.get(target), ranks.get(id) + 1))
      indegrees.set(target, indegrees.get(target) - 1)
    })
  }

  const columns = new Map()
  ordered.forEach((id) => {
    const rank = ranks.get(id)
    const column = columns.get(rank) || []
    column.push(id)
    columns.set(rank, column)
  })
  const rankSpacing = new Map()
  internalEdges.forEach((edge) => {
    const sourceRank = ranks.get(edge.source)
    const targetRank = ranks.get(edge.target)
    if (sourceRank === undefined || targetRank === undefined || sourceRank === targetRank) return
    const firstRank = Math.min(sourceRank, targetRank)
    const span = Math.abs(targetRank - sourceRank)
    const label = edgeLabel(edge)
    const labelWidth = label
      ? Math.max(28, label.length * 7 + 14)
      : 0
    const requiredSpacing = (labelWidth + 96) / span
    for (let rank = firstRank; rank < firstRank + span; rank += 1) {
      rankSpacing.set(rank, Math.max(rankSpacing.get(rank) || spacing, requiredSpacing))
    }
  })
  const columnOffsets = new Map()
  let offset = 0
  ;[...columns.keys()].sort((first, second) => first - second).forEach((rank, index, ranksInOrder) => {
    columnOffsets.set(rank, offset)
    if (index < ranksInOrder.length - 1) {
      offset += rankSpacing.get(rank) || spacing
    }
  })
  const dagTextWidth = Math.min(
    180,
    Math.max(nodeTextMaxWidth, Math.max(spacing, ...rankSpacing.values()) - 48)
  )
  const connectedPositions = []
  columns.forEach((column, rank) => {
    const height = column.reduce((total, id) => (
      total + dagRowSpacing(nodeTextMetrics(nodesById.get(id), dagTextWidth).lineCount)
    ), 0)
    let y = -height / 2
    column.forEach((id) => {
      const node = nodesById.get(id)
      const nodeHeight = dagRowSpacing(nodeTextMetrics(node, dagTextWidth).lineCount)
      connectedPositions.push({
        id,
        x: columnOffsets.get(rank),
        y: y + nodeHeight / 2,
        row: rank,
        textMaxWidth: dagTextWidth
      })
      y += nodeHeight
    })
  })

  const orphanNodes = zone.nodes.filter((node) => !connectedIds.has(node.id))
  if (orphanNodes.length) {
    const orphanPositions = honeycomb(orphanNodes.length, 58, orphanNodes)
    const connectedBottom = Math.max(
      ...connectedPositions.map(({ y }) => y + 29)
    )
    const orphanTop = Math.max(
      ...connectedPositions.map(({ y }) => y - 29)
    ) + 70
    const orphanHeight = boundsOf(orphanPositions).maxY - boundsOf(orphanPositions).minY
    const orphanOffset = Math.max(orphanTop, connectedBottom + 70) + orphanHeight / 2
    orphanPositions.forEach((position, index) => {
      connectedPositions.push({
        id: orphanNodes[index].id,
        x: position.x,
        y: position.y + orphanOffset,
        row: Number.MAX_SAFE_INTEGER
      })
    })
  }

  const positionsById = new Map(
    centerPoints(connectedPositions).map((position) => [position.id, position])
  )
  return zone.nodes.map((node) => positionsById.get(node.id))
}

function zoneInternalEdges(zone, edges) {
  const nodeIds = new Set(zone.nodes.map((node) => node.id))
  return edges.filter(({ source, target }) => nodeIds.has(source) && nodeIds.has(target))
}

function shouldUseDagLayout(zone, internalEdges) {
  if (zone.layout === 'dag' || zone.layout === 'dag-left-to-right') return true
  if (zone.layout === 'honeycomb') return false
  const connectedIds = new Set(
    internalEdges.flatMap(({ source, target }) => [source, target])
  )
  return internalEdges.length > 3 && zone.nodes.length - connectedIds.size <= 8
}

function stableZonePositions(zone, previousZone, previousNodes, edges) {
  const internalEdges = zoneInternalEdges(zone, edges)
  if (shouldUseDagLayout(zone, internalEdges)) {
    return dagPositions(zone, internalEdges)
  }
  if (!previousZone) return honeycomb(zone.nodes.length, 58, zone.nodes)

  const candidates = honeycomb(zone.nodes.length, 58, zone.nodes)
  const existingNodes = zone.nodes
    .map((node, nodeIndex) => ({ node, nodeIndex, previousNode: previousNodes.get(node.id) }))
    .filter(({ previousNode }) => previousNode)
  const assignments = new Map()
  const assignedSlots = new Set()
  const assignedNodes = new Set()
  const pairs = existingNodes.flatMap(({ node, nodeIndex, previousNode }) => {
    const previousPosition = {
      x: previousNode.x - previousZone.x,
      y: previousNode.y - previousZone.y
    }
    return candidates.map((position, slotIndex) => ({
      node,
      nodeIndex,
      slotIndex,
      distance: Math.hypot(
        previousPosition.x - position.x,
        previousPosition.y - position.y
      )
    }))
  }).sort((first, second) => (
    first.distance - second.distance
      || first.nodeIndex - second.nodeIndex
      || first.slotIndex - second.slotIndex
  ))

  pairs.forEach(({ node, nodeIndex, slotIndex }) => {
    if (assignedNodes.has(node.id) || assignedSlots.has(slotIndex)) return
    assignments.set(node.id, candidates[slotIndex])
    assignedNodes.add(node.id)
    assignedSlots.add(slotIndex)
  })

  let nextSlot = 0
  zone.nodes.forEach((node) => {
    if (assignments.has(node.id)) return
    while (assignedSlots.has(nextSlot)) nextSlot += 1
    assignments.set(node.id, candidates[nextSlot])
    assignedSlots.add(nextSlot)
  })

  return zone.nodes.map((node) => assignments.get(node.id))
}

function resolveZoneOverlaps(metrics) {
  const placed = metrics.map((metric) => ({
    ...metric,
    x: metric.center.x,
    y: metric.center.y
  }))

  for (let iteration = 0; iteration < placed.length; iteration += 1) {
    let moved = false
    for (let firstIndex = 0; firstIndex < placed.length; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < placed.length; secondIndex += 1) {
        const first = placed[firstIndex]
        const second = placed[secondIndex]
        const overlapX = (first.cellWidth + second.cellWidth) / 2 + 24 - Math.abs(second.x - first.x)
        const overlapY = (first.cellHeight + second.cellHeight) / 2 + 24 - Math.abs(second.y - first.y)
        if (overlapX <= 0 || overlapY <= 0) continue

        if (overlapX < overlapY) {
          second.x += overlapX
        } else {
          second.y += overlapY
        }
        moved = true
      }
    }
    if (!moved) break
  }
  return placed
}

function buildLayout(shouldFit = false) {
  if (layoutAnimationActive) {
    layoutDirty = true
    return
  }
  layoutDirty = false
  const previousLayout = layout.value
  const zones = []
  const nodes = new Map()
  const graphZones = props.graphData.zones || []
  const columns = Math.max(1, Math.ceil(Math.sqrt(graphZones.length)))
  const previousZones = new Map(previousLayout.zones.map((zone) => [zone.id, zone]))
  const metrics = graphZones.map((zone) => {
    const count = zone.nodes.length
    const previousZone = previousZones.get(zone.id)
    const previousNodes = new Map(
      [...previousLayout.nodes.values()]
        .filter((node) => node.zoneId === zone.id)
        .map((node) => [node.id, node])
    )
    const positions = stableZonePositions(
      zone,
      previousZone,
      previousNodes,
      props.graphData.edges || []
    )
    const textPoints = zone.nodes.flatMap((node, nodeIndex) => {
      const position = positions[nodeIndex]
      const metrics = nodeTextMetrics(node, position.textMaxWidth)
      if (!metrics.lines.length) return []
      const top = position.y + nodeTextOffset
      const bottom = position.y + nodeTextOffset + metrics.lines.length * nodeTextLineHeight
      return [
        { x: position.x - metrics.width / 2, y: top },
        { x: position.x + metrics.width / 2, y: top },
        { x: position.x - metrics.width / 2, y: bottom },
        { x: position.x + metrics.width / 2, y: bottom }
      ]
    })
    const boundary = enclosingHullWithText(positions, textPoints, 46)
    const bounds = boundsOf(boundary)
    const width = bounds.maxX - bounds.minX
    const height = bounds.maxY - bounds.minY
    const cellWidth = width + 48
    const cellHeight = height + 64
    return {
      zone,
      positions,
      boundary,
      bounds,
      width,
      height,
      cellWidth,
      cellHeight,
      previousZone
    }
  })
  const columnWidths = Array.from({ length: columns }, () => 0)
  const rowHeights = Array.from({ length: Math.ceil(metrics.length / columns) }, () => 0)
  metrics.forEach(({ cellWidth, cellHeight }, index) => {
    const col = index % columns
    const row = Math.floor(index / columns)
    columnWidths[col] = Math.max(columnWidths[col], cellWidth)
    rowHeights[row] = Math.max(rowHeights[row], cellHeight)
  })
  const columnOffsets = columnWidths.map((_, index) => columnWidths.slice(0, index).reduce((sum, width) => sum + width, 0))
  const rowOffsets = rowHeights.map((_, index) => rowHeights.slice(0, index).reduce((sum, height) => sum + height, 0))

  const placedMetrics = resolveZoneOverlaps(metrics.map(({ previousZone, ...metric }, index) => ({
    ...metric,
    center: previousZone
      ? { x: previousZone.x, y: previousZone.y }
      : {
        x: columnOffsets[index % columns] + columnWidths[index % columns] / 2,
        y: rowOffsets[Math.floor(index / columns)] + rowHeights[Math.floor(index / columns)] / 2
      }
  })))

  placedMetrics.forEach(({ zone, positions, boundary, width, height, cellWidth, cellHeight, x, y }) => {
    const zonePosition = { x, y }
    const zoneLayout = {
      ...zone,
      ...zonePosition,
      boundary,
      width,
      height,
      cellWidth,
      cellHeight
    }
    zones.push(zoneLayout)
    zone.nodes.forEach((node, nodeIndex) => {
      nodes.set(node.id, {
        ...node,
        text: nodeLabel(node),
        x: zonePosition.x + positions[nodeIndex].x,
        y: zonePosition.y + positions[nodeIndex].y,
        ...(positions[nodeIndex].textMaxWidth
          ? { textMaxWidth: positions[nodeIndex].textMaxWidth }
          : {}),
        zoneId: zone.id,
        radius: 18,
        shape: node.os ? 'circle' : 'diamond'
      })
    })
  })

  const nextLayout = {
    zones,
    nodes,
    edges: [],
    width: Math.max(
      1,
      ...placedMetrics.map(({ x, bounds }) => x + bounds.maxX + 24)
    ),
    height: Math.max(
      1,
      ...placedMetrics.map(({ y, bounds }) => y + bounds.maxY + 24)
    )
  }
  const edges = (props.graphData.edges || []).map((edge, index) => ({
    ...edge,
    key: `${edge.source}-${edge.target}-${edge.type || 'direct'}-${index}`,
    geometry: edgeGeometry(edge, nextLayout)
  }))
  nextLayout.edges = assignEdgeLabels(edges)
  if (!shouldFit && (previousLayout.nodes.size || previousLayout.zones.length)) {
    animateLayout(nextLayout)
  } else {
    layout.value = nextLayout
  }
  if (hovered.value && !nodes.has(hovered.value.id)) hovered.value = null
  if (shouldFit) fitView()
}

function easeOutCubic(progress) {
  return 1 - (1 - progress) ** 3
}

function polygonPointsForMorph(points, count) {
  if (!points?.length) return Array.from({ length: count }, () => ({ x: 0, y: 0 }))
  return Array.from({ length: count }, (_, index) => points[
    Math.min(points.length - 1, Math.floor(index * points.length / count))
  ])
}

function interpolateBoundary(from, to, progress) {
  const count = Math.max(from?.length || 0, to?.length || 0)
  if (!count) return []
  const startPoints = polygonPointsForMorph(from?.length ? from : to, count)
  const endPoints = polygonPointsForMorph(to?.length ? to : from, count)
  return Array.from({ length: count }, (_, index) => {
    const start = startPoints[index]
    const end = endPoints[index]
    return {
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress
    }
  })
}

function interpolateNumber(from, to, progress) {
  return from + (to - from) * progress
}

function interpolatePoint(from, to, progress) {
  if (!from && !to) return null
  const start = from || to
  const end = to || from
  return {
    x: interpolateNumber(start.x, end.x, progress),
    y: interpolateNumber(start.y, end.y, progress)
  }
}

function edgeGeometryFromPoints(start, control, tip, source, target, color) {
  const tangent = Math.atan2(tip.y - control.y, tip.x - control.x)
  const arrowLength = 9
  const lineEnd = {
    x: tip.x - Math.cos(tangent) * arrowLength * 0.82,
    y: tip.y - Math.sin(tangent) * arrowLength * 0.82
  }
  const arrowAngle = 0.45
  const arrow = [
    `${tip.x},${tip.y}`,
    `${tip.x - Math.cos(tangent - arrowAngle) * arrowLength},${tip.y - Math.sin(tangent - arrowAngle) * arrowLength}`,
    `${tip.x - Math.cos(tangent + arrowAngle) * arrowLength},${tip.y - Math.sin(tangent + arrowAngle) * arrowLength}`
  ].join(' ')
  return {
    source,
    target,
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${lineEnd.x} ${lineEnd.y}`,
    start,
    control,
    end: tip,
    arrow,
    color
  }
}

function animatedEdgeGeometry(fromGeometry, toGeometry, currentLayout, progress) {
  const geometry = fromGeometry || toGeometry
  if (!geometry) return null
  const source = currentLayout.nodes.get(geometry.source.id)
  const target = currentLayout.nodes.get(geometry.target.id)
  if (!source || !target) return null

  const startGeometry = fromGeometry || toGeometry
  const endGeometry = toGeometry || fromGeometry
  const startMidpoint = {
    x: (startGeometry.source.x + startGeometry.target.x) / 2,
    y: (startGeometry.source.y + startGeometry.target.y) / 2
  }
  const endMidpoint = {
    x: (endGeometry.source.x + endGeometry.target.x) / 2,
    y: (endGeometry.source.y + endGeometry.target.y) / 2
  }
  const sourceOffset = interpolatePoint(
    {
      x: startGeometry.start.x - startGeometry.source.x,
      y: startGeometry.start.y - startGeometry.source.y
    },
    {
      x: endGeometry.start.x - endGeometry.source.x,
      y: endGeometry.start.y - endGeometry.source.y
    },
    progress
  )
  const targetOffset = interpolatePoint(
    {
      x: startGeometry.end.x - startGeometry.target.x,
      y: startGeometry.end.y - startGeometry.target.y
    },
    {
      x: endGeometry.end.x - endGeometry.target.x,
      y: endGeometry.end.y - endGeometry.target.y
    },
    progress
  )
  const controlOffset = interpolatePoint(
    {
      x: startGeometry.control.x - startMidpoint.x,
      y: startGeometry.control.y - startMidpoint.y
    },
    {
      x: endGeometry.control.x - endMidpoint.x,
      y: endGeometry.control.y - endMidpoint.y
    },
    progress
  )
  const start = {
    x: source.x + sourceOffset.x,
    y: source.y + sourceOffset.y
  }
  const tip = {
    x: target.x + targetOffset.x,
    y: target.y + targetOffset.y
  }
  const midpoint = {
    x: (source.x + target.x) / 2,
    y: (source.y + target.y) / 2
  }
  const control = {
    x: midpoint.x + controlOffset.x,
    y: midpoint.y + controlOffset.y
  }
  return edgeGeometryFromPoints(start, control, tip, source, target, geometry.color)
}

function animateLayout(nextLayout) {
  layoutAnimationActive = true
  const fromLayout = layout.value
  const fromNodes = fromLayout.nodes
  const fromZones = new Map(fromLayout.zones.map((zone) => [zone.id, zone]))
  const fromEdges = new Map(fromLayout.edges.map((edge) => [edge.key, edge]))
  const nodeIds = new Set([...fromNodes.keys(), ...nextLayout.nodes.keys()])
  const zoneIds = new Set([
    ...fromZones.keys(),
    ...nextLayout.zones.map((zone) => zone.id)
  ])
  const edgeKeys = new Set([
    ...fromEdges.keys(),
    ...nextLayout.edges.map((edge) => edge.key)
  ])
  const nextZones = new Map(nextLayout.zones.map((zone) => [zone.id, zone]))
  const nextEdges = new Map(nextLayout.edges.map((edge) => [edge.key, edge]))
  const start = performance.now()

  const renderFrame = (progress) => {
    const eased = easeOutCubic(progress)
    const nodes = new Map()
    nodeIds.forEach((id) => {
      const from = fromNodes.get(id)
      const to = nextLayout.nodes.get(id)
      const item = to || from
      const entering = !from
      const leaving = !to
      nodes.set(id, {
        ...item,
        x: interpolateNumber(
          from?.x ?? to.x,
          to?.x ?? from.x,
          eased
        ),
        y: interpolateNumber(
          from?.y ?? to.y,
          to?.y ?? from.y,
          eased
        ),
        _scale: entering ? 0.2 + eased * 0.8 : leaving ? 1 - eased * 0.8 : 1,
        _opacity: entering ? eased : leaving ? 1 - eased : 1
      })
    })

    const zones = [...zoneIds].map((id) => {
      const from = fromZones.get(id)
      const to = nextZones.get(id)
      const item = to || from
      const entering = !from
      const leaving = !to
      return {
        ...item,
        x: interpolateNumber(from?.x ?? to.x, to?.x ?? from.x, eased),
        y: interpolateNumber(from?.y ?? to.y, to?.y ?? from.y, eased),
        width: interpolateNumber(from?.width ?? to.width, to?.width ?? from.width, eased),
        height: interpolateNumber(from?.height ?? to.height, to?.height ?? from.height, eased),
        boundary: interpolateBoundary(from?.boundary, to?.boundary, eased),
        _scale: entering ? 0.2 + eased * 0.8 : leaving ? 1 - eased * 0.8 : 1,
        _opacity: entering ? eased : leaving ? 1 - eased : 1
      }
    })

    const frameLayout = {
      zones,
      nodes,
      edges: [],
      width: interpolateNumber(fromLayout.width, nextLayout.width, eased),
      height: interpolateNumber(fromLayout.height, nextLayout.height, eased)
    }
    const animatedEdges = [...edgeKeys].map((key) => {
      const from = fromEdges.get(key)
      const to = nextEdges.get(key)
      const edge = to || from
      const geometry = animatedEdgeGeometry(
        from?.geometry,
        to?.geometry,
        frameLayout,
        eased
      )
      const labelPosition = interpolatePoint(
        from?.labelPosition,
        to?.labelPosition,
        eased
      )
      const sourceLabelBounds = from?.labelBounds || to?.labelBounds
      const labelBounds = labelPosition && sourceLabelBounds
        ? {
            ...sourceLabelBounds,
            x: labelPosition.x - sourceLabelBounds.width / 2,
            y: labelPosition.y - sourceLabelBounds.height / 2
          }
        : null
      return {
        ...edge,
        geometry,
        labelPosition,
        labelBounds,
        adjacentLabel: from?.adjacentLabel ?? to?.adjacentLabel,
        labelVisible: from?.labelVisible ?? to?.labelVisible,
        _opacity: !from ? eased : !to ? 1 - eased : 1
      }
    })
    frameLayout.edges = animatedEdges
    layout.value = frameLayout
  }

  const animate = (now) => {
    const progress = Math.min(1, (now - start) / layoutAnimationDuration)
    renderFrame(progress)
    if (progress < 1) {
      layoutAnimationFrame = requestAnimationFrame(animate)
      return
    }
    layoutAnimationFrame = undefined
    layout.value = nextLayout
    layoutAnimationActive = false
    if (layoutDirty) scheduleLayoutUpdate()
  }
  layoutAnimationFrame = requestAnimationFrame(animate)
}

function updateViewport() {
  if (!wrapper.value) return
  const rect = wrapper.value.getBoundingClientRect()
  viewport.value = { width: rect.width, height: rect.height }
  fitView()
}

function fitView() {
  if (!viewport.value.width || !layout.value.width || !layout.value.height) return
  const scale = Math.min(
    (viewport.value.width - 48) / layout.value.width,
    (viewport.value.height - 48) / layout.value.height,
    1.2
  )
  const nextTransform = zoomIdentity
    .translate(
      (viewport.value.width - layout.value.width * scale) / 2,
      (viewport.value.height - layout.value.height * scale) / 2
    )
    .scale(scale)
  if (zoomBehavior && svg.value) {
    select(svg.value).call(zoomBehavior.transform, nextTransform)
  } else {
    applyTransform(nextTransform)
  }
}

function applyTransform(nextTransform) {
  cameraTransform.scale = nextTransform.k
  cameraTransform.x = nextTransform.x
  cameraTransform.y = nextTransform.y
  worldGroup.value?.setAttribute('transform', nextTransform.toString())
  updateTooltipPositions()
}

function resetView() {
  fitView()
}

function centerPoints(points) {
  const bounds = boundsOf(points)
  const centerX = (bounds.minX + bounds.maxX) / 2
  const centerY = (bounds.minY + bounds.maxY) / 2
  return points.map((point) => ({
    ...point,
    x: point.x - centerX,
    y: point.y - centerY
  }))
}

function boundsOf(points) {
  return points.reduce((result, { x, y }) => ({
    minX: Math.min(result.minX, x),
    maxX: Math.max(result.maxX, x),
    minY: Math.min(result.minY, y),
    maxY: Math.max(result.maxY, y)
  }), { minX: 0, maxX: 0, minY: 0, maxY: 0 })
}

function polygonArea(points) {
  return Math.abs(points.reduce((area, point, index) => {
    const next = points[(index + 1) % points.length]
    return area + point.x * next.y - next.x * point.y
  }, 0) / 2)
}

function convexHull(points) {
  const sorted = [...points]
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .filter((point, index, all) => (
      index === 0 || point.x !== all[index - 1].x || point.y !== all[index - 1].y
    ))
  if (sorted.length <= 2) return sorted

  const cross = (origin, point, next) => (
    (point.x - origin.x) * (next.y - origin.y)
    - (point.y - origin.y) * (next.x - origin.x)
  )
  const lower = []
  sorted.forEach((point) => {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower.at(-1), point) <= 0) {
      lower.pop()
    }
    lower.push(point)
  })
  const upper = []
  const reversed = [...sorted].reverse()
  reversed.forEach((point) => {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper.at(-1), point) <= 0) {
      upper.pop()
    }
    upper.push(point)
  })
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

function enclosingHull(points, extent, keepOrigin = false) {
  if (!points.length) {
    return Array.from({ length: 6 }, (_, index) => ({
      x: Math.cos(Math.PI / 3 * index) * 56,
      y: Math.sin(Math.PI / 3 * index) * 48
    }))
  }
  const perimeterPoints = points.flatMap((point) => (
    Array.from({ length: 6 }, (_, index) => ({
      x: point.x + Math.cos(Math.PI / 3 * index) * extent,
      y: point.y + Math.sin(Math.PI / 3 * index) * extent
    }))
  ))
  const hull = convexHull(perimeterPoints)
  return keepOrigin ? hull : centerPoints(hull)
}

function enclosingHullWithText(points, textPoints, extent) {
  if (!points.length && !textPoints.length) return enclosingHull([], extent)
  const perimeterPoints = points.flatMap((point) => (
    Array.from({ length: 6 }, (_, index) => ({
      x: point.x + Math.cos(Math.PI / 3 * index) * extent,
      y: point.y + Math.sin(Math.PI / 3 * index) * extent
    }))
  ))
  return centerPoints(convexHull([...perimeterPoints, ...textPoints]))
}

function roundedPolygonPath(points, cornerRadius = 10) {
  const corners = points.map((point, index) => {
    const previous = points[(index + points.length - 1) % points.length]
    const next = points[(index + 1) % points.length]
    const previousLength = Math.hypot(previous.x - point.x, previous.y - point.y)
    const nextLength = Math.hypot(next.x - point.x, next.y - point.y)
    const distance = Math.min(cornerRadius, previousLength / 2, nextLength / 2)
    return {
      start: {
        x: point.x + (previous.x - point.x) * distance / previousLength,
        y: point.y + (previous.y - point.y) * distance / previousLength
      },
      end: {
        x: point.x + (next.x - point.x) * distance / nextLength,
        y: point.y + (next.y - point.y) * distance / nextLength
      }
    }
  })
  let path = `M ${corners[0].start.x} ${corners[0].start.y}`
  points.forEach((point, index) => {
    const corner = corners[index]
    const nextCorner = corners[(index + 1) % corners.length]
    path += ` L ${corner.start.x} ${corner.start.y}`
    path += ` Q ${point.x} ${point.y} ${corner.end.x} ${corner.end.y}`
    path += ` L ${nextCorner.start.x} ${nextCorner.start.y}`
  })
  return `${path} Z`
}

function zonePath(zone) {
  const points = zone.boundary.map(({ x, y }) => ({
    x: zone.x + x,
    y: zone.y + y
  }))
  return roundedPolygonPath(points, Math.min(12, zone.width * 0.04))
}

function iconFor(node) {
  return node.os || node.type || 'asset'
}

const brandIcons = {
  windows: { body: '<path d="M3 12V6.75l6-1.32v6.48zm17-9v8.75l-10 .15V5.21zM3 13l6 .09v6.81l-6-1.15zm17 .25V22l-10-1.91V13.1z" />' },
  linux: { body: `<path d="${siLinux.path}" />` },
  macos: { body: `<path d="${siApple.path}" />` }
}

const nodeIcons = {
  'iam-user': UserRound,
  user: UserRound,
  'network-gateway': Network,
  'load-balancer': Server,
  database: Database,
  storage: HardDrive,
  's3-bucket': Archive,
  tomcat: Server,
  ldap: Network,
  mail: Mail,
  sap: Box,
  cloud: Cloud,
  asset: Box
}

function nodeIcon(node) {
  return nodeIcons[iconFor(node)] || Box
}

function brandIcon(node) {
  return brandIcons[iconFor(node)] || null
}

const decoratorIcons = {
  star: Star,
  shield: Shield,
  shell: Terminal,
  access: Terminal,
  alert: TriangleAlert,
  key: KeyRound,
  lock: LockKeyhole
}

const decoratorColors = {
  star: '#fbbf24',
  shield: '#38bdf8',
  shell: '#a78bfa',
  access: '#a78bfa',
  alert: '#fb7185',
  key: '#4ade80',
  lock: '#fb923c'
}

function mixColor(color, target, amount) {
  const value = color.replace('#', '')
  const targetValue = target.replace('#', '')
  const channels = [0, 2, 4].map((index) => {
    const source = Number.parseInt(value.slice(index, index + 2), 16)
    const destination = Number.parseInt(targetValue.slice(index, index + 2), 16)
    return Math.round(source + (destination - source) * amount).toString(16).padStart(2, '0')
  })
  return `#${channels.join('')}`
}

function decoratorsFor(node) {
  return (node.decorators || []).map((decorator) => {
    if (typeof decorator === 'string') return { type: decorator, label: decorator }
    return {
      ...decorator,
      type: decorator.type || 'star',
      label: decorator.label || decorator.type || 'Decorator'
    }
  })
}

function displayedDecoratorsFor(node) {
  const decorators = decoratorsFor(node)
  if (decorators.length <= 3) return decorators
  if (expandedDecorators.value === node.id) return decorators

  return [
    ...decorators.slice(0, 2),
    {
      type: 'more',
      label: `Show all ${decorators.length} decorations`,
      count: decorators.length - 2,
      action: 'Show remaining decorations',
      overflow: true
    }
  ]
}

const radarTags = new Set(['highlight', 'highlighted', 'radar', 'spotlight', 'watch'])

function hasRadarPulse(node) {
  return node.highlighted === true
    || (node.tags || []).some((tag) => (
      typeof tag === 'string' && radarTags.has(tag.toLowerCase())
    ))
}

function decoratorIcon(decorator) {
  return decoratorIcons[decorator.type] || Star
}

function decoratorPosition(node, index, count = displayedDecoratorsFor(node).length) {
  if (count > 3) {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / count
    const radius = 44
    return {
      x: node.x + Math.cos(angle) * radius,
      y: node.y + Math.sin(angle) * radius
    }
  }

  const angles = {
    1: [-Math.PI / 4],
    2: [-Math.PI / 2, -Math.PI / 4],
    3: [-Math.PI / 2, -Math.PI / 4, 0]
  }[count] || [-Math.PI / 4]
  const radius = expandedDecorators.value === node.id ? 44 : 26
  const angle = angles[index] || angles[angles.length - 1]
  return {
    x: node.x + Math.cos(angle) * radius,
    y: node.y + Math.sin(angle) * radius
  }
}

function decoratorStyle(node, index) {
  const decorator = displayedDecoratorsFor(node)[index]
  if (decorator.overflow) {
    return {
      fill: '#293442',
      stroke: '#cbd5d1aa',
      color: '#f8fafc'
    }
  }
  const color = decoratorColors[decorator.type] || '#cbd5e1'
  const iconColor = mixColor(color, '#ffffff', 0.62)
  return {
    fill: mixColor(color, '#10151c', 0.72),
    stroke: `${iconColor}aa`,
    color: iconColor
  }
}

function onDecoratorHover(node, decorator, index) {
  window.clearTimeout(collapseDecoratorsTimer)
  window.clearTimeout(clearNodeHoverTimer)
  window.clearTimeout(clearDecoratorTooltipTimer)
  hoveredDecorator.value = { node, decorator, index }
  nextTick(updateTooltipPositions)
}

function triggerDecorator(node, decorator) {
  emit('decorator', { node, decorator })
}

function nodeEdgeDistance(node, angle) {
  if (node.shape !== 'diamond') return node.radius
  const halfSize = 18
  const localAngle = angle - Math.PI / 4
  return halfSize / Math.max(Math.abs(Math.cos(localAngle)), Math.abs(Math.sin(localAngle)))
}

const edgeCurves = {
  direct: 0,
  attack: -0.16,
  authentication: 0.16,
  data: 0.2,
  traffic: -0.2,
  lateral: 0.12
}

function edgeCurve(edge) {
  return edgeCurves[edge.type] ?? edgeCurves[edge.kind] ?? edgeCurves.direct
}

function areAdjacentNodes(source, target) {
  return source.zoneId === target.zoneId && Math.hypot(target.x - source.x, target.y - source.y) <= 60
}

function pointInPolygon(point, polygon) {
  let inside = false
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const current = polygon[index]
    const previousPoint = polygon[previous]
    const crosses = (current.y > point.y) !== (previousPoint.y > point.y)
    if (crosses && point.x < (
      (previousPoint.x - current.x) * (point.y - current.y)
      / (previousPoint.y - current.y)
      + current.x
    )) {
      inside = !inside
    }
  }
  return inside
}

function orientation(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function segmentsIntersect(a, b, c, d) {
  const first = orientation(a, b, c)
  const second = orientation(a, b, d)
  const third = orientation(c, d, a)
  const fourth = orientation(c, d, b)
  return (
    ((first > 0 && second < 0) || (first < 0 && second > 0))
    && ((third > 0 && fourth < 0) || (third < 0 && fourth > 0))
  )
}

function curvePoint(start, control, end, progress) {
  const inverse = 1 - progress
  return {
    x: inverse * inverse * start.x
      + 2 * inverse * progress * control.x
      + progress * progress * end.x,
    y: inverse * inverse * start.y
      + 2 * inverse * progress * control.y
      + progress * progress * end.y
  }
}

function edgeObstacles(source, target, currentLayout = layout.value) {
  if (source.zoneId === target.zoneId) {
    return {
      nodes: [...currentLayout.nodes.values()].filter((node) => (
        node.zoneId === source.zoneId
        && node.id !== source.id
        && node.id !== target.id
      )),
      zones: []
    }
  }
  return {
    nodes: [],
    zones: currentLayout.zones
      .filter((zone) => zone.id !== source.zoneId && zone.id !== target.zoneId)
      .map((zone) => zone.boundary.map((point) => ({
        x: zone.x + point.x,
        y: zone.y + point.y
      })))
  }
}

function edgeRoute(start, tip, normal, baseCurve, source, target, currentLayout = layout.value) {
  const obstacles = edgeObstacles(source, target, currentLayout)
  const offsets = source.zoneId === target.zoneId
    ? [0, -12, 12, -24, 24, -36, 36, -48, 48, -64, 64]
    : [0, -16, 16, -32, 32, -48, 48, -72, 72, -96, 96, -128, 128]
  const samples = 32
  const midpoint = {
    x: (start.x + tip.x) / 2,
    y: (start.y + tip.y) / 2
  }

  return offsets.map((offset) => {
    const curve = baseCurve + offset
    const control = {
      x: midpoint.x + normal.x * curve,
      y: midpoint.y + normal.y * curve
    }
    const points = Array.from({ length: samples + 1 }, (_, index) => (
      curvePoint(start, control, tip, index / samples)
    ))
    let collisions = 0
    let proximity = 0

    obstacles.nodes.forEach((node) => {
      const radius = node.shape === 'diamond' ? 26 : node.radius + 6
      points.forEach((point, index) => {
        if (index === 0 || index === points.length - 1) return
        const distance = Math.hypot(point.x - node.x, point.y - node.y)
        if (distance <= radius) collisions += 1
        else if (distance < radius + 18) proximity += (radius + 18 - distance) / 18
      })
    })

    obstacles.zones.forEach((polygon) => {
      points.forEach((point, index) => {
        if (index > 0 && segmentsIntersect(points[index - 1], point, polygon[0], polygon[polygon.length - 1])) {
          collisions += 1
        }
        for (let side = 1; side < polygon.length; side += 1) {
          if (index > 0 && segmentsIntersect(points[index - 1], point, polygon[side - 1], polygon[side])) {
            collisions += 1
          }
        }
        if (pointInPolygon(point, polygon)) collisions += 1
      })
    })

    const length = points.slice(1).reduce((total, point, index) => (
      total + Math.hypot(point.x - points[index].x, point.y - points[index].y)
    ), 0)
    return {
      control,
      score: collisions * 10000 + proximity * 25 + length + Math.abs(offset) * 0.15
    }
  }).reduce((best, candidate) => (!best || candidate.score < best.score ? candidate : best), null)
}

function edgeGeometry(edge, currentLayout = layout.value) {
  const source = currentLayout.nodes.get(edge.source)
  const target = currentLayout.nodes.get(edge.target)
  if (!source || !target) return null
  const dx = target.x - source.x
  const dy = target.y - source.y
  const distance = Math.hypot(dx, dy)
  if (!distance) return null

  const angle = Math.atan2(dy, dx)
  const direction = { x: Math.cos(angle), y: Math.sin(angle) }
  const normal = { x: -direction.y, y: direction.x }
  const sourceDistance = nodeEdgeDistance(source, angle) + 2
  const targetDistance = nodeEdgeDistance(target, angle) + 2
  let start = {
    x: source.x + direction.x * sourceDistance,
    y: source.y + direction.y * sourceDistance
  }
  let tip = {
    x: target.x - direction.x * targetDistance,
    y: target.y - direction.y * targetDistance
  }
  const baseCurve = Math.min(48, distance * (areAdjacentNodes(source, target) ? 0 : edgeCurve(edge)))
  let route
  for (let iteration = 0; iteration < 3; iteration += 1) {
    route = edgeRoute(start, tip, normal, baseCurve, source, target, currentLayout)
    const sourceAngle = Math.atan2(
      route.control.y - start.y,
      route.control.x - start.x
    )
    const targetAngle = Math.atan2(
      tip.y - route.control.y,
      tip.x - route.control.x
    ) + Math.PI
    const nextSourceDistance = nodeEdgeDistance(source, sourceAngle) + 2
    const nextTargetDistance = nodeEdgeDistance(target, targetAngle) + 2
    start = {
      x: source.x + Math.cos(sourceAngle) * nextSourceDistance,
      y: source.y + Math.sin(sourceAngle) * nextSourceDistance
    }
    tip = {
      x: target.x + Math.cos(targetAngle) * nextTargetDistance,
      y: target.y + Math.sin(targetAngle) * nextTargetDistance
    }
  }
  const control = edgeRoute(start, tip, normal, baseCurve, source, target, currentLayout).control
  const tangent = Math.atan2(tip.y - control.y, tip.x - control.x)
  const arrowLength = 9
  const lineEnd = {
    x: tip.x - Math.cos(tangent) * arrowLength * 0.82,
    y: tip.y - Math.sin(tangent) * arrowLength * 0.82
  }
  const arrowAngle = 0.45
  const arrow = [
    `${tip.x},${tip.y}`,
    `${tip.x - Math.cos(tangent - arrowAngle) * arrowLength},${tip.y - Math.sin(tangent - arrowAngle) * arrowLength}`,
    `${tip.x - Math.cos(tangent + arrowAngle) * arrowLength},${tip.y - Math.sin(tangent + arrowAngle) * arrowLength}`
  ].join(' ')
  return {
    source,
    target,
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${lineEnd.x} ${lineEnd.y}`,
    start,
    control,
    end: tip,
    arrow,
    color: edgeColor(edge, currentLayout)
  }
}

function edgeLabel(edge) {
  return displayValue(propertyValue(edge, props.edgeLabelBy)) || edge.type || edge.kind || ''
}

function edgeLabelBounds(position, label, adjacent = false) {
  const width = adjacent
    ? Math.max(14, label.length * 3 + 4)
    : Math.max(28, label.length * 7 + 14)
  const height = adjacent ? 8 : 18
  return {
    x: position.x - width / 2,
    y: position.y - height / 2,
    width,
    height
  }
}

function edgeHasLabelRoom(edge, bounds) {
  if (!edge.geometry || !areAdjacentNodes(edge.geometry.source, edge.geometry.target)) return true
  const distance = Math.hypot(
    edge.geometry.target.x - edge.geometry.source.x,
    edge.geometry.target.y - edge.geometry.source.y
  )
  return distance >= bounds.width + 24
}

function rectanglesOverlap(first, second, padding = 4) {
  return (
    first.x < second.x + second.width + padding
    && first.x + first.width + padding > second.x
    && first.y < second.y + second.height + padding
    && first.y + first.height + padding > second.y
  )
}

function assignEdgeLabels(edges) {
  const placedLabels = []
  const resolved = new Array(edges.length)
  const orderedEdges = edges
    .map((edge, index) => ({ edge, index }))
    .sort((first, second) => first.index - second.index)

  orderedEdges.forEach(({ edge, index }) => {
    const label = edgeLabel(edge)
    if (!edge.geometry || !label) {
      resolved[index] = {
        ...edge,
        label,
        labelPosition: null,
        labelBounds: null,
        labelVisible: false
      }
      return
    }
    const candidates = [0.5, 0.25, 0.75].map((progress) => {
      const position = curvePoint(
        edge.geometry.start,
        edge.geometry.control,
        edge.geometry.end,
        progress
      )
      const adjacent = areAdjacentNodes(edge.geometry.source, edge.geometry.target)
      if (adjacent) {
        const tangent = {
          x: 2 * (1 - progress) * (edge.geometry.control.x - edge.geometry.start.x)
            + 2 * progress * (edge.geometry.end.x - edge.geometry.control.x),
          y: 2 * (1 - progress) * (edge.geometry.control.y - edge.geometry.start.y)
            + 2 * progress * (edge.geometry.end.y - edge.geometry.control.y)
        }
        const tangentLength = Math.hypot(tangent.x, tangent.y) || 1
        const offset = 5
        position.x -= tangent.y / tangentLength * offset
        position.y += tangent.x / tangentLength * offset
      }
      return {
        progress,
        position,
        adjacent,
        bounds: edgeLabelBounds(position, label, adjacent)
      }
    })
    const selected = candidates.find(({ bounds }) => (
      edgeHasLabelRoom(edge, bounds)
        && !placedLabels.some((placed) => rectanglesOverlap(bounds, placed))
    ))
    const fallback = selected || candidates[0]
    const labelVisible = Boolean(selected) && edgeHasLabelRoom(edge, fallback.bounds)
    if (labelVisible) placedLabels.push(fallback.bounds)

    resolved[index] = {
      ...edge,
      label,
      labelPosition: fallback.position,
      labelBounds: fallback.bounds,
      adjacentLabel: fallback.adjacent,
      labelVisible
    }
  })
  return resolved
}

function isEdgeLabelVisible(edge) {
  if (edge.adjacentLabel) {
    return hovered.value?.id === edge.source || hovered.value?.id === edge.target
  }
  return edge.labelVisible
    || hovered.value?.id === edge.source
    || hoveredEdge.value?.key === edge.key
}

function screenPosition(x, y) {
  return {
    x: x * cameraTransform.scale + cameraTransform.x,
    y: y * cameraTransform.scale + cameraTransform.y
  }
}

function tooltipPosition(node) {
  return screenPosition(node.x, node.y)
}

function edgeTooltipPosition(edge) {
  const position = edge?.labelPosition || edge?.geometry?.end || { x: 0, y: 0 }
  return screenPosition(position.x, position.y)
}

function decoratorTooltipPosition() {
  const item = hoveredDecorator.value
  if (!item) return { x: 0, y: 0 }
  const position = decoratorPosition(
    item.node,
    item.index,
    item.decorator.overflow ? 3 : displayedDecoratorsFor(item.node).length
  )
  return screenPosition(position.x, position.y)
}

function onNodeHover(node) {
  window.clearTimeout(collapseDecoratorsTimer)
  window.clearTimeout(clearNodeHoverTimer)
  window.clearTimeout(clearDecoratorTooltipTimer)
  window.clearTimeout(clearEdgeHoverTimer)
  hoveredDecorator.value = null
  hoveredEdge.value = null
  if (decoratorsFor(node).length) {
    expandedDecorators.value = node.id
  }

  function onEdgeHover(edge) {
    window.clearTimeout(clearEdgeHoverTimer)
    window.clearTimeout(clearNodeHoverTimer)
    window.clearTimeout(clearDecoratorTooltipTimer)
    hovered.value = null
    hoveredDecorator.value = null
    hoveredEdge.value = edge
    nextTick(updateTooltipPositions)
  }

  function onEdgeLeave() {
    window.clearTimeout(clearEdgeHoverTimer)
    clearEdgeHoverTimer = window.setTimeout(() => {
      hoveredEdge.value = null
    }, 100)
  }
  hovered.value = node
  nextTick(updateTooltipPositions)
}

function onNodeLeave() {
  window.clearTimeout(clearNodeHoverTimer)
  clearNodeHoverTimer = window.setTimeout(() => {
    hovered.value = null
  }, 180)
  scheduleDecoratorCollapse()
}

function onZoneHover(zone) {
  hoveredZone.value = zone
}

function onZoneLeave() {
  hoveredZone.value = null
}

function onDecoratorLeave() {
  window.clearTimeout(clearDecoratorTooltipTimer)
  clearDecoratorTooltipTimer = window.setTimeout(() => {
    hoveredDecorator.value = null
  }, 180)
  if (!hovered.value) scheduleDecoratorCollapse()
}

function scheduleDecoratorCollapse() {
  window.clearTimeout(collapseDecoratorsTimer)
  collapseDecoratorsTimer = window.setTimeout(() => {
    expandedDecorators.value = null
  }, 180)
}

function updateTooltipPositions() {
  if (hovered.value && hoveredTooltip.value) {
    const position = tooltipPosition(hovered.value)
    hoveredTooltip.value.style.left = `${position.x + 28}px`
    hoveredTooltip.value.style.top = `${position.y - 18}px`
  }
  if (hoveredDecorator.value && decoratorTooltip.value) {
    const position = decoratorTooltipPosition()
    decoratorTooltip.value.style.left = `${position.x + 12}px`
    decoratorTooltip.value.style.top = `${position.y - 18}px`
  }
  if (hoveredEdge.value && edgeTooltip.value) {
    const position = edgeTooltipPosition(hoveredEdge.value)
    edgeTooltip.value.style.left = `${position.x + 12}px`
    edgeTooltip.value.style.top = `${position.y - 18}px`
  }
}

function scheduleLayoutUpdate() {
  if (layoutAnimationActive) {
    layoutDirty = true
    return
  }
  if (layoutUpdateFrame) cancelAnimationFrame(layoutUpdateFrame)
  layoutUpdateFrame = requestAnimationFrame(() => {
    layoutUpdateFrame = undefined
    buildLayout()
  })
}

function onNodeSelect(node) {
  emit('select', node)
}

watch(
  () => [
    props.graphData,
    props.colorBy,
    props.colorMap,
    props.edgeColorBy,
    props.edgeColorMap,
    props.nodeLabelBy,
    props.edgeLabelBy
  ],
  scheduleLayoutUpdate,
  { deep: true }
)

onMounted(() => {
  updateViewport()
  buildLayout(true)
  zoomBehavior = zoom()
    .scaleExtent([0.45, 2.5])
    .on('zoom', ({ transform: nextTransform }) => applyTransform(nextTransform))
  select(svg.value).call(zoomBehavior)
  select(svg.value).call(
    zoomBehavior.transform,
    zoomIdentity.translate(cameraTransform.x, cameraTransform.y).scale(cameraTransform.scale)
  )
  resizeObserver = new ResizeObserver(updateViewport)
  resizeObserver.observe(wrapper.value)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  if (layoutUpdateFrame) cancelAnimationFrame(layoutUpdateFrame)
  if (layoutAnimationFrame) cancelAnimationFrame(layoutAnimationFrame)
  layoutAnimationActive = false
  window.clearTimeout(collapseDecoratorsTimer)
  window.clearTimeout(clearNodeHoverTimer)
  window.clearTimeout(clearDecoratorTooltipTimer)
  window.clearTimeout(clearEdgeHoverTimer)
})
</script>

<template>
  <div ref="wrapper" class="graph-wrapper">
    <svg
      ref="svg"
      class="graph-svg"
      :viewBox="`0 0 ${viewport.width} ${viewport.height}`"
      role="img"
      aria-label="Interactive cyber assets graph"
    >
      <rect width="100%" height="100%" fill="#161d26" />
      <g ref="worldGroup">
        <g class="zones">
          <g
            v-for="zone in layout.zones"
            :key="zone.id"
            :transform="`translate(${zone.x} ${zone.y}) scale(${zone._scale ?? 1}) translate(${-zone.x} ${-zone.y})`"
            :opacity="zone._opacity ?? 1"
          >
            <path
              class="zone-shape"
              :class="{ 'is-hovered': hoveredZone?.id === zone.id }"
              :d="zonePath(zone)"
              fill="#1d2631"
              fill-opacity="0.55"
              stroke="#64748b"
              stroke-width="2"
              stroke-dasharray="3 5"
              stroke-linecap="round"
            />
            <text
              class="zone-label"
              :class="{ 'is-hovered': hoveredZone?.id === zone.id }"
              :x="zone.x"
              :y="zone.y - zone.height / 2 - 8"
              tabindex="0"
              role="button"
              @mouseenter="onZoneHover(zone)"
              @mouseleave="onZoneLeave"
              @focus="onZoneHover(zone)"
              @blur="onZoneLeave"
            >{{ zone.label }}</text>
          </g>
        </g>

        <g class="edges">
          <g
            v-for="edge in layout.edges"
            :key="edge.key"
            :opacity="edge._opacity ?? 1"
            @mouseenter="onEdgeHover(edge)"
            @mouseleave="onEdgeLeave"
          >
            <path
              v-if="edge.geometry"
              :d="edge.geometry.path"
              :stroke="edge.geometry.color"
              stroke-width="2"
              vector-effect="non-scaling-stroke"
              fill="none"
            />
            <polygon
              v-if="edge.geometry"
              :points="edge.geometry.arrow"
              :fill="edge.geometry.color"
            />
            <path
              v-if="edge.geometry"
              :d="edge.geometry.path"
              class="edge-hit-area"
              stroke="transparent"
              stroke-width="14"
              fill="none"
            />
          </g>
        </g>

        <g class="nodes">
          <g
            v-for="node in allNodes"
            :key="node.id"
            class="graph-node"
            :class="{ 'is-hovered': hovered?.id === node.id || hoveredDecorator?.node.id === node.id }"
            :style="{ color: nodeColor(node) }"
            :transform="`translate(${node.x} ${node.y}) scale(${node._scale ?? 1})`"
            :opacity="node._opacity ?? 1"
            tabindex="0"
            role="button"
            :aria-label="node.label"
            @mouseenter="onNodeHover(node)"
            @mouseleave="onNodeLeave"
            @click="onNodeSelect(node)"
            @keydown.enter="onNodeSelect(node)"
          >
            <g
              v-if="hasRadarPulse(node)"
              class="radar-pulses"
              aria-hidden="true"
              pointer-events="none"
            >
              <circle
                v-for="pulse in 3"
                v-if="node.shape !== 'diamond'"
                :key="`${node.id}-radar-${pulse}`"
                class="radar-pulse"
                :class="`radar-pulse-${pulse}`"
                r="23"
                fill="none"
                :stroke="nodeColor(node)"
                stroke-width="1.5"
              />
              <rect
                v-for="pulse in 3"
                v-else
                :key="`${node.id}-radar-diamond-${pulse}`"
                class="radar-pulse radar-pulse-diamond"
                :class="`radar-pulse-${pulse}`"
                x="-23"
                y="-23"
                width="46"
                height="46"
                rx="5"
                fill="none"
                :stroke="nodeColor(node)"
                stroke-width="1.5"
              />
            </g>
            <circle
              v-if="hasRadarPulse(node) && node.shape !== 'diamond'"
              r="23"
              fill="none"
              :stroke="nodeColor(node)"
              stroke-width="1.5"
            />
            <rect
              v-if="hasRadarPulse(node) && node.shape === 'diamond'"
              x="-23"
              y="-23"
              width="46"
              height="46"
              rx="4"
              fill="none"
              :stroke="nodeColor(node)"
              stroke-width="1.5"
              transform="rotate(45)"
            />
            <circle
              v-if="node.shape !== 'diamond'"
              r="18"
              :fill="nodeColor(node)"
            />
            <rect
              v-else
              x="-18"
              y="-18"
              width="36"
              height="36"
              rx="5"
              :fill="nodeColor(node)"
              transform="rotate(45)"
            />
            <g class="node-icon-svg" pointer-events="none">
              <svg
                v-if="brandIcon(node)"
                x="-10"
                y="-10"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <g v-html="brandIcon(node).body" fill="#161d26" />
              </svg>
              <component
                :is="nodeIcon(node)"
                v-else
                x="-10"
                y="-10"
                width="20"
                height="20"
                :size="20"
                :stroke-width="2.2"
                color="#161d26"
              />
            </g>
            <text
              v-if="nodeTextLines(node.text, node.textMaxWidth).length"
              class="node-text"
              text-anchor="middle"
              dominant-baseline="hanging"
              :y="nodeTextOffset"
              pointer-events="none"
            >
              <tspan
                v-for="(line, index) in nodeTextLines(node.text, node.textMaxWidth)"
                :key="`${node.id}-text-${index}`"
                x="0"
                :dy="index ? nodeTextLineHeight : 0"
              >{{ line }}</tspan>
            </text>
            <g
              v-for="(decorator, index) in displayedDecoratorsFor(node)"
              :key="`${node.id}-${decorator.type}-${index}`"
              class="node-decorator-svg"
              :transform="`translate(${decoratorPosition(node, index, displayedDecoratorsFor(node).length).x - node.x} ${decoratorPosition(node, index, displayedDecoratorsFor(node).length).y - node.y})`"
              role="button"
              tabindex="0"
              :aria-label="decorator.label"
              @mouseenter.stop="onDecoratorHover(node, decorator, index)"
              @mouseleave.stop="onDecoratorLeave"
              @click.stop="triggerDecorator(node, decorator)"
              @keydown.enter.stop="triggerDecorator(node, decorator)"
            >
              <circle
                v-if="!decorator.overflow"
                r="9.5"
                :style="decoratorStyle(node, index)"
              />
              <text
                v-if="decorator.overflow"
                text-anchor="middle"
                dominant-baseline="central"
                :fill="decoratorStyle(node, index).color"
                font-size="10"
                font-weight="700"
                class="decorator-overflow-label"
              >+{{ decorator.count }}</text>
              <g v-else transform="translate(-6 -6)" pointer-events="none">
                <component
                  :is="decoratorIcon(decorator)"
                  :size="12"
                  :stroke-width="2.4"
                  :color="decoratorStyle(node, index).color"
                />
              </g>
            </g>

          </g>
        </g>
        
        <g class="edge-labels">
          <g
            v-for="edge in layout.edges"
            :key="`${edge.key}-label`"
            :opacity="edge._opacity ?? 1"
          >
            <g
              v-if="edge.geometry && edge.labelPosition && isEdgeLabelVisible(edge)"
              class="edge-label"
              :class="{
                'is-adjacent': edge.adjacentLabel
              }"
              :transform="`translate(${edge.labelPosition.x} ${edge.labelPosition.y})`"
              :style="{ color: edge.geometry.color }"
            >
              <rect
                v-if="!edge.adjacentLabel"
                :x="-edge.labelBounds.width / 2"
                :y="-edge.labelBounds.height / 2"
                :width="edge.labelBounds.width"
                :height="edge.labelBounds.height"
                :fill="edge.geometry.color"
                rx="3"
              />
              <text
                text-anchor="middle"
                dominant-baseline="central"
                :fill="edge.adjacentLabel ? edge.geometry.color : '#ffffff'"
              >{{ edge.label }}</text>
            </g>
          </g>
        </g>
      </g>
    </svg>

    <div class="graph-controls">
      <button type="button" @click="resetView">Reset view</button>
      <span>Scroll to zoom · drag to pan</span>
    </div>
    <div
      v-if="hovered && !hoveredDecorator"
      class="tooltip"
      ref="hoveredTooltip"
    >
      <strong>{{ hovered.label }}</strong>
      <small>{{ hovered.status }} · {{ hovered.id }}</small>
    </div>
    <div
      v-if="hoveredDecorator"
      class="tooltip decorator-tooltip"
      ref="decoratorTooltip"
    >
      <strong>{{ hoveredDecorator.decorator.label }}</strong>
      <small>{{ hoveredDecorator.node.label }} · {{ hoveredDecorator.decorator.action || 'Available action' }}</small>
    </div>
    <div
      v-if="hoveredEdge"
      class="tooltip edge-tooltip"
      ref="edgeTooltip"
    >
      <strong>{{ hoveredEdge.label }}</strong>
      <small>{{ hoveredEdge.status }} · {{ hoveredEdge.source }} → {{ hoveredEdge.target }}</small>
    </div>
  </div>
</template>
