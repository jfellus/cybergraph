const nodeTypeMap = {
  account: 'user',
  domain: 'cloud',
  file: 'storage',
  host: null,
  resource: 'storage',
  service: 'server',
  share: 'storage'
}

const edgeTypeMap = [
  ['lateral', 'lateral'],
  ['auth', 'authentication'],
  ['connect', 'direct'],
  ['resolve', 'direct'],
  ['visit', 'traffic'],
  ['read', 'data'],
  ['contain', 'data'],
  ['backup', 'data'],
  ['data', 'data']
]

function labelForNode(node) {
  return node.label || node.id
}

function normalizeOs(os) {
  if (!os) return undefined
  const value = os.toLowerCase()
  if (value.includes('windows')) return 'windows'
  if (value.includes('mac')) return 'macos'
  if (value.includes('linux')) return 'linux'
  return value
}

function normalizeEdgeType(label) {
  const normalized = label?.toLowerCase() || ''
  return edgeTypeMap.find(([term]) => normalized.includes(term))?.[1]
}

function copyProperties(node) {
  return {
    ...(node.properties || {}),
    ...(node.properties?.os ? { os: node.properties.os } : {}),
    ...(node.properties?.type ? { assetType: node.properties.type } : {})
  }
}

function applyChanges(target, event) {
  if (!target || !event) return
  const tags = new Set(target.tags || [])
  ;(event.add_tags || []).forEach((tag) => tags.add(tag))
  ;(event.remove_tags || []).forEach((tag) => tags.delete(tag))
  target.tags = [...tags]

  if (event.set_properties) {
    target.properties = {
      ...(target.properties || {}),
      ...event.set_properties
    }
    Object.entries(event.set_properties).forEach(([key, value]) => {
      if (key === 'os') target.os = normalizeOs(value)
      else if (key !== 'type') target[key] = value
    })
  }
  if (event.status) target.status = event.status
}

function eventTarget(graph, event) {
  if (event.id) {
    return graph.zones
      .flatMap((zone) => zone.nodes)
      .find((node) => node.id === event.id)
  }
  if (!event.source || !event.target) return null
  return graph.edges.find((edge) => (
    edge.source === event.source &&
    edge.target === event.target &&
    (!event.label || edge.label === event.label)
  ))
}

export function adaptGraph(input) {
  const nodes = (input.nodes || []).map((node) => {
    const properties = copyProperties(node)
    const os = normalizeOs(properties.os)
    const mappedType = nodeTypeMap[node.type] ?? node.type
    return {
      id: node.id,
      label: labelForNode(node),
      text: node.text !== undefined ? String(node.text) : node.id,
      ...(os ? { os } : {}),
      ...(mappedType ? { type: mappedType } : {}),
      ...(node.tags?.length ? { tags: [...node.tags] } : {}),
      ...(Object.keys(properties).length ? { properties } : {}),
      ...(node.start !== undefined ? { start: node.start } : {}),
      ...(node.end !== undefined ? { end: node.end } : {}),
      status: node.status || 'normal'
    }
  })

  return {
    zones: [{
      id: 'observed-assets',
      label: 'Observed assets',
      labelPosition: 'top',
      nodeShape: 'circle',
      ...(input.layout ? { layout: input.layout } : {}),
      nodes
    }],
    edges: (input.edges || []).map((edge) => ({
      source: edge.source,
      target: edge.target,
      ...(edge.label ? { label: edge.label } : {}),
      ...(edge.status ? { status: edge.status } : { status: 'normal' }),
      ...(edge.type ? { type: edge.type } : { type: normalizeEdgeType(edge.label) }),
      ...(edge.tags?.length ? { tags: [...edge.tags] } : {}),
      ...(edge.properties ? { properties: { ...edge.properties } } : {}),
      ...(edge.start !== undefined ? { start: edge.start } : {}),
      ...(edge.end !== undefined ? { end: edge.end } : {})
    }))
  }
}

function timelineEvents(input) {
  return (input.timeline || []).map((event, index) => ({
    ...event,
    index,
    label: event.label || (event.id ? `Update ${event.id}` : `${event.source} → ${event.target}`),
    start: event.start ?? event.time ?? index,
    end: event.end
  }))
}

export function createTimelinePlayer(input) {
  const initialGraph = input.zones ? structuredClone(input) : adaptGraph(input)
  const events = timelineEvents(input)
  const graph = structuredClone(initialGraph)
  let applied = 0

  function reset() {
    const freshGraph = structuredClone(initialGraph)
    graph.zones = freshGraph.zones
    graph.edges = freshGraph.edges
    applied = 0
    return graph
  }

  function applyNext() {
    if (applied >= events.length) return false
    const event = events[applied]
    const target = eventTarget(graph, event)
    if (target) {
      applyChanges(target, event)
    } else if (event.source && event.target) {
      graph.edges.push({
        source: event.source,
        target: event.target,
        label: event.label,
        type: normalizeEdgeType(event.label),
        status: event.status || 'normal',
        ...(event.add_tags?.length ? { tags: [...event.add_tags] } : {})
      })
    }
    applied += 1
    return true
  }

  return {
    graph,
    events,
    get currentIndex() {
      return applied
    },
    reset,
    applyNext
  }
}
