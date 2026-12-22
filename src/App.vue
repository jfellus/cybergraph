<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import AssetsGraph from './components/AssetsGraph.vue'
import { createTimelinePlayer } from './data/adapter'
import { exampleGraph } from './data/exampleGraph'

const exampleFiles = import.meta.glob('/examples/*.json', {
  eager: true,
  import: 'default'
})
const examples = [
  {
    path: 'exampleGraph',
    name: 'Default demo',
    data: exampleGraph
  },
  ...Object.entries(exampleFiles)
  .sort(([first], [second]) => first.localeCompare(second))
  .map(([path, data]) => ({
    path,
    name: path.split('/').pop().replace(/\.json$/, ''),
    data
  }))
]

const selectedNode = ref(null)
const selectedExample = ref(examples[0]?.path || '')
const selectedGrouping = ref('__zones__')
const selectedColor = ref('status')
const selectedEdgeColor = ref('status')
const selectedNodeLabel = ref('label')
const selectedEdgeLabel = ref('label')
const player = shallowRef(null)
const liveGraph = shallowRef(null)
const isPlaying = ref(false)
const playedEvents = ref(0)
let playbackTimer

const currentExample = computed(() => (
  examples.find(({ path }) => path === selectedExample.value) || examples[0]
))

const timeline = computed(() => player.value?.events || [])
const timelineProgress = computed(() => (
  timeline.value.length ? playedEvents.value / timeline.value.length : 1
))

const groupingOptions = computed(() => {
  const graph = liveGraph.value
  if (!graph) return [{ key: '__zones__', label: 'Zones', valueCount: 0 }]

  const nodes = graph.zones.flatMap((zone) => zone.nodes)
  const valuesByProperty = new Map()
  const excludedKeys = new Set([
    'id',
    'label',
    'text',
    'decorators',
    'properties',
    'start',
    'end',
    'expiresAt',
    'dynamic'
  ])

  nodes.forEach((node) => {
    const values = {
      ...Object.fromEntries(
        Object.entries(node).filter(([key]) => !excludedKeys.has(key))
      ),
      ...(node.properties || {})
    }
    Object.entries(values).forEach(([key, value]) => {
      if (!valuesByProperty.has(key)) valuesByProperty.set(key, new Set())
      valuesByProperty.get(key).add(groupValueKey(value))
    })
  })

  return [
    {
      key: '__zones__',
      label: 'Zones',
      valueCount: graph.zones.length
    },
    ...[...valuesByProperty.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([key, values]) => ({
        key,
        label: key,
        valueCount: values.size
      }))
  ]
})

const groupedGraph = computed(() => {
  const graph = liveGraph.value
  const grouping = groupingOptions.value.find(({ key }) => key === selectedGrouping.value)
  if (!graph || !grouping || grouping.key === '__zones__') return graph

  const groups = new Map()
  graph.zones.forEach((sourceZone) => {
    sourceZone.nodes.forEach((node) => {
      const value = node[grouping.key] ?? node.properties?.[grouping.key]
      const valueKey = groupValueKey(value)
      if (!groups.has(valueKey)) {
        groups.set(valueKey, {
          value,
          sourceZone,
          nodes: []
        })
      }
      groups.get(valueKey).nodes.push(node)
    })
  })

  const zones = [...groups.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([valueKey, group], index) => ({
      id: `group-${grouping.key}-${encodeURIComponent(valueKey)}`,
      label: `${grouping.label}: ${formatGroupValue(group.value)}`,
      labelPosition: 'top',
      nodeShape: group.sourceZone.nodeShape || 'circle',
      nodes: group.nodes,
      groupIndex: index
    }))

  return { ...graph, zones }
})

const colorPalette = [
  '#38bdf8',
  '#4ade80',
  '#ec1c69',
  '#f59e0b',
  '#a78bfa',
  '#f472b6',
  '#2dd4bf',
  '#fb7185',
  '#facc15',
  '#60a5fa'
]
const statusColorMap = {
  normal: '#38bdf8',
  warning: '#4ade80',
  critical: '#ec1c69'
}
const colorOptions = computed(() => {
  const options = groupingOptions.value.filter(({ key }) => key !== '__zones__')
  return options.length ? options : [{ key: 'status', label: 'status', valueCount: 0 }]
})
const nodeLabelOptions = computed(() => ensurePropertyOption(propertyOptions(
  liveGraph.value?.zones.flatMap((zone) => zone.nodes) || [],
  ['id', 'text', 'decorators', 'properties', 'start', 'end', 'expiresAt', 'dynamic']
), 'label'))
const edgeColorOptions = computed(() => ensurePropertyOption(propertyOptions(
  liveGraph.value?.edges || [],
  ['source', 'target', 'label', 'properties', 'start', 'end', 'expiresAt', 'dynamic']
), 'status'))
const edgeLabelOptions = computed(() => ensurePropertyOption(propertyOptions(
  liveGraph.value?.edges || [],
  ['source', 'target', 'properties', 'start', 'end', 'expiresAt', 'dynamic']
), 'label'))
const colorLegend = computed(() => {
  const graph = liveGraph.value
  const option = colorOptions.value.find(({ key }) => key === selectedColor.value)
  if (!graph || !option) return []

  const values = new Map()
  graph.zones.flatMap((zone) => zone.nodes).forEach((node) => {
    const value = node[option.key] ?? node.properties?.[option.key]
    values.set(groupValueKey(value), value)
  })

  return [...values.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([valueKey, value], index) => ({
      valueKey,
      label: option.key === 'status'
        ? statusLabel(value)
        : formatGroupValue(value),
      color: option.key === 'status'
        ? statusColorMap[value] || colorPalette[index % colorPalette.length]
        : colorPalette[index % colorPalette.length]
    }))
})
const colorMap = computed(() => Object.fromEntries(
  colorLegend.value.map(({ valueKey, color }) => [valueKey, color])
))
const edgeColorMap = computed(() => {
  const option = edgeColorOptions.value.find(({ key }) => key === selectedEdgeColor.value)
  const edges = liveGraph.value?.edges || []
  if (!option) return {}

  const values = new Map()
  edges.forEach((edge) => {
    const value = edge[option.key] ?? edge.properties?.[option.key]
    values.set(groupValueKey(value), value)
  })

  return Object.fromEntries(
    [...values.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([valueKey, value], index) => [
        valueKey,
        option.key === 'status'
          ? statusColorMap[value] || colorPalette[index % colorPalette.length]
          : colorPalette[index % colorPalette.length]
      ])
  )
})

function groupValueKey(value) {
  if (value === undefined || value === null || value === '') return '__missing__'
  if (Array.isArray(value)) return `array:${value.map(groupValueKey).join('|')}`
  if (typeof value === 'object') return `object:${JSON.stringify(value)}`
  return `${typeof value}:${String(value)}`
}

function formatGroupValue(value) {
  if (value === undefined || value === null || value === '') return 'Unspecified'
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function propertyOptions(items, excludedKeys = []) {
  const valuesByProperty = new Map()
  const excluded = new Set(excludedKeys)
  items.forEach((item) => {
    const values = {
      ...Object.fromEntries(
        Object.entries(item).filter(([key]) => !excluded.has(key))
      ),
      ...(item.properties || {})
    }
    Object.entries(values).forEach(([key, value]) => {
      if (!valuesByProperty.has(key)) valuesByProperty.set(key, new Set())
      valuesByProperty.get(key).add(groupValueKey(value))
    })
  })

  return [...valuesByProperty.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([key, values]) => ({
      key,
      label: key,
      valueCount: values.size
    }))
}

function ensurePropertyOption(options, key) {
  return options.some((option) => option.key === key)
    ? options
    : [{ key, label: key, valueCount: 0 }, ...options]
}

function statusLabel(value) {
  return {
    normal: 'Normal',
    warning: 'Elevated',
    critical: 'Compromised'
  }[value] || formatGroupValue(value)
}

watch(groupingOptions, (options) => {
  if (!options.some(({ key }) => key === selectedGrouping.value)) {
    selectedGrouping.value = '__zones__'
  }
})
watch(colorOptions, (options) => {
  if (!options.some(({ key }) => key === selectedColor.value)) {
    selectedColor.value = options[0]?.key || 'status'
  }
})
watch(nodeLabelOptions, (options) => {
  if (!options.some(({ key }) => key === selectedNodeLabel.value)) {
    selectedNodeLabel.value = options[0]?.key || 'label'
  }
})
watch(edgeColorOptions, (options) => {
  if (!options.some(({ key }) => key === selectedEdgeColor.value)) {
    selectedEdgeColor.value = options[0]?.key || 'status'
  }
})
watch(edgeLabelOptions, (options) => {
  if (!options.some(({ key }) => key === selectedEdgeLabel.value)) {
    selectedEdgeLabel.value = options[0]?.key || 'label'
  }
})

function loadExample() {
  stopPlayback()
  const nextPlayer = createTimelinePlayer(currentExample.value.data)
  player.value = nextPlayer
  liveGraph.value = structuredClone(nextPlayer.graph)
  playedEvents.value = 0
  selectedNode.value = null
}

function playNext() {
  if (!player.value?.applyNext()) {
    stopPlayback()
    return
  }
  playedEvents.value = player.value.currentIndex
  liveGraph.value = structuredClone(player.value.graph)
  playbackTimer = window.setTimeout(playNext, 900)
}

function togglePlayback() {
  if (isPlaying.value) stopPlayback()
  else {
    if (playedEvents.value >= timeline.value.length) restartPlayback()
    isPlaying.value = true
    playNext()
  }
}

function stopPlayback() {
  isPlaying.value = false
  window.clearTimeout(playbackTimer)
  playbackTimer = undefined
}

function restartPlayback() {
  stopPlayback()
  if (player.value) {
    player.value.reset()
    liveGraph.value = structuredClone(player.value.graph)
  }
  playedEvents.value = 0
}

onBeforeUnmount(() => {
  stopPlayback()
})

loadExample()
</script>

<template>
  <main class="app-shell">
    <header class="topbar">
      <div>
        <p class="eyebrow">SECURITY OBSERVABILITY</p>
        <h1>Cyber position graph</h1>
      </div>
      <div class="scenario-controls">
        <label>
          <span class="eyebrow">SCENARIO</span>
          <select v-model="selectedExample" @change="loadExample">
            <option v-for="example in examples" :key="example.path" :value="example.path">
              {{ example.name }}
            </option>
          </select>
        </label>
        <label>
          <span class="eyebrow">GROUP BY</span>
          <select v-model="selectedGrouping">
            <option v-for="option in groupingOptions" :key="option.key" :value="option.key">
              {{ option.label }} ({{ option.valueCount }})
            </option>
          </select>
        </label>
        <label>
          <span class="eyebrow">COLOR BY</span>
          <select v-model="selectedColor">
            <option v-for="option in colorOptions" :key="option.key" :value="option.key">
              {{ option.label }} ({{ option.valueCount }})
            </option>
          </select>
        </label>
        <label>
          <span class="eyebrow">EDGE COLOR BY</span>
          <select v-model="selectedEdgeColor">
            <option v-for="option in edgeColorOptions" :key="option.key" :value="option.key">
              {{ option.label }} ({{ option.valueCount }})
            </option>
          </select>
        </label>
        <label>
          <span class="eyebrow">NODE LABEL</span>
          <select v-model="selectedNodeLabel">
            <option v-for="option in nodeLabelOptions" :key="option.key" :value="option.key">
              {{ option.label }} ({{ option.valueCount }})
            </option>
          </select>
        </label>
        <label>
          <span class="eyebrow">EDGE LABEL</span>
          <select v-model="selectedEdgeLabel">
            <option v-for="option in edgeLabelOptions" :key="option.key" :value="option.key">
              {{ option.label }} ({{ option.valueCount }})
            </option>
          </select>
        </label>
        <button type="button" @click="togglePlayback">
          {{ isPlaying ? 'Pause' : 'Play' }}
        </button>
        <button type="button" @click="restartPlayback">Restart</button>
      </div>
    </header>

    <section class="workspace">
      <AssetsGraph
        v-if="groupedGraph"
        :graph-data="groupedGraph"
        :color-by="selectedColor"
        :color-map="colorMap"
        :edge-color-by="selectedEdgeColor"
        :edge-color-map="edgeColorMap"
        :node-label-by="selectedNodeLabel"
        :edge-label-by="selectedEdgeLabel"
        @select="selectedNode = $event"
      />
      <div v-if="colorLegend.length" class="legend">
        <span v-for="entry in colorLegend" :key="entry.valueKey">
          <i class="dot" :style="{ background: entry.color }" />
          {{ entry.label }}
        </span>
      </div>
      <div v-if="timeline.length" class="timeline-panel">
        <div class="timeline-heading">
          <span>Lifecycle</span>
          <strong>{{ playedEvents }} / {{ timeline.length }}</strong>
        </div>
        <div class="timeline-track">
          <div class="timeline-progress" :style="{ width: `${timelineProgress * 100}%` }" />
        </div>
        <small v-if="timeline[playedEvents - 1]">
          {{ timeline[playedEvents - 1].time || timeline[playedEvents - 1].start }}
          · {{ timeline[playedEvents - 1].label }}
        </small>
      </div>
      <aside v-if="selectedNode" class="details-panel">
        <button class="close-button" aria-label="Close details" @click="selectedNode = null">×</button>
        <p class="eyebrow">SELECTED ASSET</p>
        <h2>{{ selectedNode.label }}</h2>
        <dl>
          <div><dt>ID</dt><dd>{{ selectedNode.id }}</dd></div>
          <div><dt>Asset</dt><dd>{{ selectedNode.os || selectedNode.type }}</dd></div>
          <div><dt>Status</dt><dd class="capitalize">{{ selectedNode.status }}</dd></div>
        </dl>
      </aside>
    </section>
  </main>
</template>
