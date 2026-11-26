<template>
  <el-tooltip v-if="value" :content="absolute" placement="top" :show-after="300">
    <span class="jc-time">{{ relative }}</span>
  </el-tooltip>
  <span v-else class="jc-time">—</span>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { formatRelative, formatTime } from '@/utils/time'

const props = defineProps<{
  value?: string | null
}>()

const now = ref(Date.now())
let timer: number | undefined

const relative = computed(() => formatRelative(props.value, now.value))
const absolute = computed(() => formatTime(props.value))

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 30000)
})

onUnmounted(() => {
  if (timer) window.clearInterval(timer)
})
</script>

<style scoped>
.jc-time {
  cursor: default;
  white-space: nowrap;
  border-bottom: 1px dashed transparent;
}
.jc-time:hover {
  border-bottom-color: var(--jc-border-strong);
}
</style>
