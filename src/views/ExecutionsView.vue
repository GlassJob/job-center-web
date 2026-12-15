<template>
  <div :class="embedded ? 'embed-board' : 'jc-page'">
    <PageHeader v-if="!embedded" title="执行记录" description="先按状态看运行中或失败的记录，点进详情可看日志。筛选会保留在地址栏。">
      <el-button :type="autoRefresh ? 'primary' : 'default'" plain @click="autoRefresh = !autoRefresh">
        {{ autoRefresh ? '自动刷新中' : '自动刷新' }}
      </el-button>
      <el-button :loading="loading" @click="reload">刷新</el-button>
    </PageHeader>

    <div class="charts-row">
      <div class="jc-card chart-card chart-trend">
        <div class="chart-head">
          <h3>执行趋势</h3>
          <span class="jc-muted">与下方列表同一时间范围</span>
        </div>
        <EChart :option="trendOption" height="260px" />
      </div>
      <div class="jc-card chart-card chart-pie">
        <div class="chart-head">
          <h3>状态占比</h3>
        </div>
        <EChart :option="statusOption" height="260px" />
      </div>
    </div>

    <div class="jc-card chart-card heatmap-card">
      <div class="chart-head">
        <h3>执行热力</h3>
        <span class="jc-muted">{{ heatHint }}</span>
      </div>
      <EChart v-if="hasHeat" :option="heatOption" height="320px" @chart-click="onHeatClick" />
      <div v-else class="chart-empty jc-muted">暂无</div>
    </div>

    <div class="jc-card table-card">
      <div class="jc-chips quick">
        <button
          v-for="item in quickStatuses"
          :key="item.value || 'all'"
          type="button"
          class="jc-chip"
          :class="{ 'is-on': status === item.value }"
          @click="setStatus(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
      <div class="jc-toolbar">
        <ServicePicker v-if="!fixedServiceId" v-model="serviceId" width="200px" @change="onServiceChange" />
        <JobPicker v-if="!fixedJobId" v-model="jobId" :service-id="serviceId" width="220px" @change="onFilter" />
        <InstancePicker v-if="!fixedInstanceId" v-model="instanceId" :service-id="serviceId" width="200px" @change="onFilter" />
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索执行 ID"
          style="width: 200px"
          @keyup.enter="onFilter"
          @clear="onFilter"
        />
        <el-select v-model="status" clearable placeholder="状态" style="width: 140px" @change="onFilter">
          <el-option v-for="item in EXEC_STATUSES" :key="item" :label="statusLabel(item)" :value="item" />
        </el-select>
        <DateTimeRangeFilter v-model="range" :clearable="false" @change="onRangeChange" />
        <el-tag v-if="heatWindow" closable type="warning" @close="clearHeatWindow">{{ heatWindow.label }}</el-tag>
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goDetail">
        <el-table-column v-if="!fixedServiceId" label="服务" min-width="140">
          <template #default="{ row }">{{ row.service_name || row.service_code || '—' }}</template>
        </el-table-column>
        <el-table-column v-if="!fixedInstanceId" label="实例" min-width="140">
          <template #default="{ row }">
            {{ row.attempt?.instance_key || row.attempt?.instance_id || '—' }}
          </template>
        </el-table-column>
        <el-table-column v-if="!fixedJobId" label="任务" min-width="180">
          <template #default="{ row }">
            <div class="name">{{ row.job_name || row.job_code || '—' }}</div>
            <div class="jc-code">{{ row.job_code }}</div>
          </template>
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
        <el-table-column label="触发方式" width="120">
          <template #default="{ row }">{{ enumLabel(row.trigger_type, TRIGGER_TYPE_LABELS) }}</template>
        </el-table-column>
        <el-table-column label="时间" width="120">
          <template #default="{ row }">
            <TimeText :value="row.finished_at || row.started_at || row.created_at" />
          </template>
        </el-table-column>
        <el-table-column label="耗时" width="90">
          <template #default="{ row }">{{ durationText(row) }}</template>
        </el-table-column>
        <el-table-column label="错误" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.error_message || row.error_code || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="goDetail(row)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="limit"
          background
          layout="total, sizes, prev, pager, next"
          :total="total"
          :page-sizes="[10, 20, 50]"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { executionsApi } from '@/api'
import type { ExecutionStatsView, ExecutionView } from '@/api/types'
import { toastError } from '@/utils/feedback'
import { executionTrendOption, scheduleRangeHeatOption, statusPieOption } from '@/utils/charts'
import { TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
import { statusLabel } from '@/utils/status'
import { rangeLastDays } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import EChart from '@/components/charts/EChart.vue'
import ExecutionProgress from '@/components/ExecutionProgress.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'
import ServicePicker from '@/components/ServicePicker.vue'
import JobPicker from '@/components/JobPicker.vue'
import InstancePicker from '@/components/InstancePicker.vue'

const EXEC_STATUSES = [
  'QUEUED',
  'DISPATCHING',
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'TIMED_OUT',
  'RETRY_WAIT',
  'SKIPPED',
]

const quickStatuses = [
  { value: '', label: '全部' },
  { value: 'RUNNING', label: '运行中' },
  { value: 'FAILED', label: '失败' },
  { value: 'TIMED_OUT', label: '超时' },
  { value: 'SUCCEEDED', label: '成功' },
]

const props = withDefaults(
  defineProps<{
    fixedServiceId?: string
    fixedJobId?: string
    fixedInstanceId?: string
  }>(),
  { fixedServiceId: '', fixedJobId: '', fixedInstanceId: '' },
)
const embedded = computed(() => !!(props.fixedServiceId || props.fixedJobId || props.fixedInstanceId))

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const list = ref<ExecutionView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const keyword = ref('')
const serviceId = ref(props.fixedServiceId)
const jobId = ref(props.fixedJobId)
const instanceId = ref(props.fixedInstanceId)
const status = ref('')
const range = ref<[string, string] | null>(rangeLastDays(7))
const stats = ref<ExecutionStatsView | null>(null)
const autoRefresh = ref(false)
const hydrating = ref(true)
let keywordTimer: number | undefined
let refreshTimer: number | undefined

const trendOption = computed(() => executionTrendOption(stats.value?.days || []))
const statusOption = computed(() => statusPieOption(stats.value?.by_status || {}))
const heatWindow = ref<{ from: string; to: string; label: string; date: string; hour: number; minute?: number } | null>(null)
const heatGrain = computed<'minute' | 'hour'>(() => (stats.value?.heat_grain === 'minute' ? 'minute' : 'hour'))
const hasHeat = computed(() => (stats.value?.heat_days || []).length > 0)
const heatHint = computed(() =>
  heatGrain.value === 'minute'
    ? '当前范围不超过 7 天。横轴是每天的小时，纵轴是分钟。点击格子只筛选下方列表'
    : '当前范围超过 7 天，按小时显示。横轴是日期，纵轴是小时。点击格子只筛选下方列表',
)
const heatOption = computed(() =>
  scheduleRangeHeatOption(
    stats.value?.heat_days,
    stats.value?.heatmap,
    heatGrain.value,
    heatWindow.value
      ? { date: heatWindow.value.date, hour: heatWindow.value.hour, minute: heatWindow.value.minute }
      : undefined,
    '条执行',
  ),
)

function durationText(row: ExecutionView) {
  if (!row.started_at || !row.finished_at) return '—'
  const ms = new Date(row.finished_at).getTime() - new Date(row.started_at).getTime()
  if (!Number.isFinite(ms) || ms < 0) return '—'
  if (ms < 1000) return `${ms}ms`
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.round(ms / 60000)}m`
}

function goDetail(row: ExecutionView) {
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}/executions/${row.id}`)
}

function qstr(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function writeQuery() {
  if (embedded.value) return
  const query: Record<string, string> = {}
  if (serviceId.value) query.service = serviceId.value
  const q = keyword.value.trim()
  if (q) query.q = q
  const job = jobId.value.trim()
  if (job) query.job_id = job
  const instance = instanceId.value.trim()
  if (instance) query.instance_id = instance
  if (status.value) query.status = status.value
  if (page.value > 1) query.page = String(page.value)
  void router.replace({ query })
}

function setStatus(value: string) {
  status.value = value
  if (value === 'RUNNING') autoRefresh.value = true
  onFilter()
}

function onFilter() {
  if (hydrating.value) return
  if (page.value !== 1) page.value = 1
  else void fetchList()
}

function onRangeChange() {
  heatWindow.value = null
  onFilter()
}

function clearHeatWindow() {
  heatWindow.value = null
  onFilter()
}

function onHeatClick(payload: { value?: number[] }) {
  const value = payload.value
  if (!value || value.length < 3 || value[2] <= 0) return
  const days = stats.value?.heat_days || []
  const grain = heatGrain.value
  const x = value[0]
  const y = value[1]
  const date = grain === 'minute' ? days[Math.floor(x / 24)] : days[x]
  const hour = grain === 'minute' ? x % 24 : y
  const minute = grain === 'minute' ? y : null
  if (!date) return
  const hh = String(hour).padStart(2, '0')
  const start = minute == null ? `${date}T${hh}:00:00+08:00` : `${date}T${hh}:${String(minute).padStart(2, '0')}:00+08:00`
  const from = new Date(start)
  const to = new Date(from.getTime() + (minute == null ? 60 : 1) * 60 * 1000)
  const label = minute == null ? `${date.slice(5)} ${hh}:00` : `${date.slice(5)} ${hh}:${String(minute).padStart(2, '0')}`
  if (heatWindow.value?.label === label) {
    heatWindow.value = null
  } else {
    heatWindow.value = { from: from.toISOString(), to: to.toISOString(), label, date, hour, minute: minute ?? undefined }
  }
  onFilter()
}

function onServiceChange() {
  if (hydrating.value) return
  jobId.value = ''
  instanceId.value = ''
  onFilter()
}

async function fetchStats(silent = false) {
  if (!range.value) {
    stats.value = null
    return
  }
  try {
    stats.value = await executionsApi.stats({
      from: range.value[0],
      to: range.value[1],
      service_id: serviceId.value || undefined,
      job_id: jobId.value.trim() || undefined,
    })
  } catch (err) {
    if (!silent) toastError(err, '加载执行统计失败')
    stats.value = null
  }
}

async function fetchList(silent = false) {
  if (!silent) loading.value = true
  writeQuery()
  try {
    const [res] = await Promise.all([
      executionsApi.list({
        page: page.value,
        limit: limit.value,
        keyword: keyword.value.trim() || undefined,
        service_id: serviceId.value || undefined,
        job_id: jobId.value.trim() || undefined,
        instance_id: instanceId.value.trim() || undefined,
        status: status.value || undefined,
        created_from: heatWindow.value?.from || range.value?.[0] || undefined,
        created_to: heatWindow.value?.to || range.value?.[1] || undefined,
      }),
      fetchStats(silent),
    ])
    list.value = res.list
    total.value = res.total
  } catch (err) {
    if (!silent) toastError(err, '加载执行记录失败')
  } finally {
    if (!silent) loading.value = false
  }
}

async function reload() {
  await fetchList()
}

watch(keyword, () => {
  if (hydrating.value) return
  if (keywordTimer) window.clearTimeout(keywordTimer)
  keywordTimer = window.setTimeout(() => onFilter(), 300)
})

watch([page, limit], () => {
  if (hydrating.value) return
  void fetchList()
})

watch(autoRefresh, (on) => {
  if (refreshTimer) window.clearInterval(refreshTimer)
  refreshTimer = undefined
  if (!on) return
  refreshTimer = window.setInterval(() => {
    void fetchList(true)
  }, 8000)
})

onMounted(async () => {
  if (!embedded.value) {
    serviceId.value = qstr(route.query.service)
    keyword.value = qstr(route.query.q)
    jobId.value = qstr(route.query.job_id)
    instanceId.value = qstr(route.query.instance_id)
    status.value = qstr(route.query.status)
    const nextPage = Number(route.query.page)
    if (Number.isFinite(nextPage) && nextPage > 0) page.value = nextPage
  }
  if (status.value === 'RUNNING') autoRefresh.value = true
  await fetchList()
  hydrating.value = false
})

defineExpose({ reload: () => fetchList() })

onUnmounted(() => {
  if (keywordTimer) window.clearTimeout(keywordTimer)
  if (refreshTimer) window.clearInterval(refreshTimer)
})
</script>

<style scoped>
.heatmap-card { margin-bottom: 14px; padding: 10px 12px 8px; }
.chart-empty {
  height: 260px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.charts-row {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 14px;
  margin-bottom: 14px;
}
@media (max-width: 1100px) {
  .charts-row { grid-template-columns: 1fr; }
}
.chart-card { padding: 10px 12px 12px; }
.chart-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 4px;
  padding: 0 4px;
}
.chart-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
.table-card { padding: 16px 16px 8px; }
.quick { margin-bottom: 12px; }
.name { font-weight: 600; }
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
</style>
