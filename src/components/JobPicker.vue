<template>
  <el-select
    :model-value="modelValue"
    clearable
    filterable
    remote
    reserve-keyword
    :remote-method="onRemote"
    :loading="loading"
    :placeholder="placeholder"
    :style="{ width }"
    @update:model-value="onUpdate"
    @visible-change="onVisible"
  >
    <el-option
      v-for="item in options"
      :key="item.id"
      :label="labelOf(item)"
      :value="item.id"
    />
  </el-select>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { jobsApi } from '@/api'
import type { JobView } from '@/api/types'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    serviceId?: string
    placeholder?: string
    width?: string
  }>(),
  {
    modelValue: '',
    serviceId: '',
    placeholder: '全部任务',
    width: '240px',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const loading = ref(false)
const options = ref<JobView[]>([])
let seq = 0
let lastKey = '\0'
let opened = false
let timer: number | undefined

function labelOf(item: JobView) {
  const bits = [item.name || item.code, item.code ? `(${item.code})` : ''].filter(Boolean)
  if (!props.serviceId && (item.service_name || item.service_code)) {
    bits.push(`· ${item.service_name || item.service_code}`)
  }
  return bits.join(' ')
}

function onUpdate(value: string | null | undefined) {
  const next = value || ''
  emit('update:modelValue', next)
  emit('change', next)
}

async function search(query = '', force = false) {
  const q = query.trim()
  const key = `${props.serviceId}|${q}`
  if (!force && key === lastKey && options.value.length) return
  const my = ++seq
  lastKey = key
  loading.value = true
  try {
    const params = {
      page: 1,
      limit: 50,
      keyword: q || undefined,
      service_id: props.serviceId || undefined,
    }
    const res = props.serviceId
      ? await jobsApi.list(props.serviceId, params)
      : await jobsApi.listGlobal(params)
    if (my !== seq) return
    options.value = res.list
    await ensureSelected()
  } catch {
    if (my === seq) options.value = []
  } finally {
    if (my === seq) loading.value = false
  }
}

async function ensureSelected() {
  const id = props.modelValue
  if (!id || options.value.some((item) => item.id === id)) return
  if (!props.serviceId) return
  try {
    const item = await jobsApi.get(props.serviceId, id)
    if (!options.value.some((row) => row.id === item.id)) {
      options.value = [item, ...options.value]
    }
  } catch {
    /* ignore */
  }
}

function onRemote(query: string) {
  if (timer) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    void search(query)
  }, 250)
}

function onVisible(open: boolean) {
  if (!open) return
  if (!opened || !options.value.length) {
    opened = true
    void search('', true)
  }
}

onMounted(() => {
  if (props.modelValue) void ensureSelected()
})

watch(
  () => props.serviceId,
  () => {
    options.value = []
    lastKey = '\0'
    opened = false
    if (props.modelValue) void ensureSelected()
  },
)

watch(
  () => props.modelValue,
  () => {
    void ensureSelected()
  },
)

onUnmounted(() => {
  if (timer) window.clearTimeout(timer)
})
</script>
