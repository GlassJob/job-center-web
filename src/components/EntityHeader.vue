<template>
  <el-page-header class="entity-header" @back="onBack">
    <template #title />
    <template #content>
      <div class="name-row">
        <ContextBreadcrumb :current="name" :icon="icon" />
        <StatusTag v-if="status" :status="status" />
        <slot name="tags" />
        <span v-if="code" class="jc-code">{{ code }}</span>
        <el-button v-if="code" link type="primary" size="small" @click="copy(code)">复制</el-button>
      </div>
      <p v-if="description" class="desc">{{ description }}</p>
    </template>
    <template v-if="$slots.default" #extra>
      <div class="actions">
        <slot />
      </div>
    </template>
  </el-page-header>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import type { Component } from 'vue'
import { useRouter } from 'vue-router'
import ContextBreadcrumb from './ContextBreadcrumb.vue'
import StatusTag from './StatusTag.vue'

defineProps<{
  name: string
  code?: string
  status?: string
  description?: string
  icon: Component
  tileColor?: string
}>()

const router = useRouter()

function onBack() {
  if (window.history.length > 1) {
    router.back()
    return
  }
  void router.push('/services')
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败')
  }
}
</script>

<style scoped>
.entity-header {
  padding: 4px 0 8px;
}
.entity-header :deep(.el-page-header__title) {
  display: none;
}
.entity-header :deep(.el-page-header__icon) {
  margin-right: 0;
}
.entity-header :deep(.el-page-header__left .el-divider--vertical) {
  display: none;
}
.entity-header :deep(.el-page-header__back) {
  border-radius: 8px;
  padding: 4px;
  margin: -4px 2px -4px -4px;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.entity-header :deep(.el-page-header__back:hover) {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.entity-header :deep(.el-page-header__left) {
  min-width: 0;
}
.entity-header :deep(.el-page-header__content) {
  min-width: 0;
}
.name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
  flex-wrap: nowrap;
}
.desc {
  margin: 2px 0 0;
  color: var(--jc-text-secondary);
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
</style>
