<template>
  <div class="jc-datetime-range" :style="{ width, maxWidth: width }">
    <el-date-picker
      :model-value="pickerValue"
      type="datetimerange"
      range-separator="至"
      start-placeholder="开始时间"
      end-placeholder="结束时间"
      :shortcuts="shortcuts"
      :clearable="clearable"
      style="width: 100%"
      @update:model-value="onUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { toRfc3339Utc } from '@/utils/time'

export type DateTimeRange = [string, string]

const props = withDefaults(
  defineProps<{
    modelValue?: DateTimeRange | null
    clearable?: boolean
    width?: string
  }>(),
  {
    modelValue: null,
    clearable: true,
    width: '360px',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: DateTimeRange | null]
  change: [value: DateTimeRange | null]
}>()

/** 选择器按浏览器本地时区展示；对外 v-model 始终是真实 UTC RFC3339。 */
const pickerValue = computed<[Date, Date] | null>(() => {
  if (!props.modelValue || props.modelValue.length !== 2) return null
  const from = new Date(props.modelValue[0])
  const to = new Date(props.modelValue[1])
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null
  return [from, to]
})

const DAY_MS = 24 * 60 * 60 * 1000

function shortcut(pastDays: number, futureDays = 0): [Date, Date] {
  const now = new Date()
  return [new Date(now.getTime() - pastDays * DAY_MS), new Date(now.getTime() + futureDays * DAY_MS)]
}

const shortcuts = [
  { text: '近 1 天', value: () => shortcut(1) },
  { text: '近 3 天', value: () => shortcut(3) },
  { text: '近 7 天', value: () => shortcut(7) },
  { text: '近 14 天', value: () => shortcut(14) },
  { text: '近 30 天', value: () => shortcut(30) },
  { text: '近 90 天', value: () => shortcut(90) },
  { text: '未来 1 天', value: () => shortcut(0, 1) },
  { text: '未来 7 天', value: () => shortcut(0, 7) },
  { text: '近 1 天～未来 7 天', value: () => shortcut(1, 7) },
]

function onUpdate(value: [Date, Date] | null | undefined) {
  if (!value || value.length !== 2) {
    emit('update:modelValue', null)
    emit('change', null)
    return
  }
  const next: DateTimeRange = [toRfc3339Utc(value[0]), toRfc3339Utc(value[1])]
  emit('update:modelValue', next)
  emit('change', next)
}
</script>

<style scoped>
.jc-datetime-range {
  display: inline-flex;
  flex: 0 0 auto;
  min-width: 0;
}
.jc-datetime-range :deep(.el-date-editor) {
  width: 100% !important;
  max-width: 100%;
}
</style>
