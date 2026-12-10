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
import { servicesApi } from '@/api'
import type { ServiceDetail } from '@/api/types'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    placeholder?: string
    width?: string
  }>(),
  {
    modelValue: '',
    placeholder: '全部服务',
    width: '220px',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const loading = ref(false)
const options = ref<ServiceDetail[]>([])
let seq = 0
let lastQuery = '\0'
let opened = false
let timer: number | undefined

function labelOf(item: ServiceDetail) {
  return `${item.name} (${item.code})`
}

function onUpdate(value: string | null | undefined) {
  const next = value || ''
  emit('update:modelValue', next)
  emit('change', next)
}

async function search(query = '', force = false) {
  const q = query.trim()
  if (!force && q === lastQuery && options.value.length) return
  const my = ++seq
  lastQuery = q
  loading.value = true
  try {
    const res = await servicesApi.list({
      page: 1,
      limit: 50,
      keyword: q || undefined,
    })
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
  try {
    const item = await servicesApi.get(id)
    if (!options.value.some((row) => row.id === item.id)) {
      options.value = [item, ...options.value]
    }
  } catch {
    /* ignore missing */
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
  () => props.modelValue,
  () => {
    void ensureSelected()
  },
)

onUnmounted(() => {
  if (timer) window.clearTimeout(timer)
})
</script>
