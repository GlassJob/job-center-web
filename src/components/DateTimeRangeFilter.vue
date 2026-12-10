<template>
  <div class="jc-datetime-range" :style="{ width, maxWidth: width }">
    <el-date-picker
      :model-value="modelValue"
      type="datetimerange"
      range-separator="至"
      start-placeholder="开始时间"
      end-placeholder="结束时间"
      value-format="YYYY-MM-DDTHH:mm:ss.SSS[Z]"
      :shortcuts="shortcuts"
      :clearable="clearable"
      style="width: 100%"
      @update:model-value="onUpdate"
    />
  </div>
</template>

<script setup lang="ts">
export type DateTimeRange = [string, string]

withDefaults(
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

function shortcut(days: number): [Date, Date] {
  const end = new Date()
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000)
  return [start, end]
}

const shortcuts = [
  { text: '近 1 天', value: () => shortcut(1) },
  { text: '近 3 天', value: () => shortcut(3) },
  { text: '近 7 天', value: () => shortcut(7) },
  { text: '近 14 天', value: () => shortcut(14) },
  { text: '近 30 天', value: () => shortcut(30) },
  { text: '近 90 天', value: () => shortcut(90) },
]

function onUpdate(value: DateTimeRange | null | undefined) {
  const next = value?.length === 2 ? (value as DateTimeRange) : null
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
