<template>
  <div class="exec-panel">
    <div class="jc-card form-card">
      <div class="list-head">
        <h3 class="jc-section-title">执行趋势</h3>
        <DateTimeRangeFilter v-model="range" :clearable="false" @change="onRangeChange" />
      </div>
      <div class="charts-row">
        <EChart :option="trendOption" height="240px" />
        <EChart :option="statusOption" height="240px" />
      </div>
    </div>

    <div class="jc-card form-card">
      <div class="list-head">
        <h3 class="jc-section-title">最近执行</h3>
        <el-button link type="primary" :loading="loadingList" @click="loadRecent">刷新</el-button>
      </div>
      <el-empty v-if="!loadingList && recentList.length === 0" description="还没有执行记录" />
      <el-table v-else v-loading="loadingList" :data="recentList" @row-click="(row: ExecutionView) => go(row.id)">
        <el-table-column label="执行 ID" min-width="220">
          <template #default="{ row }"><span class="clickable-id">{{ row.id }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="进度" width="140">
          <template #default="{ row }">
            <ExecutionProgress
              variant="compact"
              :percent="row.attempt?.progress_percent"
              :message="row.attempt?.progress_message"
              :status="row.status"
            />
          </template>
        </el-table-column>
        <el-table-column label="触发" width="120">
          <template #default="{ row }">{{ enumLabel(row.trigger_type, TRIGGER_TYPE_LABELS) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="180">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="实例" min-width="140">
          <template #default="{ row }">
            {{ row.attempt?.instance_key || row.attempt?.instance_id || '—' }}
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { executionsApi } from '@/api'
import type { ExecutionStatsView, ExecutionView } from '@/api/types'
import { toastError } from '@/utils/feedback'
import { executionTrendOption, statusPieOption } from '@/utils/charts'
import { TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
import { formatTime, rangeLastDays } from '@/utils/time'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import EChart from '@/components/charts/EChart.vue'
import ExecutionProgress from '@/components/ExecutionProgress.vue'
import StatusTag from '@/components/StatusTag.vue'

const props = defineProps<{ serviceId: string; jobId: string }>()
const router = useRouter()
const recentList = ref<ExecutionView[]>([])
const stats = ref<ExecutionStatsView | null>(null)
const range = ref<[string, string] | null>(rangeLastDays(7))
const loadingList = ref(false)

const trendOption = computed(() => executionTrendOption(stats.value?.days || []))
const statusOption = computed(() => statusPieOption(stats.value?.by_status || {}))

async function loadStats() {
  if (!range.value) {
    stats.value = null
    return
  }
  try {
    stats.value = await executionsApi.stats({
      from: range.value[0],
      to: range.value[1],
      job_id: props.jobId,
    })
  } catch (err) {
    toastError(err, '加载执行统计失败')
    stats.value = null
  }
}

async function loadRecent() {
  loadingList.value = true
  try {
    const [res] = await Promise.all([
      executionsApi.listByJob(props.serviceId, props.jobId, {
        page: 1,
        limit: 20,
        created_from: range.value?.[0] || undefined,
        created_to: range.value?.[1] || undefined,
      }),
      loadStats(),
    ])
    recentList.value = res.list
  } catch (err) {
    toastError(err, '加载执行列表失败')
    recentList.value = []
  } finally {
    loadingList.value = false
  }
}

function onRangeChange() {
  void loadRecent()
}

function go(executionId: string) {
  void router.push(
    `/services/${props.serviceId}/jobs/${props.jobId}/executions/${executionId}`,
  )
}

watch(
  () => [props.serviceId, props.jobId] as const,
  () => {
    void loadRecent()
  },
  { immediate: true },
)

defineExpose({ reload: loadRecent })
</script>

<style scoped>
.exec-panel { display: flex; flex-direction: column; gap: 16px; padding-top: 8px; }
.form-card { padding: 16px 18px 18px; border: 1px solid var(--jc-border); box-shadow: none; }
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.list-head .jc-section-title { margin: 0; }
.charts-row {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 8px;
}
@media (max-width: 900px) {
  .charts-row { grid-template-columns: 1fr; }
}
.clickable-id { font-family: var(--jc-font-mono, monospace); cursor: pointer; }
</style>
