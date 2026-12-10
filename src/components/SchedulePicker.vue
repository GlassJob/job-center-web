<template>
  <el-select
    :model-value="modelValue"
    clearable
    filterable
    :disabled="!serviceId || !jobId"
    :loading="loading"
    :placeholder="placeholderText"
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
import { computed, ref, watch } from 'vue'
import { schedulesApi } from '@/api'
import type { ScheduleView } from '@/api/types'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    serviceId?: string
    jobId?: string
    placeholder?: string
    width?: string
  }>(),
  {
    modelValue: '',
    serviceId: '',
    jobId: '',
    placeholder: '全部排班',
    width: '240px',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
}>()

const loading = ref(false)
const options = ref<ScheduleView[]>([])
let seq = 0
let loadedKey = ''

const placeholderText = computed(() => {
  if (!props.serviceId) return '先选服务'
  if (!props.jobId) return '先选任务'
  return props.placeholder
})

function labelOf(item: ScheduleView) {
  return `${item.name || item.code} (${item.code})`
}

function onUpdate(value: string | null | undefined) {
  const next = value || ''
  emit('update:modelValue', next)
  emit('change', next)
}

async function load(force = false) {
  const my = ++seq
  if (!props.serviceId || !props.jobId) {
    options.value = []
    loadedKey = ''
    return
  }
  const key = `${props.serviceId}|${props.jobId}`
  if (!force && key === loadedKey && options.value.length) return
  loading.value = true
  try {
    const res = await schedulesApi.list(props.serviceId, props.jobId, { page: 1, limit: 100 })
    if (my !== seq) return
    options.value = res.list
    loadedKey = key
  } catch {
    if (my === seq) {
      options.value = []
      loadedKey = ''
    }
  } finally {
    if (my === seq) loading.value = false
  }
}

function onVisible(open: boolean) {
  if (open) void load()
}

watch(
  () => [props.serviceId, props.jobId] as const,
  () => {
    options.value = []
    loadedKey = ''
    // 已有选中值时预加载，便于回显；否则等展开再请求
    if (props.modelValue && props.serviceId && props.jobId) void load(true)
  },
)
</script>
