<template>
  <div class="jc-page">
    <PageHeader title="运行概览" description="先看集群是否健康、有哪些调度即将触发，再进入任务做日常操作。">
      <DateTimeRangeFilter v-model="range" :clearable="false" @change="onRangeChange" />
      <el-button :type="autoRefresh ? 'primary' : 'default'" plain @click="autoRefresh = !autoRefresh">
        {{ autoRefresh ? '自动刷新中' : '自动刷新' }}
      </el-button>
      <el-button @click="reload()">刷新</el-button>
      <el-button type="primary" @click="$router.push('/jobs')">任务</el-button>
    </PageHeader>

    <el-alert
      v-if="!settings.hasCredentials"
      type="warning"
      show-icon
      :closable="false"
      title="尚未配置管理端凭证"
    >
      <span>健康检查无需签名，任务与实例数据需要 HMAC。</span>
      <el-button link type="primary" @click="$router.push('/settings')">去连接设置</el-button>
    </el-alert>

    <div class="stat-grid">
      <button class="stat jc-card" type="button" @click="$router.push('/services')">
        <span class="stat-icon tone-violet"><el-icon><OfficeBuilding /></el-icon></span>
        <span class="stat-body">
          <span class="stat-label">服务</span>
          <span class="stat-value">{{ dash(overview?.service_count) }}</span>
          <span class="stat-sub">已注册执行器 / 应用</span>
        </span>
      </button>
      <button class="stat jc-card" type="button" @click="$router.push('/jobs')">
        <span class="stat-icon tone-blue"><el-icon><List /></el-icon></span>
        <span class="stat-body">
          <span class="stat-label">任务</span>
          <span class="stat-value">{{ dash(overview?.job_count) }}</span>
          <span class="stat-sub">启用 {{ overview?.enabled_job_count ?? '—' }} 个</span>
        </span>
      </button>
      <button class="stat jc-card" type="button" @click="$router.push({ path: '/instances', query: { health: 'online' } })">
        <span class="stat-icon tone-green"><el-icon><Cpu /></el-icon></span>
        <span class="stat-body">
          <span class="stat-label">在线执行器</span>
          <span class="stat-value" :class="{ ok: (overview?.instance_counts.ONLINE || 0) > 0 }">
            {{ dash(overview?.instance_counts.ONLINE) }}
          </span>
          <span class="stat-sub">共 {{ instanceTotal }} 个执行器</span>
        </span>
      </button>
      <button class="stat jc-card" type="button" @click="$router.push({ path: '/instances', query: { health: 'unhealthy' } })">
        <span class="stat-icon" :class="unhealthyCount > 0 ? 'tone-red' : 'tone-muted'">
          <el-icon><WarningFilled /></el-icon>
        </span>
        <span class="stat-body">
          <span class="stat-label">异常执行器</span>
          <span class="stat-value" :class="{ bad: unhealthyCount > 0 }">
            {{ dash(unhealthyCount) }}
          </span>
          <span class="stat-sub">非在线的执行器</span>
        </span>
      </button>
    </div>

    <div class="metric-strip jc-card">
      <div class="metric">
        <div class="stat-label">今日调度</div>
        <div class="metric-value">{{ dash(overview?.execution_today.total) }}</div>
        <div class="stat-sub">今日创建的执行数</div>
      </div>
      <div class="metric">
        <div class="stat-label">今日成功 / 失败</div>
        <div class="metric-value">
          <span class="ok">{{ dash(overview?.execution_today.success) }}</span>
          <span class="slash">/</span>
          <span :class="{ bad: (overview?.execution_today.failed || 0) > 0 }">
            {{ dash(overview?.execution_today.failed) }}
          </span>
        </div>
        <div class="stat-sub">取消 {{ overview?.execution_today.canceled ?? '—' }}</div>
      </div>
      <div class="metric">
        <div class="stat-label">运行中</div>
        <div class="metric-value">{{ dash(overview?.execution_today.running) }}</div>
        <div class="stat-sub">排队 / 派发 / 执行中</div>
      </div>
      <div class="metric">
        <div class="stat-label">存活 / 就绪</div>
        <div class="metric-value" :class="tone(liveOk && readyOk)">{{ healthText }}</div>
        <div class="stat-sub">调度中心自身健康检查</div>
      </div>
    </div>

    <div class="charts-row">
      <div class="jc-card chart-card chart-trend">
        <div class="list-head">
          <h3>执行趋势</h3>
          <span class="stat-sub">按上海自然日 · 成功 / 失败堆叠</span>
        </div>
        <EChart :option="trendOption" height="280px" />
      </div>
      <div class="jc-card chart-card chart-pie">
        <div class="list-head">
          <h3>执行器状态</h3>
          <span class="stat-sub">当前实例分布</span>
        </div>
        <EChart :option="instancePieOption" height="280px" />
      </div>
    </div>

    <div class="jc-card list-card scheduler-card">
      <div class="list-head">
        <div>
          <h3>调度循环</h3>
          <div class="scheduler-meta">
            <template v-if="scheduler">
              {{ scheduler.enabled ? '已启用' : '未启用' }}
              <span v-if="scheduler.node_id" class="jc-code">{{ scheduler.node_id }}</span>
            </template>
            <template v-else-if="!loading">暂无数据</template>
            <template v-else>—</template>
          </div>
        </div>
        <div class="scheduler-actions">
          <el-button link type="primary" @click="$router.push('/triggers')">触发计划</el-button>
          <el-button link type="warning" :loading="regenLoading" @click="onRegenerateAll">全平台重生</el-button>
        </div>
      </div>
      <div class="loop-grid">
        <div
          v-for="item in loopItems"
          :key="item.key"
          class="loop-item"
          :class="`is-${phaseMeta(item.loop?.phase).tone}`"
        >
          <div class="loop-title">{{ item.label }}</div>
          <StatusTag
            :status="item.loop?.phase"
            :label="phaseMeta(item.loop?.phase).label"
            :tone="phaseMeta(item.loop?.phase).tone"
          />
          <div class="loop-detail">{{ item.loop?.detail || '—' }}</div>
          <div v-if="item.loop?.last_result" class="loop-result">{{ item.loop.last_result }}</div>
          <div class="loop-time">{{ formatTime(item.loop?.updated_at) }}</div>
        </div>
      </div>
    </div>

    <div class="split">
      <div class="jc-card list-card">
        <div class="list-head">
          <h3>即将触发</h3>
          <el-button link type="primary" @click="$router.push({ path: '/triggers', query: { status: 'PENDING' } })">
            全部计划
          </el-button>
        </div>
        <el-empty v-if="!loading && !(overview?.upcoming.length)" description="没有已启用且带下次触发时间的调度" />
        <el-table v-else :data="overview?.upcoming || []" @row-click="goUpcoming">
          <el-table-column label="任务" min-width="180">
            <template #default="{ row }">
              <div class="name">{{ row.job_name }}</div>
              <div class="jc-code">{{ row.job_code }}</div>
            </template>
          </el-table-column>
          <el-table-column label="服务" min-width="120">
            <template #default="{ row }">{{ row.service_name }}</template>
          </el-table-column>
          <el-table-column label="Cron" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.cron_expression || '—' }}</template>
          </el-table-column>
          <el-table-column label="下次触发" width="140">
            <template #default="{ row }"><TimeText :value="row.next_fire_at" /></template>
          </el-table-column>
        </el-table>
      </div>

      <div class="jc-card list-card">
        <div class="list-head">
          <h3>异常执行器</h3>
          <el-button link type="primary" @click="$router.push({ path: '/instances', query: { health: 'unhealthy' } })">全部执行器</el-button>
        </div>
        <el-empty v-if="!loading && !(overview?.unhealthy_instances || []).length" description="当前没有非在线执行器" />
        <el-table v-else :data="overview?.unhealthy_instances || []" @row-click="goInstance">
          <el-table-column label="执行器" min-width="140">
            <template #default="{ row }">{{ row.instance_key || row.id }}</template>
          </el-table-column>
          <el-table-column label="服务" min-width="110">
            <template #default="{ row }">{{ row.service_name }}</template>
          </el-table-column>
          <el-table-column label="状态" width="110">
            <template #default="{ row }"><StatusTag :status="row.status" /></template>
          </el-table-column>
        </el-table>
      </div>
    </div>

    <div class="jc-card list-card">
      <div class="list-head">
        <h3>最近失败</h3>
        <el-button link type="primary" @click="$router.push({ path: '/executions', query: { status: 'FAILED' } })">
          失败记录
        </el-button>
      </div>
      <el-empty v-if="!loading && !(overview?.recent_failed.length)" description="最近没有失败执行" />
      <el-table v-else :data="overview?.recent_failed || []" @row-click="goFailed">
        <el-table-column label="任务" min-width="180">
          <template #default="{ row }">
            <div class="name">{{ row.job_name || row.job_code }}</div>
            <div class="jc-code">{{ row.execution_id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="服务" min-width="120">
          <template #default="{ row }">{{ row.service_name || row.service_code }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="错误" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ row.error_code || row.error_message || '—' }}</template>
        </el-table-column>
        <el-table-column label="结束时间" width="120">
          <template #default="{ row }"><TimeText :value="row.finished_at" /></template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Cpu, List, OfficeBuilding, WarningFilled } from '@element-plus/icons-vue'
import { healthApi, overviewApi, schedulerApi } from '@/api'
import type { Overview, OverviewFailedItem, OverviewUnhealthyInstance, OverviewUpcomingItem } from '@/api/types'
import { useSettingsStore } from '@/stores/settings'
import { toastError } from '@/utils/feedback'
import { executionTrendOption, instanceStatusPieOption } from '@/utils/charts'
import { schedulerPhaseMeta } from '@/utils/status'
import { formatTime, rangeLastDays } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import EChart from '@/components/charts/EChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'

const settings = useSettingsStore()
const router = useRouter()
const liveOk = ref<boolean | null>(null)
const readyOk = ref<boolean | null>(null)
const overview = ref<Overview | null>(null)
const scheduler = computed(() => overview.value?.scheduler)
const loading = ref(false)
const regenLoading = ref(false)
const autoRefresh = ref(true)
const range = ref<[string, string] | null>(rangeLastDays(7))
let refreshTimer: number | undefined

const emptyCounts = { REGISTERING: 0, ONLINE: 0, SUSPECT: 0, OFFLINE: 0, DRAINING: 0 }

const trendOption = computed(() => executionTrendOption(overview.value?.execution_days || []))
const instancePieOption = computed(() =>
  instanceStatusPieOption(overview.value?.instance_counts || emptyCounts),
)

function onRangeChange() {
  void reload()
}

const loopItems = computed(() => {
  const s = scheduler.value
  return [
    { key: 'claim', label: 'Claim', loop: s?.claim },
    { key: 'generate', label: 'Generate', loop: s?.generate },
    { key: 'queued', label: 'Queued', loop: s?.queued },
  ]
})

function phaseMeta(phase?: string | null) {
  return schedulerPhaseMeta(phase)
}

const healthText = computed(() => {
  if (liveOk.value == null) return '—'
  if (liveOk.value && readyOk.value) return 'OK'
  if (liveOk.value) return '未就绪'
  return '失败'
})

const instanceTotal = computed(() => {
  const c = overview.value?.instance_counts
  if (!c) return '—'
  return c.REGISTERING + c.ONLINE + c.SUSPECT + c.OFFLINE + c.DRAINING
})

const unhealthyCount = computed(() => {
  const c = overview.value?.instance_counts
  if (!c) return 0
  return c.REGISTERING + c.SUSPECT + c.OFFLINE + c.DRAINING
})

function dash(n: number | undefined | null) {
  if (loading.value && overview.value == null) return '—'
  if (n == null) return '—'
  return String(n)
}

function tone(ok: boolean | null): string {
  if (ok == null) return ''
  return ok ? 'ok' : 'bad'
}

function goUpcoming(row: OverviewUpcomingItem) {
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}`)
}

function goInstance(row: OverviewUnhealthyInstance) {
  void router.push(`/services/${row.service_id}/instances/${row.id}`)
}

function goFailed(row: OverviewFailedItem) {
  void router.push(`/services/${row.service_id}/jobs/${row.job_id}/executions/${row.execution_id}`)
}

async function onRegenerateAll() {
  try {
    await ElMessageBox.confirm(
      '将对全部已启用且带 Cron 的排班执行先删再插。',
      '全平台重生',
      { type: 'warning', confirmButtonText: '重生', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  regenLoading.value = true
  try {
    const out = await schedulerApi.regenerateAll()
    ElMessage.success(`重生完成：成功 ${out.succeeded}/${out.total}` + (out.failed ? `，失败 ${out.failed}` : ''))
    await reload()
  } catch (err) {
    toastError(err, '全平台重生失败')
  } finally {
    regenLoading.value = false
  }
}

async function reload(silent = false) {
  if (!silent) loading.value = true
  try {
    liveOk.value = (await healthApi.live()).status === 'ok'
  } catch {
    liveOk.value = false
  }
  try {
    readyOk.value = (await healthApi.ready()).status === 'ok'
  } catch {
    readyOk.value = false
  }
  if (settings.hasCredentials) {
    try {
      overview.value = await overviewApi.get({
        from: range.value?.[0],
        to: range.value?.[1],
      })
    } catch (err) {
      if (!silent) toastError(err, '加载概览失败')
    }
  }
  if (!silent) loading.value = false
}

function stopAutoRefresh() {
  if (refreshTimer) window.clearInterval(refreshTimer)
  refreshTimer = undefined
}

watch(autoRefresh, (on) => {
  stopAutoRefresh()
  if (!on) return
  refreshTimer = window.setInterval(() => {
    void reload(true)
  }, 20000)
}, { immediate: true })

onMounted(() => {
  void reload()
})

onUnmounted(() => {
  stopAutoRefresh()
})
</script>

<style scoped>
.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
@media (max-width: 1100px) {
  .stat-grid,
  .metric-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.stat {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  width: 100%;
  padding: 16px 16px 15px;
  text-align: left;
  border: 1px solid var(--jc-border);
  background: #fff;
  cursor: pointer;
  appearance: none;
  color: inherit;
  font: inherit;
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}
.stat:hover {
  transform: translateY(-2px);
  border-color: var(--jc-primary-mid);
  box-shadow: var(--jc-shadow-md);
}
.stat-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 18px;
}
.tone-violet { background: #f1edfd; color: #7147e8; }
.tone-blue { background: #e8f0fe; color: #1d4ed8; }
.tone-green { background: #def7ec; color: #046c4e; }
.tone-red { background: #fde8e8; color: #9b1c1c; }
.tone-muted { background: #f3f4f6; color: #6b7280; }
.stat-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.stat-label {
  color: var(--jc-text-muted);
  font-size: 12px;
  font-weight: 600;
}
.stat-value,
.metric-value {
  margin-top: 2px;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
}
.metric-value { font-size: 22px; }
.stat-value.ok,
.metric-value.ok,
.ok { color: var(--jc-success); }
.stat-value.bad,
.metric-value.bad,
.bad { color: var(--jc-danger); }
.slash {
  margin: 0 4px;
  color: var(--jc-text-muted);
  font-weight: 500;
}
.stat-sub {
  margin-top: 4px;
  color: var(--jc-text-secondary);
  font-size: 12px;
}
.charts-row {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 14px;
}
@media (max-width: 1100px) {
  .charts-row { grid-template-columns: 1fr; }
}
.chart-card { padding: 8px 10px 12px; }
.chart-card .list-head { margin-bottom: 0; }
.chart-card .stat-sub { margin-top: 0; }
.metric-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 4px 6px;
}
.metric {
  padding: 12px 16px 14px;
}
.metric + .metric {
  border-left: 1px solid var(--jc-border);
}
@media (max-width: 1100px) {
  .metric:nth-child(3) { border-left: 0; }
  .metric:nth-child(odd) { border-left: 0; }
  .metric:nth-child(n + 3) { border-top: 1px solid var(--jc-border); }
}
.split {
  display: grid;
  grid-template-columns: 1.3fr 0.9fr;
  gap: 14px;
}
@media (max-width: 1100px) {
  .split { grid-template-columns: 1fr; }
}
.list-card { padding: 8px 8px 10px; }
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  padding: 8px 10px 6px;
}
.list-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
.scheduler-actions { display: flex; gap: 4px; align-items: center; }
.scheduler-card .list-head { padding-bottom: 10px; }
.scheduler-meta {
  margin-top: 4px;
  color: var(--jc-text-secondary);
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.loop-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 0 8px 8px;
}
@media (max-width: 900px) {
  .loop-grid { grid-template-columns: 1fr; }
}
.loop-item {
  position: relative;
  padding: 14px 14px 12px 16px;
  border: 1px solid var(--jc-border);
  border-radius: 12px;
  background: #fafafc;
  overflow: hidden;
}
.loop-item::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: #d1d5db;
}
.loop-item.is-success::before { background: var(--jc-success); }
.loop-item.is-warning::before { background: var(--jc-warning); }
.loop-item.is-danger::before { background: var(--jc-danger); }
.loop-item.is-primary::before { background: var(--jc-primary); }
.loop-item.is-info::before { background: var(--jc-info); }
.loop-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
}
.loop-detail,
.loop-result,
.loop-time {
  margin-top: 6px;
  font-size: 12px;
  color: var(--jc-text-secondary);
  word-break: break-word;
}
.loop-result { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.name { font-weight: 600; }
</style>
