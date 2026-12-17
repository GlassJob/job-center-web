<template>
  <div :class="embedded ? 'embed-board' : 'jc-page'">
    <PageHeader v-if="!embedded" title="触发计划" description="查看系统按 Cron 预先排好的计划触发时间，可按对应执行状态筛选；必要时可重建某个排班或全平台的未来计划。">
      <el-button :loading="loading" @click="reload">刷新</el-button>
      <el-button type="warning" :loading="regenAllLoading" @click="onRegenerateAll">全平台重建计划</el-button>
    </PageHeader>

    <div class="charts-row">
      <div v-loading="loading" class="jc-card chart-card chart-trend">
        <div class="chart-head">
          <h3>执行状态趋势</h3>
          <span class="jc-muted">按计划触发日统计，与当前筛选一致</span>
        </div>
        <EChart v-if="hasExecTrend" :option="execTrendOption" height="260px" />
        <div v-else class="chart-empty jc-muted">暂无</div>
      </div>
      <div v-loading="loading" class="jc-card chart-card chart-pie">
        <div class="chart-head">
          <h3>执行状态分布</h3>
          <span class="jc-muted">含未生成执行，与当前筛选一致</span>
        </div>
        <EChart v-if="hasExecStatus" :option="execStatusOption" height="260px" />
        <div v-else class="chart-empty jc-muted">暂无</div>
      </div>
    </div>

    <div class="charts-row">
      <div v-loading="loading" class="jc-card chart-card chart-trend">
        <div class="chart-head">
          <h3>触发趋势</h3>
          <span class="jc-muted">按计划状态，与当前筛选一致</span>
        </div>
        <EChart v-if="hasTrend" :option="trendOption" height="260px" />
        <div v-else class="chart-empty jc-muted">暂无</div>
      </div>
      <div v-loading="loading" class="jc-card chart-card chart-pie">
        <div class="chart-head">
          <h3>计划状态占比</h3>
        </div>
        <EChart v-if="hasStatus" :option="statusOption" height="260px" />
        <div v-else class="chart-empty jc-muted">暂无</div>
      </div>
    </div>

    <div v-loading="loading" class="jc-card chart-card heatmap-card">
      <div class="chart-head">
        <h3>触发热力</h3>
        <span class="jc-muted">{{ heatHint }}</span>
      </div>
      <EChart v-if="hasHeat" :option="heatOption" height="320px" @chart-click="onHeatClick" />
      <div v-else class="chart-empty jc-muted">暂无</div>
    </div>

    <div class="jc-card table-card">
      <div class="jc-toolbar">
        <ServicePicker v-if="!fixedServiceId" v-model="serviceId" width="200px" @change="onServiceChange" />
        <JobPicker v-if="!fixedJobId" v-model="jobId" :service-id="serviceId" width="220px" @change="onJobChange" />
        <SchedulePicker
          v-model="scheduleId"
          :service-id="serviceId"
          :job-id="jobId"
          width="220px"
          @change="onFilter"
        />
        <el-select v-model="status" clearable placeholder="计划状态" style="width: 140px" @change="onFilter">
          <el-option v-for="item in TRIGGER_STATUSES" :key="item" :label="statusLabel(item)" :value="item" />
        </el-select>
        <el-select v-model="executionStatus" clearable placeholder="执行状态" style="width: 150px" @change="onFilter">
          <el-option label="无执行" value="NONE" />
          <el-option v-for="item in EXECUTION_STATUSES" :key="item" :label="statusLabel(item)" :value="item" />
        </el-select>
        <el-radio-group v-model="rangePreset" size="small" @change="onRangePreset">
          <el-radio-button value="future7">未来 7 天</el-radio-button>
          <el-radio-button value="history7">历史 7 天</el-radio-button>
        </el-radio-group>
        <DateTimeRangeFilter v-model="range" :clearable="false" @change="onRangeChange" />
        <el-tag v-if="fireSlot" closable type="warning" @close="clearFireSlot">时刻 {{ fireSlot }}</el-tag>
        <el-tag v-if="heatWindow" closable type="warning" @close="clearHeatWindow">{{ heatWindow.label }}</el-tag>
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goJob">
        <el-table-column v-if="!fixedServiceId" label="服务" min-width="120">
          <template #default="{ row }">{{ row.service_name || row.service_code || '—' }}</template>
        </el-table-column>
        <el-table-column v-if="!fixedJobId" label="任务" min-width="160">
          <template #default="{ row }">
            <div class="name">{{ row.job_name || row.job_code || '—' }}</div>
            <div class="jc-code">{{ row.job_code }}</div>
          </template>
        </el-table-column>
        <el-table-column label="排班" min-width="160">
          <template #default="{ row }">
            <div class="name">{{ row.schedule_name || '—' }}</div>
            <div class="jc-code">{{ row.schedule_code || row.schedule_id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="计划触发时间" width="180">
          <template #default="{ row }">{{ formatTime(row.fire_at) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="执行" min-width="180">
          <template #default="{ row }">
            <div v-if="row.execution_status" class="exec-cell">
              <StatusTag :status="row.execution_status" />
              <el-button
                v-if="row.execution_id && row.service_id && row.job_id"
                link
                type="primary"
                @click.stop="goExecution(row)"
              >
                {{ row.execution_id.slice(0, 8) }}…
              </el-button>
            </div>
            <span v-else class="jc-muted">无执行</span>
          </template>
        </el-table-column>
        <el-table-column label="跳过原因" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.skip_reason || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.service_id && row.job_id"
              link
              type="primary"
              @click.stop="goJob(row)"
            >
              任务
            </el-button>
            <el-button
              v-if="row.service_id && row.job_id && row.schedule_id"
              link
              type="warning"
              :loading="regenOneId === row.schedule_id"
              @click.stop="onRegenerateOne(row)"
            >
              重建计划
            </el-button>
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
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { schedulesApi, schedulerApi, triggersApi } from '@/api'
import type { ScheduleTriggerView, TriggerStatsView } from '@/api/types'
import { toastError } from '@/utils/feedback'
import {
  triggerExecutionPieOption,
  triggerExecutionTrendOption,
  triggerStatusPieOption,
  triggerTrendOption,
  scheduleRangeHeatOption,
} from '@/utils/charts'
import { statusLabel } from '@/utils/status'
import { formatTime, rangeLastDays, rangeUpcomingDays } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import EChart from '@/components/charts/EChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import ServicePicker from '@/components/ServicePicker.vue'
import JobPicker from '@/components/JobPicker.vue'
import SchedulePicker from '@/components/SchedulePicker.vue'

const TRIGGER_STATUSES = ['PENDING', 'CLAIMED', 'FIRED', 'SKIPPED', 'CANCELLED']
const EXECUTION_STATUSES = [
  'PENDING',
  'QUEUED',
  'DISPATCHING',
  'RUNNING',
  'RETRY_WAIT',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'TIMED_OUT',
  'SKIPPED',
  'UNKNOWN',
]

const props = withDefaults(
  defineProps<{
    fixedServiceId?: string
    fixedJobId?: string
  }>(),
  { fixedServiceId: '', fixedJobId: '' },
)
const embedded = computed(() => !!(props.fixedServiceId || props.fixedJobId))

const route = useRoute()
const router = useRouter()
const loading = ref(true)
const regenAllLoading = ref(false)
const regenOneId = ref('')
const list = ref<ScheduleTriggerView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const serviceId = ref(props.fixedServiceId)
const status = ref('')
const executionStatus = ref('')
const scheduleId = ref('')
const jobId = ref(props.fixedJobId)
/** 默认看未来 7 天；可快捷切到历史 7 天。 */
type RangePreset = 'future7' | 'history7' | ''
const rangePreset = ref<RangePreset>('future7')
const range = ref<[string, string] | null>(rangeUpcomingDays(7))
const fireSlot = ref('')
const heatWindow = ref<{ from: string; to: string; label: string; date: string; hour: number; minute?: number } | null>(null)
const stats = ref<TriggerStatsView | null>(null)
const hydrating = ref(true)

function hasPositive(map?: Record<string, number> | null) {
  return Object.values(map || {}).some((count) => Number(count) > 0)
}

const trendOption = computed(() => triggerTrendOption(stats.value?.days || []))
const statusOption = computed(() => triggerStatusPieOption(stats.value?.by_status || {}))
const execTrendOption = computed(() => triggerExecutionTrendOption(stats.value?.execution_days || []))
const execStatusOption = computed(() => triggerExecutionPieOption(stats.value?.by_execution_status || {}))
const hasTrend = computed(() =>
  (stats.value?.days || []).some(
    (day) =>
      (day.pending || 0) + (day.claimed || 0) + (day.fired || 0) + (day.skipped || 0) + (day.cancelled || 0) >
      0,
  ),
)
const hasStatus = computed(() => hasPositive(stats.value?.by_status))
const hasExecTrend = computed(() =>
  (stats.value?.execution_days || []).some((day) => hasPositive(day.counts)),
)
const hasExecStatus = computed(() => hasPositive(stats.value?.by_execution_status))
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
    '条触点',
  ),
)

function applyQuery() {
  if (embedded.value) return
  if (typeof route.query.schedule_id === 'string') scheduleId.value = route.query.schedule_id
  if (typeof route.query.service_id === 'string') serviceId.value = route.query.service_id
  if (typeof route.query.status === 'string') status.value = route.query.status
  executionStatus.value = typeof route.query.execution_status === 'string' ? route.query.execution_status : ''
  if (typeof route.query.job_id === 'string') jobId.value = route.query.job_id
  fireSlot.value = ''
  if (typeof route.query.fire_slot === 'string' && /^\d{1,2}:\d{1,2}$/.test(route.query.fire_slot)) {
    const [hour, minute] = route.query.fire_slot.split(':').map((part) => Number(part))
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      fireSlot.value = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    }
  }
  if (typeof route.query.fire_from === 'string' && typeof route.query.fire_to === 'string') {
    const from = new Date(route.query.fire_from)
    const to = new Date(route.query.fire_to)
    if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to > from) {
      range.value = [route.query.fire_from, route.query.fire_to]
      rangePreset.value = ''
    }
  }
}

function applyRangePreset(preset: RangePreset) {
  if (preset === 'future7') range.value = rangeUpcomingDays(7)
  else if (preset === 'history7') range.value = rangeLastDays(7)
}

function writeQuery() {
  if (embedded.value) return
  const query: Record<string, string> = {}
  if (serviceId.value) query.service_id = serviceId.value
  if (status.value) query.status = status.value
  if (executionStatus.value) query.execution_status = executionStatus.value
  const schedule = scheduleId.value.trim()
  if (schedule) query.schedule_id = schedule
  const job = jobId.value.trim()
  if (job) query.job_id = job
  if (range.value) {
    query.fire_from = range.value[0]
    query.fire_to = range.value[1]
  }
  if (fireSlot.value) query.fire_slot = fireSlot.value
  const current = route.query
  const keys = ['service_id', 'status', 'execution_status', 'schedule_id', 'job_id', 'fire_from', 'fire_to', 'fire_slot'] as const
  const same = keys.every((key) => (typeof current[key] === 'string' ? current[key] : '') === (query[key] || ''))
  if (!same) void router.replace({ query })
}

function goJob(row: ScheduleTriggerView) {
  if (!row.service_id || !row.job_id) return
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}?tab=schedules`)
}

function goExecution(row: ScheduleTriggerView) {
  if (!row.service_id || !row.job_id || !row.execution_id) return
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}/executions/${row.execution_id}`)
}

function onFilter() {
  if (hydrating.value) return
  if (page.value !== 1) page.value = 1
  else void fetchList()
}

function onServiceChange() {
  if (hydrating.value) return
  jobId.value = ''
  scheduleId.value = ''
  onFilter()
}

function clearFireSlot() {
  fireSlot.value = ''
  onFilter()
}

function clearHeatWindow() {
  heatWindow.value = null
  onFilter()
}

function onRangePreset() {
  applyRangePreset(rangePreset.value)
  heatWindow.value = null
  onFilter()
}

function onRangeChange() {
  rangePreset.value = ''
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

function onJobChange() {
  if (hydrating.value) return
  scheduleId.value = ''
  onFilter()
}

async function fetchStats() {
  if (!range.value) {
    stats.value = null
    return
  }
  try {
    stats.value = await triggersApi.stats({
      from: range.value[0],
      to: range.value[1],
      service_id: serviceId.value || undefined,
      job_id: jobId.value.trim() || undefined,
      schedule_id: scheduleId.value.trim() || undefined,
      status: status.value || undefined,
      execution_status: executionStatus.value || undefined,
      fire_slot: fireSlot.value || undefined,
    })
  } catch (err) {
    toastError(err, '加载触发统计失败')
    stats.value = null
  }
}

async function fetchList() {
  loading.value = true
  writeQuery()
  try {
    const [res] = await Promise.all([
      triggersApi.list({
        page: page.value,
        limit: limit.value,
        service_id: serviceId.value || undefined,
        schedule_id: scheduleId.value.trim() || undefined,
        job_id: jobId.value.trim() || undefined,
        status: status.value || undefined,
        execution_status: executionStatus.value || undefined,
        fire_from: heatWindow.value?.from || range.value?.[0] || undefined,
        fire_to: heatWindow.value?.to || range.value?.[1] || undefined,
        fire_slot: fireSlot.value || undefined,
      }),
      fetchStats(),
    ])
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载触发计划失败')
  } finally {
    loading.value = false
  }
}

async function reload() {
  await fetchList()
}

async function onRegenerateAll() {
  try {
    await ElMessageBox.confirm(
      '将清空并重新生成全部已启用 Cron 排班的未来计划触发时间。即将触发的任务可能短暂受影响。',
      '全平台重建计划',
      { type: 'warning', confirmButtonText: '重建', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  regenAllLoading.value = true
  try {
    const out = await schedulerApi.regenerateAll()
    ElMessage.success(`重建完成：成功 ${out.succeeded}/${out.total}` + (out.failed ? `，失败 ${out.failed}` : ''))
    await fetchList()
  } catch (err) {
    toastError(err, '全平台重建失败')
  } finally {
    regenAllLoading.value = false
  }
}

async function onRegenerateOne(row: ScheduleTriggerView) {
  if (!row.service_id || !row.job_id || !row.schedule_id) return
  try {
    await ElMessageBox.confirm(
      `将清空并重新生成排班「${row.schedule_name || row.schedule_code || row.schedule_id}」的未来计划触发时间？`,
      '重建排班计划',
      { type: 'warning', confirmButtonText: '重建', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  regenOneId.value = row.schedule_id
  try {
    await schedulesApi.regenerate(row.service_id, row.job_id, row.schedule_id)
    ElMessage.success('已重建计划')
    await fetchList()
  } catch (err) {
    toastError(err, '重建失败')
  } finally {
    regenOneId.value = ''
  }
}

watch([page, limit], () => {
  if (hydrating.value) return
  void fetchList()
})

watch(
  () => route.fullPath,
  () => {
    if (hydrating.value || embedded.value) return
    const currentJob = typeof route.query.job_id === 'string' ? route.query.job_id : ''
    const currentSchedule = typeof route.query.schedule_id === 'string' ? route.query.schedule_id : ''
    const currentService = typeof route.query.service_id === 'string' ? route.query.service_id : ''
    const currentStatus = typeof route.query.status === 'string' ? route.query.status : ''
    const currentExecution = typeof route.query.execution_status === 'string' ? route.query.execution_status : ''
    const currentFrom = typeof route.query.fire_from === 'string' ? route.query.fire_from : ''
    const currentTo = typeof route.query.fire_to === 'string' ? route.query.fire_to : ''
    const currentSlot = typeof route.query.fire_slot === 'string' ? route.query.fire_slot : ''
    if (
      currentJob === jobId.value.trim() &&
      currentSchedule === scheduleId.value.trim() &&
      currentService === serviceId.value &&
      currentStatus === status.value &&
      currentExecution === executionStatus.value &&
      currentFrom === (range.value?.[0] || '') &&
      currentTo === (range.value?.[1] || '') &&
      currentSlot === fireSlot.value
    ) {
      return
    }
    applyQuery()
    void fetchList()
  },
)

onMounted(async () => {
  applyQuery()
  await fetchList()
  hydrating.value = false
})
</script>

<style scoped>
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
.heatmap-card { margin-bottom: 14px; }
.chart-empty {
  height: 260px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}
.table-card { padding: 16px 16px 8px; }
.name { font-weight: 600; }
.exec-cell {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
</style>
