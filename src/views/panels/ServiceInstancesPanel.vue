<template>
  <InstanceList :service-id="serviceId" />
</template>

<script setup lang="ts">
import InstanceList from '@/components/InstanceList.vue'

defineProps<{ serviceId: string }>()
</script>
