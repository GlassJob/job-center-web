<template>
  <div class="jc-page">
    <PageHeader title="触发计划" description="查看系统按 Cron 预先排好的计划触发时间；必要时可重建某个排班或全平台的未来计划。">
      <el-button :loading="loading" @click="reload">刷新</el-button>
      <el-button type="warning" :loading="regenAllLoading" @click="onRegenerateAll">全平台重建计划</el-button>
    </PageHeader>

    <div class="charts-row">
      <div class="jc-card chart-card chart-trend">
        <div class="chart-head">
          <h3>触发趋势</h3>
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

    <div class="jc-card table-card">
      <div class="jc-toolbar">
        <ServicePicker v-model="serviceId" width="200px" @change="onServiceChange" />
        <JobPicker v-model="jobId" :service-id="serviceId" width="220px" @change="onJobChange" />
        <SchedulePicker
          v-model="scheduleId"
          :service-id="serviceId"
          :job-id="jobId"
          width="220px"
          @change="onFilter"
        />
        <el-select v-model="status" clearable placeholder="状态" style="width: 140px" @change="onFilter">
          <el-option v-for="item in TRIGGER_STATUSES" :key="item" :label="statusLabel(item)" :value="item" />
        </el-select>
        <DateTimeRangeFilter v-model="range" :clearable="false" @change="onFilter" />
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goJob">
        <el-table-column label="计划触发时间" width="180">
          <template #default="{ row }">{{ formatTime(row.fire_at) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="排班" min-width="160">
          <template #default="{ row }">
            <div class="name">{{ row.schedule_name || '—' }}</div>
            <div class="jc-code">{{ row.schedule_code || row.schedule_id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="任务" min-width="160">
          <template #default="{ row }">
            <div class="name">{{ row.job_name || row.job_code || '—' }}</div>
            <div class="jc-code">{{ row.job_code }}</div>
          </template>
        </el-table-column>
        <el-table-column label="服务" min-width="120">
          <template #default="{ row }">{{ row.service_name || row.service_code || '—' }}</template>
        </el-table-column>
        <el-table-column label="执行" min-width="180">
          <template #default="{ row }">
            <div v-if="row.execution_id && row.service_id && row.job_id" class="exec-cell">
              <StatusTag v-if="row.execution_status" :status="row.execution_status" />
              <el-button link type="primary" @click.stop="goExecution(row)">
                {{ row.execution_id.slice(0, 8) }}…
              </el-button>
            </div>
            <span v-else class="jc-muted">—</span>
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
import { triggerStatusPieOption, triggerTrendOption } from '@/utils/charts'
import { statusLabel } from '@/utils/status'
import { formatTime, rangeLastDays } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import EChart from '@/components/charts/EChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import ServicePicker from '@/components/ServicePicker.vue'
import JobPicker from '@/components/JobPicker.vue'
import SchedulePicker from '@/components/SchedulePicker.vue'

const TRIGGER_STATUSES = ['PENDING', 'CLAIMED', 'FIRED', 'SKIPPED', 'CANCELLED']

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const regenAllLoading = ref(false)
const regenOneId = ref('')
const list = ref<ScheduleTriggerView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const serviceId = ref('')
const status = ref('')
const scheduleId = ref('')
const jobId = ref('')
const range = ref<[string, string] | null>(rangeLastDays(7))
const stats = ref<TriggerStatsView | null>(null)
const hydrating = ref(true)

const trendOption = computed(() => triggerTrendOption(stats.value?.days || []))
const statusOption = computed(() => triggerStatusPieOption(stats.value?.by_status || {}))

function applyQuery() {
  if (typeof route.query.schedule_id === 'string') scheduleId.value = route.query.schedule_id
  if (typeof route.query.service_id === 'string') serviceId.value = route.query.service_id
  if (typeof route.query.status === 'string') status.value = route.query.status
  if (typeof route.query.job_id === 'string') jobId.value = route.query.job_id
}

function writeQuery() {
  const query: Record<string, string> = {}
  if (serviceId.value) query.service_id = serviceId.value
  if (status.value) query.status = status.value
  const schedule = scheduleId.value.trim()
  if (schedule) query.schedule_id = schedule
  const job = jobId.value.trim()
  if (job) query.job_id = job
  const current = route.query
  const keys = ['service_id', 'status', 'schedule_id', 'job_id'] as const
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
        fire_from: range.value?.[0] || undefined,
        fire_to: range.value?.[1] || undefined,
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
    if (hydrating.value) return
    const currentJob = typeof route.query.job_id === 'string' ? route.query.job_id : ''
    const currentSchedule = typeof route.query.schedule_id === 'string' ? route.query.schedule_id : ''
    const currentService = typeof route.query.service_id === 'string' ? route.query.service_id : ''
    const currentStatus = typeof route.query.status === 'string' ? route.query.status : ''
    if (
      currentJob === jobId.value.trim() &&
      currentSchedule === scheduleId.value.trim() &&
      currentService === serviceId.value &&
      currentStatus === status.value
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
