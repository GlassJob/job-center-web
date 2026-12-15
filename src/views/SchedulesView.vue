<template>
  <div :class="embedded ? 'embed-board' : 'jc-page'">
    <PageHeader v-if="!embedded" title="调度" description="跨任务查看排班配置；新建与深改请进入任务详情的调度页。">
      <el-button :loading="loading" @click="reload">刷新</el-button>
    </PageHeader>

    <div class="analysis" :class="{ 'is-loading': statsLoading }">
      <button
        v-for="card in analysisCards"
        :key="card.key"
        type="button"
        class="analysis-card"
        :class="{ 'is-on': isCardActive(card), warn: card.warn && card.value > 0 }"
        @click="onAnalysisClick(card)"
      >
        <span class="analysis-label">{{ card.label }}</span>
        <span class="analysis-value">{{ card.value }}</span>
        <span v-if="card.hint" class="analysis-hint">{{ card.hint }}</span>
      </button>
    </div>

    <div class="charts-row">
      <div class="jc-card chart-card chart-fire">
        <div class="chart-head">
          <h3>下次触发分布</h3>
          <span class="jc-muted">每条已启用排班只看最近一次，点击柱子筛选下方列表</span>
        </div>
        <EChart :option="nextFireOption" height="240px" @chart-click="onNextFireClick" />
      </div>
      <div class="jc-card chart-card">
        <div class="chart-head">
          <h3>未来 24 小时</h3>
          <span class="jc-muted">待触发触点，点击查看该小时</span>
        </div>
        <EChart :option="densityOption" height="240px" @chart-click="onDensityClick" />
      </div>
    </div>

    <div class="jc-card chart-card heatmap-card">
      <div class="chart-head">
        <h3>触发时刻</h3>
        <div class="heat-switch">
          <el-radio-group v-model="heatMode" size="small">
            <el-radio-button value="future">未来 7 天</el-radio-button>
            <el-radio-button value="history">历史</el-radio-button>
          </el-radio-group>
          <el-select v-if="heatMode === 'history'" v-model="historyDays" size="small" style="width: 118px" @change="onHistoryDays">
            <el-option :value="7" label="近 7 天" />
            <el-option :value="30" label="近 30 天" />
            <el-option :value="90" label="近 90 天" />
            <el-option :value="180" label="近 180 天" />
          </el-select>
        </div>
      </div>
      <p class="heat-hint">{{ heatHint }}</p>
      <EChart :option="heatmapOption" height="320px" @chart-click="onHeatClick" />
    </div>

    <div class="jc-card table-card">
      <div class="jc-toolbar">
        <ServicePicker v-if="!fixedServiceId" v-model="serviceId" width="200px" @change="onServiceChange" />
        <JobPicker v-if="!fixedJobId" v-model="jobId" :service-id="serviceId" width="220px" @change="onFilter" />
        <el-select v-model="enabled" clearable placeholder="启用" style="width: 120px" @change="onEnabledSelect">
          <el-option label="已启用" value="true" />
          <el-option label="已停用" value="false" />
        </el-select>
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索排班名、编码或 Cron"
          style="width: 240px"
          @change="onFilter"
          @keyup.enter="onFilter"
        />
        <el-tag v-if="focus" closable type="warning" @close="clearFocus">{{ focusLabel }}</el-tag>
        <el-tag v-if="fireSlot" closable type="warning" @close="clearFireSlot">筛选：{{ heatFilterLabel }}</el-tag>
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
        <el-table-column label="排班" min-width="160">
          <template #default="{ row }">
            <div class="name">{{ row.name || '—' }}</div>
            <div class="jc-code">{{ row.code }}</div>
          </template>
        </el-table-column>
        <el-table-column label="Cron" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">
            <span class="jc-code">{{ row.cron_expression || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="时区" width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.timezone || '—' }}</template>
        </el-table-column>
        <el-table-column label="启用" width="90">
          <template #default="{ row }">
            <StatusTag :status="row.enabled ? 'ACTIVE' : 'DISABLED'" :label="row.enabled ? '启用' : '停用'" />
          </template>
        </el-table-column>
        <el-table-column label="下次触发" width="160">
          <template #default="{ row }">
            <TimeText :value="row.next_fire_at" />
          </template>
        </el-table-column>
        <el-table-column label="上次触发" width="160">
          <template #default="{ row }">
            <TimeText :value="row.last_fire_at" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.service_id && row.job_id"
              link
              type="primary"
              @click.stop="goDetail(row)"
            >
              详情
            </el-button>
            <el-button
              v-if="row.service_id && row.job_id && row.id"
              link
              type="primary"
              @click.stop="goTriggers(row)"
            >
              触点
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
import { schedulesApi } from '@/api'
import type { ScheduleStatsView, ScheduleView } from '@/api/types'
import EChart from '@/components/charts/EChart.vue'
import JobPicker from '@/components/JobPicker.vue'
import PageHeader from '@/components/PageHeader.vue'
import ServicePicker from '@/components/ServicePicker.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'
import { scheduleDensityOption, scheduleNextFireOption, scheduleRangeHeatOption } from '@/utils/charts'
import { toastError } from '@/utils/feedback'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const FOCUS_KEYS = ['missing_next_fire', 'next_24h', 'overdue', 'later', 'no_cron'] as const
type FocusKey = '' | (typeof FOCUS_KEYS)[number]

const NEXT_FIRE_KEYS = ['overdue', 'within_1h', 'within_24h', 'later', 'missing', 'no_cron'] as const

const FOCUS_LABELS: Record<Exclude<FocusKey, ''>, string> = {
  missing_next_fire: '筛选：无下次触发',
  next_24h: '筛选：未来 24h',
  overdue: '筛选：已过期',
  later: '筛选：24 小时后',
  no_cron: '筛选：无 Cron',
}
type AnalysisKey = 'total' | 'enabled' | 'disabled' | 'missing_next_fire' | 'next_24h'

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
const statsLoading = ref(false)
const list = ref<ScheduleView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const serviceId = ref(props.fixedServiceId)
const jobId = ref(props.fixedJobId)
const enabled = ref('')
const keyword = ref('')
const focus = ref<FocusKey>('')
const fireSlot = ref('')
const fireDate = ref('')
const heatMode = ref<'future' | 'history'>('future')
const historyDays = ref(30)
const hydrating = ref(true)
const stats = ref<ScheduleStatsView>({
  total: 0,
  enabled: 0,
  disabled: 0,
  missing_next_fire: 0,
  next_fire_within_24h: 0,
  next_fire_buckets: [],
  upcoming_hours: [],
  fire_heatmap: [],
})

const focusLabel = computed(() => (focus.value ? FOCUS_LABELS[focus.value] : ''))

const nextFireHighlight = computed(() => {
  if (focus.value === 'next_24h') return ['within_1h', 'within_24h']
  if (focus.value === 'missing_next_fire') return ['missing']
  if (focus.value === 'overdue' || focus.value === 'later' || focus.value === 'no_cron') return [focus.value]
  return []
})

const nextFireOption = computed(() => scheduleNextFireOption(stats.value.next_fire_buckets, nextFireHighlight.value))
const densityOption = computed(() => scheduleDensityOption(stats.value.upcoming_hours))
const heatCells = computed(() =>
  heatMode.value === 'history' ? stats.value.history_heatmap : stats.value.fire_heatmap,
)
const heatDays = computed(() =>
  heatMode.value === 'history' ? stats.value.history_heat_days : stats.value.fire_heat_days,
)
const heatGrain = computed<'minute' | 'hour'>(() => {
  if (heatMode.value === 'future') return 'minute'
  return stats.value.history_grain === 'minute' || historyDays.value <= 7 ? 'minute' : 'hour'
})
const heatHint = computed(() => {
  if (heatGrain.value === 'minute') {
    return heatMode.value === 'history'
      ? `过去 ${historyDays.value} 天已触发。横轴是每天的小时，纵轴是分钟。点击格子查看该分钟的触点`
      : '未来 7 天待触发。横轴是每天的小时，纵轴是分钟。点击格子筛选下方排班'
  }
  return `过去 ${historyDays.value} 天已触发。横轴是日期，纵轴是小时。点击格子查看该小时的触点`
})
const heatFilterLabel = computed(() => {
  const day = fireDate.value ? fireDate.value.slice(5) : ''
  return day ? `${day} ${fireSlot.value}` : fireSlot.value
})
const heatmapOption = computed(() => {
  const [hour, minute] = fireSlot.value.split(':').map((part) => Number(part))
  const selected =
    heatMode.value === 'future' && fireDate.value && Number.isInteger(hour) && Number.isInteger(minute)
      ? { date: fireDate.value, hour, minute }
      : undefined
  return scheduleRangeHeatOption(heatDays.value, heatCells.value, heatGrain.value, selected)
})

const analysisCards = computed(() => [
  { key: 'total' as const, label: '全部', value: stats.value.total, hint: '', warn: false },
  { key: 'enabled' as const, label: '已启用', value: stats.value.enabled, hint: '', warn: false },
  { key: 'disabled' as const, label: '已停用', value: stats.value.disabled, hint: '', warn: false },
  {
    key: 'missing_next_fire' as const,
    label: '无下次触发',
    value: stats.value.missing_next_fire,
    hint: '启用且有 Cron',
    warn: true,
  },
  {
    key: 'next_24h' as const,
    label: '未来 24h',
    value: stats.value.next_fire_within_24h,
    hint: '即将触发',
    warn: false,
  },
])

function isCardActive(card: { key: AnalysisKey }) {
  if (card.key === 'total') return !enabled.value && !focus.value && !fireSlot.value && !fireDate.value
  if (card.key === 'enabled') return enabled.value === 'true' && !focus.value
  if (card.key === 'disabled') return enabled.value === 'false' && !focus.value
  return focus.value === card.key
}

function applyQuery() {
  if (embedded.value) return
  if (typeof route.query.service_id === 'string') serviceId.value = route.query.service_id
  if (typeof route.query.job_id === 'string') jobId.value = route.query.job_id
  if (typeof route.query.enabled === 'string') enabled.value = route.query.enabled
  if (typeof route.query.keyword === 'string') keyword.value = route.query.keyword
  const focusQuery = route.query.focus
  if (typeof focusQuery === 'string' && (FOCUS_KEYS as readonly string[]).includes(focusQuery)) {
    focus.value = focusQuery as FocusKey
  }
  if (typeof route.query.fire_slot === 'string' && /^\d{1,2}:\d{1,2}$/.test(route.query.fire_slot)) {
    const [hour, minute] = route.query.fire_slot.split(':').map((part) => Number(part))
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      fireSlot.value = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    }
  }
  if (typeof route.query.fire_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.fire_date)) {
    fireDate.value = route.query.fire_date
  }
}

function writeQuery() {
  if (embedded.value) return
  const query: Record<string, string> = {}
  if (serviceId.value) query.service_id = serviceId.value
  if (jobId.value.trim()) query.job_id = jobId.value.trim()
  if (enabled.value) query.enabled = enabled.value
  const kw = keyword.value.trim()
  if (kw) query.keyword = kw
  if (focus.value) query.focus = focus.value
  if (fireSlot.value) query.fire_slot = fireSlot.value
  if (fireDate.value) query.fire_date = fireDate.value
  const current = route.query
  const keys = ['service_id', 'job_id', 'enabled', 'keyword', 'focus', 'fire_slot', 'fire_date'] as const
  const same = keys.every(
    (key) => (typeof current[key] === 'string' ? current[key] : '') === (query[key] || ''),
  )
  if (!same) void router.replace({ query })
}

function goDetail(row: ScheduleView) {
  if (!row.service_id || !row.job_id) return
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}?tab=schedules`)
}

function goTriggers(row: ScheduleView) {
  if (!row.service_id || !row.job_id || !row.id) return
  void router.push({
    path: '/triggers',
    query: {
      service_id: row.service_id,
      job_id: row.job_id,
      schedule_id: row.id,
    },
  })
}

function onFilter() {
  if (hydrating.value) return
  if (page.value !== 1) page.value = 1
  else void fetchAll()
}

function onEnabledSelect() {
  if (hydrating.value) return
  focus.value = ''
  clearHeatPick()
  onFilter()
}

function onServiceChange() {
  if (hydrating.value) return
  jobId.value = ''
  onFilter()
}

function clearFocus() {
  focus.value = ''
  onFilter()
}

function clearFireSlot() {
  fireSlot.value = ''
  fireDate.value = ''
  onFilter()
}

function clearHeatPick() {
  fireSlot.value = ''
  fireDate.value = ''
}

function onDensityClick(payload: { dataIndex: number }) {
  const point = stats.value.upcoming_hours?.[payload.dataIndex]
  if (!point) return
  const query: Record<string, string> = {
    fire_from: point.at,
    fire_to: point.end,
  }
  if (serviceId.value) query.service_id = serviceId.value
  const job = jobId.value.trim()
  if (job) query.job_id = job
  void router.push({ path: '/triggers', query })
}

function onNextFireClick(payload: { dataIndex: number }) {
  if (hydrating.value) return
  const bucket = NEXT_FIRE_KEYS[payload.dataIndex]
  if (!bucket) return
  const next: FocusKey =
    bucket === 'within_1h' || bucket === 'within_24h'
      ? 'next_24h'
      : bucket === 'missing'
        ? 'missing_next_fire'
        : bucket
  enabled.value = ''
  clearHeatPick()
  focus.value = focus.value === next ? '' : next
  onFilter()
}

function slotWindow(date: string, hour: number, minute: number | null) {
  const hh = String(hour).padStart(2, '0')
  const start = minute == null
    ? `${date}T${hh}:00:00+08:00`
    : `${date}T${hh}:${String(minute).padStart(2, '0')}:00+08:00`
  const from = new Date(start)
  const to = new Date(from.getTime() + (minute == null ? 60 : 1) * 60 * 1000)
  return { from: from.toISOString(), to: to.toISOString() }
}

function onHeatClick(payload: { value?: number[] }) {
  if (hydrating.value) return
  const value = payload.value
  if (!value || value.length < 3 || value[2] <= 0) return
  const days = heatDays.value || []
  const grain = heatGrain.value
  const x = value[0]
  const y = value[1]
  const date = grain === 'minute' ? days[Math.floor(x / 24)] : days[x]
  const hour = grain === 'minute' ? x % 24 : y
  const minute = grain === 'minute' ? y : null
  if (!date || hour < 0 || hour > 23 || (minute != null && (minute < 0 || minute > 59))) return
  if (heatMode.value === 'history') {
    const window = slotWindow(date, hour, minute)
    const query: Record<string, string> = {
      status: 'FIRED',
      fire_from: window.from,
      fire_to: window.to,
    }
    if (minute != null) query.fire_slot = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
    if (serviceId.value) query.service_id = serviceId.value
    const job = jobId.value.trim()
    if (job) query.job_id = job
    void router.push({ path: '/triggers', query })
    return
  }
  const slot = `${String(hour).padStart(2, '0')}:${String(minute ?? 0).padStart(2, '0')}`
  if (fireDate.value === date && fireSlot.value === slot) {
    clearHeatPick()
  } else {
    fireDate.value = date
    fireSlot.value = slot
    focus.value = ''
    enabled.value = ''
  }
  onFilter()
}

function onAnalysisClick(card: { key: AnalysisKey }) {
  if (hydrating.value) return
  if (card.key === 'total') {
    enabled.value = ''
    focus.value = ''
    clearHeatPick()
  } else if (card.key === 'enabled') {
    enabled.value = 'true'
    focus.value = ''
    clearHeatPick()
  } else if (card.key === 'disabled') {
    enabled.value = 'false'
    focus.value = ''
    clearHeatPick()
  } else if (card.key === 'missing_next_fire' || card.key === 'next_24h') {
    enabled.value = ''
    clearHeatPick()
    focus.value = focus.value === card.key ? '' : card.key
  }
  onFilter()
}

function onHistoryDays() {
  if (hydrating.value) return
  void fetchStats()
}

async function fetchStats() {
  statsLoading.value = true
  try {
    stats.value = await schedulesApi.statsGlobal({
      service_id: serviceId.value || undefined,
      job_id: jobId.value.trim() || undefined,
      history_days: String(historyDays.value),
    })
  } catch (err) {
    toastError(err, '加载调度分析失败')
  } finally {
    statsLoading.value = false
  }
}

async function fetchList() {
  loading.value = true
  writeQuery()
  try {
    const res = await schedulesApi.listGlobal({
      page: page.value,
      limit: limit.value,
      service_id: serviceId.value || undefined,
      job_id: jobId.value.trim() || undefined,
      enabled: enabled.value || undefined,
      keyword: keyword.value.trim() || undefined,
      focus: focus.value || undefined,
      fire_slot: fireSlot.value || undefined,
      fire_date: fireDate.value || undefined,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载调度列表失败')
  } finally {
    loading.value = false
  }
}

async function fetchAll() {
  await Promise.all([fetchList(), fetchStats()])
}

async function reload() {
  await fetchAll()
}

watch([page, limit], () => {
  if (!hydrating.value) void fetchList()
})

onMounted(async () => {
  applyQuery()
  hydrating.value = false
  await fetchAll()
})
</script>

<style scoped>
.analysis {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.analysis-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 14px 16px;
  border: 1px solid var(--jc-border);
  border-radius: var(--jc-radius);
  background: var(--jc-card);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.analysis-card:hover {
  border-color: color-mix(in srgb, var(--el-color-primary) 45%, var(--jc-border));
}

.analysis-card.is-on {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--el-color-primary) 35%, transparent);
}

.analysis-card.warn .analysis-value {
  color: var(--el-color-warning);
}

.analysis-label {
  font-size: 12px;
  color: var(--jc-text-muted);
}

.analysis-value {
  font-size: 22px;
  font-weight: 650;
  line-height: 1.2;
  color: var(--jc-text);
  font-variant-numeric: tabular-nums;
}

.analysis-hint {
  font-size: 11px;
  color: var(--jc-text-muted);
}

.table-card {
  padding: 0;
  overflow: hidden;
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

.charts-row {
  display: grid;
  grid-template-columns: 1fr 1.35fr;
  gap: 12px;
  margin-bottom: 12px;
}

.heatmap-card {
  margin-bottom: 12px;
}

.chart-card {
  padding: 10px 12px 8px;
}

.chart-fire {
  min-width: 0;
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

.heat-switch {
  display: flex;
  align-items: center;
  gap: 8px;
}

.heat-hint {
  margin: 0 4px 4px;
  font-size: 12px;
  color: var(--jc-text-muted);
}

@media (max-width: 1100px) {
  .analysis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .charts-row {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .analysis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
