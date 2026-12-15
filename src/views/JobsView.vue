<template>
  <div class="jc-page">
    <PageHeader title="任务" description="按服务、启用和注册状态搜索全部任务。筛选会记在地址栏里，刷新或分享链接后仍然有效。">
      <el-button :loading="loading" @click="reload">刷新</el-button>
    </PageHeader>
    <JobList ref="listRef" variant="global" sync-query @loading="loading = $event" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import JobList from '@/components/JobList.vue'
import PageHeader from '@/components/PageHeader.vue'

const loading = ref(false)
const listRef = ref<{ reload: () => Promise<void> } | null>(null)

function reload() {
  void listRef.value?.reload()
}
</script>
