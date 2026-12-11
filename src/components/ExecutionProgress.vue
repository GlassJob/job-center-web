<template>
  <div v-if="hasProgress" class="exec-progress" :class="[`is-${variant}`]">
    <div class="exec-progress__bar-row">
      <el-progress
        :percentage="barPercent"
        :status="progressStatus"
        :stroke-width="strokeWidth"
        :show-text="variant === 'inline'"
      />
      <span v-if="variant === 'compact' && percent != null" class="exec-progress__pct">{{ displayPercent }}%</span>
    </div>
    <div v-if="message" class="exec-progress__msg" :title="message">{{ message }}</div>
  </div>
  <span v-else class="exec-progress__empty">—</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { isFinalExecution } from '@/utils/status'

const props = withDefaults(
  defineProps<{
    percent?: number | null
    message?: string | null
    updatedAt?: string | null
    status?: string | null
    variant?: 'inline' | 'compact'
  }>(),
  { variant: 'inline' },
)

const percent = computed(() => {
  if (props.percent == null || Number.isNaN(Number(props.percent))) return null
  return Math.min(100, Math.max(0, Number(props.percent)))
})

const message = computed(() => (props.message || '').trim())

const hasProgress = computed(() => percent.value != null || !!message.value)

const barPercent = computed(() => {
  if (percent.value != null) return Math.round(percent.value * 10) / 10
  if (isFinalExecution(props.status) && message.value) return 100
  return percent.value == null && message.value ? 0 : 0
})

const displayPercent = computed(() => {
  if (percent.value == null) return '—'
  const n = percent.value
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
})

const progressStatus = computed(() => {
  const s = (props.status || '').toUpperCase()
  if (s === 'SUCCEEDED') return 'success'
  if (s === 'FAILED' || s === 'TIMED_OUT') return 'exception'
  if (s === 'CANCELLED' || s === 'SKIPPED') return 'warning'
  return undefined
})

const strokeWidth = computed(() => (props.variant === 'compact' ? 6 : 8))
</script>

<style scoped>
.exec-progress { min-width: 0; width: 100%; max-width: 280px; }
.exec-progress.is-inline { max-width: 320px; }
.exec-progress__bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.exec-progress__bar-row :deep(.el-progress) {
  flex: 1;
  min-width: 0;
}
.exec-progress.is-inline :deep(.el-progress__text) {
  font-size: 12px !important;
  min-width: 36px;
}
.exec-progress__pct {
  flex: none;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 32px;
  text-align: right;
}
.exec-progress__msg {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.exec-progress__empty { color: var(--el-text-color-placeholder); }
</style>
