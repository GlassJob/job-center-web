<template>
  <div class="jc-page">
    <PageHeader title="执行器" description="查看各服务下执行器的在线状态、心跳和宿主机信息。" />
    <div class="jc-card table-card">
      <InstanceList sync-query />
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import InstanceList from '@/components/InstanceList.vue'
</script>

<style scoped>
.table-card { padding: 16px 16px 8px; }
</style>
