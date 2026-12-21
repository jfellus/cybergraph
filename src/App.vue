<script setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import AssetsGraph from './components/AssetsGraph.vue'
import {
  addRandomGraphActivity,
  exampleGraph,
  removeExpiredGraphActivity
} from './data/exampleGraph'

const selectedNode = ref(null)
const liveGraph = reactive(structuredClone(exampleGraph))
const timers = new Set()

function randomDelay() {
  return 1000 + Math.random() * 2000
}

function scheduleActivity(callback, frequency = 1) {
  const timer = window.setTimeout(() => {
    timers.delete(timer)
    callback()
    scheduleActivity(callback, frequency)
  }, randomDelay() / frequency)
  timers.add(timer)
}

onMounted(() => {
  scheduleActivity(() => addRandomGraphActivity(liveGraph), 1.1)
  scheduleActivity(() => removeExpiredGraphActivity(liveGraph), 4)
})

onBeforeUnmount(() => {
  timers.forEach((timer) => window.clearTimeout(timer))
  timers.clear()
})
</script>

<template>
  <main class="app-shell">
    <header class="topbar">
      <div>
        <p class="eyebrow">SECURITY OBSERVABILITY</p>
        <h1>Cyber position graph</h1>
      </div>
      <div class="legend">
        <span><i class="dot dot-normal" /> Normal</span>
        <span><i class="dot dot-warning" /> Elevated</span>
        <span><i class="dot dot-critical" /> Compromised</span>
      </div>
    </header>

    <section class="workspace">
      <AssetsGraph :graph-data="liveGraph" @select="selectedNode = $event" />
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
