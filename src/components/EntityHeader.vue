<template>
  <div class="entity-header jc-card">
    <div class="lead">
      <div class="tile" :style="{ background: tileColor }">
        <el-icon :size="22"><component :is="icon" /></el-icon>
      </div>
      <div class="meta">
        <div class="name-row">
          <h2>{{ name }}</h2>
          <StatusTag v-if="status" :status="status" />
          <slot name="tags" />
          <div v-if="$slots.context" class="context">
            <slot name="context" />
          </div>
        </div>
        <div v-if="code" class="code-row">
          <span class="jc-code">{{ code }}</span>
          <el-button link type="primary" size="small" @click="copy(code)">复制编码</el-button>
        </div>
        <p v-if="description" class="desc">{{ description }}</p>
      </div>
    </div>
    <div class="actions">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus';
import type { Component } from 'vue';
import StatusTag from './StatusTag.vue';

defineProps<{
  name: string
  code?: string
  status?: string
  description?: string
  icon: Component
  tileColor?: string
}>()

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
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 20px;
  padding: 20px 22px;
  background:
    radial-gradient(120% 80% at 0% 0%, color-mix(in srgb, var(--jc-primary) 8%, transparent), transparent 55%),
    linear-gradient(180deg, #fff 0%, #fbfbfe 100%);
}
.lead {
  display: flex;
  gap: 16px;
  min-width: 0;
}
.tile {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  background: var(--jc-primary);
  flex-shrink: 0;
  box-shadow: 0 10px 20px color-mix(in srgb, var(--jc-primary) 22%, transparent);
}
.meta {
  min-width: 0;
}
.context {
  display: inline-flex;
  align-items: center;
  gap: 6px 8px;
  max-width: 100%;
  padding: 3px 10px;
  border: 1px solid var(--jc-border);
  border-radius: 999px;
  background: #fff;
  color: var(--jc-text-secondary);
  font-size: 12px;
  line-height: 20px;
  flex-shrink: 1;
  min-width: 0;
}
.context :deep(.ctx-k) {
  color: var(--jc-text-muted);
  font-weight: 500;
}
.context :deep(a) {
  color: var(--jc-text);
  font-weight: 600;
}
.context :deep(a:hover) {
  color: var(--jc-primary);
}
.context :deep(.jc-code) {
  color: var(--jc-text-muted);
}
.name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.name-row h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.25;
}
.code-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
}
.desc {
  margin: 8px 0 0;
  color: var(--jc-text-secondary);
  line-height: 1.55;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: flex-start;
  justify-content: flex-end;
}
@media (max-width: 760px) {
  .entity-header {
    flex-direction: column;
  }
  .actions {
    justify-content: flex-start;
  }
}
</style>
