<template>
  <JobList variant="service" manageable :service-id="serviceId" />
</template>

<script setup lang="ts">
import JobList from '@/components/JobList.vue'

defineProps<{ serviceId: string }>()
</script>
