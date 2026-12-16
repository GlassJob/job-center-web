<template>
  <el-breadcrumb v-if="trail.length" class="trail" separator="/">
    <el-breadcrumb-item v-for="(item, index) in trail" :key="index" :to="item.to">
      <span v-if="item.current" class="current">
        <el-icon v-if="icon" :size="14"><component :is="icon" /></el-icon>
        {{ item.title }}
      </span>
      <template v-else>{{ item.title }}</template>
    </el-breadcrumb-item>
  </el-breadcrumb>
</template>

<script setup lang="ts">
import { useCrumbsStore } from '@/stores/crumbs';
import type { Component } from 'vue';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

const props = defineProps<{
  current: string
  icon?: Component
}>()

const route = useRoute()
const crumbsStore = useCrumbsStore()
type CrumbItem = { title: string; to?: string; current?: boolean }

const items = ref<CrumbItem[]>([])

const trail = computed((): CrumbItem[] => {
  const parents = items.value.filter((item) => item.title !== props.current)
  if (!props.current) return parents
  return [...parents, { title: props.current, current: true }]
})

const titles = computed(() => ({
  service: crumbsStore.serviceTitle || '服务',
  job: crumbsStore.jobTitle || '任务',
  instance: crumbsStore.instanceTitle || '执行器',
}))

function sync() {
  const path = route.path
  if (!path.startsWith('/services/')) {
    items.value = []
    return
  }
  const serviceId = route.params.serviceId as string
  const deeper = Boolean(route.params.jobId || route.params.instanceId)
  const segs: { title: string; to?: string }[] = [{ title: '服务', to: '/services' }]
  if (deeper) {
    segs.push({ title: titles.value.service, to: `/services/${serviceId}` })
  }
  if (route.params.jobId && route.params.executionId) {
    segs.push({
      title: titles.value.job,
      to: `/services/${serviceId}/jobs/${route.params.jobId as string}?tab=executions`,
    })
  }
  items.value = segs
}

watch(
  [() => route.fullPath, () => crumbsStore.serviceTitle, () => crumbsStore.jobTitle, () => crumbsStore.instanceTitle],
  sync,
  { immediate: true },
)
</script>

<style scoped>
.trail {
  display: flex;
  align-items: center;
  font-size: 14px;
  line-height: 1;
  white-space: nowrap;
}
.trail:before,
.trail:after {
  content: none;
  display: none;
}
.trail :deep(.el-breadcrumb__item) {
  float: none;
  display: inline-flex;
  align-items: center;
}
.trail :deep(.el-breadcrumb__inner) {
  display: inline-flex;
  align-items: center;
  line-height: 1;
}
.trail :deep(.el-breadcrumb__inner.is-link),
.trail :deep(.el-breadcrumb__inner a) {
  font-weight: 400;
  color: var(--el-text-color-regular);
  border-radius: 6px;
  padding: 2px 6px;
  margin: 0 -2px;
  transition: color 0.15s ease, background-color 0.15s ease;
}
.trail :deep(.el-breadcrumb__inner.is-link:hover),
.trail :deep(.el-breadcrumb__inner a:hover) {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.current {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  line-height: 1;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
</style>
