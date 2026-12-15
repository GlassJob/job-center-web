<template>
  <div :class="embedded ? 'embed-board' : 'jc-page'">
    <PageHeader v-if="!embedded" title="执行日志" description="按入库时间查看各次执行上报的日志。图表和列表使用同一筛选。点一行进入该次执行。">
      <el-button :loading="loading" @click="reload">刷新</el-button>
    </PageHeader>

    <div class="charts-row">
      <div class="jc-card chart-card chart-trend">
        <div class="chart-head">
          <h3>日志趋势</h3>
          <span class="jc-muted">{{ stats?.granularity === 'hour' ? '按小时' : '按天' }}</span>
        </div>
        <EChart :option="trendOption" height="240px" />
      </div>
      <div class="jc-card chart-card">
        <div class="chart-head">
          <h3>级别占比</h3>
        </div>
        <EChart :option="levelOption" height="240px" />
      </div>
    </div>

    <div class="jc-card table-card">
      <div class="jc-chips quick">
        <button
          v-for="item in levels"
          :key="item.value || 'both'"
          type="button"
          class="jc-chip"
          :class="{ 'is-on': level === item.value }"
          @click="setLevel(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
      <div class="jc-toolbar">
        <ServicePicker v-if="!fixedServiceId" v-model="serviceId" width="200px" @change="onServiceChange" />
        <JobPicker v-if="!fixedJobId" v-model="jobId" :service-id="serviceId" width="220px" @change="onFilter" />
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索日志正文"
          style="width: 220px"
          @keyup.enter="onFilter"
          @clear="onFilter"
        />
        <DateTimeRangeFilter v-model="range" :clearable="false" @change="onFilter" />
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goDetail">
        <el-table-column v-if="!fixedServiceId" label="服务" min-width="120">
          <template #default="{ row }">{{ row.service_name || row.service_code || '—' }}</template>
        </el-table-column>
        <el-table-column v-if="!fixedJobId" label="任务" min-width="160">
          <template #default="{ row }">
            <div class="name">{{ row.job_name || row.job_code || '—' }}</div>
            <div class="jc-code">{{ row.job_code }}</div>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="180">
          <template #default="{ row }">
            <TimeText :value="row.logged_at" />
          </template>
        </el-table-column>
        <el-table-column label="级别" width="90">
          <template #default="{ row }">
            <el-tag :type="levelTag(row.level)" effect="plain">{{ levelText(row.level) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="日志" min-width="280" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="message">{{ row.message }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="goDetail(row)">执行</el-button>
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
import { executionLogsApi } from '@/api'
import type { ExecutionLogHit, ExecutionLogStats } from '@/api/types'
import { toastError } from '@/utils/feedback'
import { logLevelPieOption, logTrendOption } from '@/utils/charts'
import { rangeLastDays } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import EChart from '@/components/charts/EChart.vue'
import TimeText from '@/components/TimeText.vue'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import ServicePicker from '@/components/ServicePicker.vue'
import JobPicker from '@/components/JobPicker.vue'

const levels = [
  { value: '', label: '全部' },
  { value: 'ERROR', label: '错误' },
  { value: 'WARN', label: '警告' },
  { value: 'INFO', label: '信息' },
  { value: 'DEBUG', label: '调试' },
]

const levelNames: Record<string, string> = {
  ERROR: '错误',
  WARN: '警告',
  INFO: '信息',
  DEBUG: '调试',
}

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
const loading = ref(false)
const list = ref<ExecutionLogHit[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const serviceId = ref(props.fixedServiceId)
const jobId = ref(props.fixedJobId)
const keyword = ref('')
const level = ref('')
const range = ref<[string, string] | null>(rangeLastDays(1))
const stats = ref<ExecutionLogStats | null>(null)
const hydrating = ref(true)

const trendOption = computed(() => logTrendOption(stats.value?.buckets))
const levelOption = computed(() => logLevelPieOption(stats.value?.by_level))

function levelText(value: string) {
  return levelNames[value] || value
}

function levelTag(value: string): 'danger' | 'warning' | 'primary' | 'info' {
  if (value === 'ERROR') return 'danger'
  if (value === 'WARN') return 'warning'
  if (value === 'INFO') return 'primary'
  return 'info'
}

function applyQuery() {
  if (embedded.value) return
  if (typeof route.query.service_id === 'string') serviceId.value = route.query.service_id
  if (typeof route.query.job_id === 'string') jobId.value = route.query.job_id
  if (typeof route.query.keyword === 'string') keyword.value = route.query.keyword
  if (route.query.level === 'ERROR' || route.query.level === 'WARN' || route.query.level === 'INFO' || route.query.level === 'DEBUG') {
    level.value = route.query.level
  }
  if (typeof route.query.from === 'string' && typeof route.query.to === 'string') {
    const from = new Date(route.query.from)
    const to = new Date(route.query.to)
    if (!Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime()) && to > from) {
      range.value = [route.query.from, route.query.to]
    }
  }
}

function writeQuery() {
  if (embedded.value) return
  const query: Record<string, string> = {}
  if (serviceId.value) query.service_id = serviceId.value
  if (jobId.value.trim()) query.job_id = jobId.value.trim()
  const kw = keyword.value.trim()
  if (kw) query.keyword = kw
  if (level.value) query.level = level.value
  if (range.value) {
    query.from = range.value[0]
    query.to = range.value[1]
  }
  const current = route.query
  const keys = ['service_id', 'job_id', 'keyword', 'level', 'from', 'to'] as const
  const same = keys.every((key) => (typeof current[key] === 'string' ? current[key] : '') === (query[key] || ''))
  if (!same) void router.replace({ query })
}

function goDetail(row: ExecutionLogHit) {
  if (!row.service_id || !row.job_id || !row.execution_id) return
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}/executions/${row.execution_id}`)
}

function onFilter() {
  if (hydrating.value) return
  void fetchStats()
  if (page.value !== 1) page.value = 1
  else void fetchList()
}

function onServiceChange() {
  if (hydrating.value) return
  jobId.value = ''
  onFilter()
}

function setLevel(value: string) {
  level.value = value
  onFilter()
}

async function fetchList() {
  if (!range.value) return
  loading.value = true
  writeQuery()
  try {
    const res = await executionLogsApi.search({
      from: range.value[0],
      to: range.value[1],
      level: level.value || undefined,
      service_id: serviceId.value || undefined,
      job_id: jobId.value.trim() || undefined,
      keyword: keyword.value.trim() || undefined,
      page: page.value,
      limit: limit.value,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载执行日志失败')
  } finally {
    loading.value = false
  }
}

async function fetchStats() {
  if (!range.value) return
  try {
    stats.value = await executionLogsApi.stats({
      from: range.value[0],
      to: range.value[1],
      level: level.value || undefined,
      service_id: serviceId.value || undefined,
      job_id: jobId.value.trim() || undefined,
      keyword: keyword.value.trim() || undefined,
    })
  } catch (err) {
    toastError(err, '加载日志分析失败')
    stats.value = null
  }
}

async function reload() {
  await Promise.all([fetchList(), fetchStats()])
}

watch([page, limit], () => {
  if (!hydrating.value) void fetchList()
})

onMounted(async () => {
  applyQuery()
  hydrating.value = false
  await Promise.all([fetchList(), fetchStats()])
})
</script>

<style scoped>
.charts-row {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 12px;
  margin-bottom: 12px;
}

.chart-card {
  padding: 10px 12px 8px;
}

.chart-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 2px;
  padding: 0 4px;
}

.chart-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.table-card {
  padding: 0;
  overflow: hidden;
}

.quick {
  padding: 12px 16px 0;
}

.jc-toolbar {
  padding: 12px 16px;
}

.pager {
  display: flex;
  justify-content: flex-end;
  padding: 12px 16px 16px;
}

.name {
  font-weight: 500;
  color: var(--jc-text);
}

.message {
  white-space: pre-wrap;
}

@media (max-width: 1100px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}
</style>
