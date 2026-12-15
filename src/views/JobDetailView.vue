<template>
  <div class="jc-page" v-loading="loading">
    <template v-if="job">
      <EntityHeader
        :name="job.name"
        :code="job.code"
        :status="job.status"
        :description="job.description"
        :icon="List"
        tile-color="#2E7DE9"
      >
        <template #tags>
          <StatusTag :status="job.enabled ? 'ACTIVE' : 'DISABLED'" :label="job.enabled ? '已启用' : '未启用'" />
        </template>
        <el-button type="primary" @click="triggerVisible = true">执行一次</el-button>
        <el-button @click="toggleEnabled">{{ job.enabled ? '停用任务' : '启用任务' }}</el-button>
        <el-button @click="openEdit">编辑</el-button>
        <el-button type="danger" plain @click="onDelete">删除</el-button>
      </EntityHeader>

      <el-tabs v-model="tab" class="entity-tabs">
        <el-tab-pane label="概览" name="overview">
          <div class="overview">
            <section class="basics">
              <h3 class="jc-section-title section-title">
                <el-icon><Document /></el-icon>
                基本信息
              </h3>
              <div class="traits">
                <div v-for="item in traits" :key="item.label" class="trait" :class="{ unset: item.unset }">
                  <span class="trait-label">
                    <el-icon><component :is="item.icon" /></el-icon>
                    {{ item.label }}
                  </span>
                  <span class="trait-value">{{ item.value }}</span>
                </div>
              </div>
              <dl class="registry">
                <dt>目录</dt>
                <dd>{{ job.directory_path || '未归类' }}</dd>
                <dt>所属服务</dt>
                <dd>
                  <router-link :to="`/services/${job.service_id}`">{{ job.service_name || job.service_code || '服务' }}</router-link>
                  <div v-if="job.service_code" class="jc-code">{{ job.service_code }}</div>
                </dd>
                <dt>处理器</dt>
                <dd>
                  <span class="jc-code">{{ job.handler || '—' }}</span>
                  <span v-if="job.handler_version" class="jc-code"> @{{ job.handler_version }}</span>
                  <span v-if="job.language" class="jc-muted"> · {{ job.language }}</span>
                </dd>
                <dt>注册状态</dt>
                <dd><StatusTag :status="job.status" :label="jobStatusLabel(job.status)" /></dd>
                <dt>元数据版本</dt>
                <dd>{{ job.metadata_version }}</dd>
                <dt>任务 ID</dt>
                <dd class="span">
                  <span class="jc-code">{{ job.id }}</span>
                  <el-button link type="primary" size="small" @click="copyText(job.id)">复制</el-button>
                </dd>
                <dt>首次注册</dt>
                <dd>{{ formatTimeTzLabel(job.first_registered_at) }}</dd>
                <dt>最近注册</dt>
                <dd>{{ formatTimeTzLabel(job.last_registered_at) }}</dd>
                <dt>创建时间</dt>
                <dd>{{ formatTimeTzLabel(job.created_at) }}</dd>
                <dt>更新时间</dt>
                <dd>{{ formatTimeTzLabel(job.updated_at) }}</dd>
              </dl>
            </section>

            <el-row :gutter="20" class="section">
              <el-col :xs="24" :md="12">
                <div class="jc-card info fill">
                  <JobCronPolicy :job="job" @updated="load" />
                </div>
              </el-col>
              <el-col :xs="24" :md="12">
                <div class="jc-card info fill">
                  <h3 class="jc-section-title section-title">
                    <el-icon><AlarmClock /></el-icon>
                    调度摘要
                  </h3>
                  <el-empty v-if="!(job.schedules || []).length" description="还没有调度" :image-size="64" />
                  <div v-else class="sched-list">
                    <div v-for="item in job.schedules" :key="item.id" class="sched">
                      <div class="sched-top">
                        <strong>{{ item.name }}</strong>
                        <StatusTag :status="item.enabled ? 'ACTIVE' : 'DISABLED'" :label="item.enabled ? '运行中' : '已停用'" />
                      </div>
                      <div class="jc-code">{{ item.cron_expression || '手动 / API' }}</div>
                      <div class="jc-muted">时区：{{ item.timezone || 'Asia/Shanghai' }}</div>
                      <div class="jc-muted">超时：{{ timeoutText(item.timeout_seconds) }}</div>
                      <div class="jc-muted">错过：{{ enumLabel(item.misfire_policy || 'SKIP', MISFIRE_POLICY_LABELS) }} · 重试 {{ item.max_retries ?? 0 }} 次</div>
                      <div class="jc-muted">并发：{{ enumLabel(item.concurrency_policy || 'FORBID', CONCURRENCY_POLICY_LABELS) }}</div>
                      <div class="jc-muted">下次：{{ formatTime(item.next_fire_at) }}</div>
                      <div class="jc-muted">上次：{{ formatTime(item.last_fire_at) }}</div>
                    </div>
                  </div>
                  <el-button class="sched-action" @click="tab = 'schedules'">管理调度</el-button>
                </div>
              </el-col>
            </el-row>

            <div class="jc-card info section trend-card">
              <div class="card-head">
                <h3 class="jc-section-title section-title">
                  <el-icon><TrendCharts /></el-icon>
                  近 7 天执行
                </h3>
                <el-button link type="primary" @click="tab = 'executions'">查看详情</el-button>
              </div>
              <EChart :option="miniTrendOption" height="180px" />
            </div>

            <el-row :gutter="20" class="section">
              <el-col :xs="24" :md="12">
                <div class="jc-card info recent fill">
                  <div class="card-head">
                    <h3 class="jc-section-title section-title">
                      <el-icon><VideoPlay /></el-icon>
                      最近执行
                    </h3>
                    <el-button link type="primary" @click="tab = 'executions'">全部</el-button>
                  </div>
                  <el-empty v-if="!(job.recent_executions || []).length" description="还没有执行记录" :image-size="64" />
                  <button
                    v-for="item in job.recent_executions || []"
                    :key="item.id"
                    type="button"
                    class="recent-row"
                    @click="goExecution(item.id)"
                  >
                    <el-row align="middle" :gutter="12">
                      <el-col :span="6"><StatusTag :status="item.status" /></el-col>
                      <el-col :span="8">
                        <TimeText class="recent-time" :value="item.finished_at || item.started_at || item.created_at" />
                      </el-col>
                      <el-col :span="10">
                        <span class="recent-note">{{ item.error_message || item.result_summary || enumLabel(item.trigger_type, TRIGGER_TYPE_LABELS) }}</span>
                      </el-col>
                    </el-row>
                  </button>
                </div>
              </el-col>
              <el-col :xs="24" :md="12">
                <div class="jc-card info schema fill">
                  <h3 class="jc-section-title section-title">
                    <el-icon><SetUp /></el-icon>
                    参数结构
                  </h3>
                  <pre class="json-pre">{{ prettyJson(job.params_schema) || '暂无' }}</pre>
                </div>
              </el-col>
            </el-row>
          </div>
        </el-tab-pane>
        <el-tab-pane label="调度" name="schedules">
          <JobSchedulesPanel
            v-if="tab === 'schedules'"
            :service-id="serviceId"
            :job-id="job.id"
            :job="job"
            :params-schema="job.params_schema"
            @updated="load"
          />
        </el-tab-pane>
        <el-tab-pane label="触发计划" name="triggers">
          <TriggersView
            v-if="tab === 'triggers'"
            :fixed-service-id="serviceId"
            :fixed-job-id="job.id"
          />
        </el-tab-pane>
        <el-tab-pane label="执行" name="executions">
          <ExecutionsView
            v-if="tab === 'executions'"
            ref="executionsPanel"
            :fixed-service-id="serviceId"
            :fixed-job-id="job.id"
          />
        </el-tab-pane>
        <el-tab-pane label="执行日志" name="logs">
          <ErrorLogsView
            v-if="tab === 'logs'"
            :fixed-service-id="serviceId"
            :fixed-job-id="job.id"
          />
        </el-tab-pane>
        <el-tab-pane label="游标/状态" name="states">
          <JobStatesPanel v-if="tab === 'states'" :service-id="serviceId" :job-id="job.id" />
        </el-tab-pane>
      </el-tabs>
    </template>

    <el-dialog v-model="editVisible" title="编辑任务" width="560px">
      <el-form label-width="120px">
        <el-form-item label="名称">
          <el-input v-model="editForm.name" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="editForm.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="editForm.enabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveEdit">保存</el-button>
      </template>
    </el-dialog>

    <TriggerJobDialog
      v-model="triggerVisible"
      :service-id="serviceId"
      :job-id="jobId"
      :job-name="job?.name"
      :service-name="job?.service_name || job?.service_code"
      :params-schema="job?.params_schema"
      @triggered="onTriggered"
    />
  </div>
</template>

<script setup lang="ts">
import { executionsApi, jobsApi } from '@/api'
import type { ExecutionStatsView, JobView } from '@/api/types'
import EChart from '@/components/charts/EChart.vue'
import EntityHeader from '@/components/EntityHeader.vue'
import JobCronPolicy from '@/components/JobCronPolicy.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'
import TriggerJobDialog from '@/components/TriggerJobDialog.vue'
import { useCrumbsStore } from '@/stores/crumbs'
import { executionTrendOption } from '@/utils/charts'
import { confirmDelete, confirmDisable, confirmViewExecution, toastError } from '@/utils/feedback'
import { prettyJson } from '@/utils/json'
import { CONCURRENCY_POLICY_LABELS, MISFIRE_POLICY_LABELS, TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
import { formatTime, formatTimeTzLabel, rangeLastDays } from '@/utils/time'
import ExecutionsView from '@/views/ExecutionsView.vue'
import TriggersView from '@/views/TriggersView.vue'
import ErrorLogsView from '@/views/ErrorLogsView.vue'
import JobSchedulesPanel from '@/views/panels/JobSchedulesPanel.vue'
import JobStatesPanel from '@/views/panels/JobStatesPanel.vue'
import {
    AlarmClock,
    CircleClose,
    Collection,
    Document,
    List,
    RefreshRight,
    SetUp,
    Timer,
    TrendCharts,
    VideoPlay,
} from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
const crumbs = useCrumbsStore()
const loading = ref(false)
const saving = ref(false)
const job = ref<JobView | null>(null)
const tab = ref((route.query.tab as string) || 'overview')
const editVisible = ref(false)
const triggerVisible = ref(false)
const executionsPanel = ref<{ reload: () => Promise<void> } | null>(null)
const execStats = ref<ExecutionStatsView | null>(null)
const editForm = reactive({
  name: '',
  description: '',
  enabled: true,
})

const traits = computed(() => {
  const current = job.value
  if (!current) return []
  return [
    { label: '数据范围', icon: Collection, value: scopeText(current.data_scope), unset: !current.data_scope },
    { label: '补偿', icon: RefreshRight, value: compensationText(current.compensation), unset: !current.compensation },
    { label: '超时', icon: Timer, value: timeoutText(current.default_timeout_seconds), unset: false },
    { label: '取消', icon: CircleClose, value: current.supports_cancel ? '可取消' : '不可取消', unset: false },
  ]
})

const miniTrendOption = computed(() =>
  executionTrendOption(execStats.value?.days || [], { compact: true }),
)

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.warning('复制失败')
  }
}

function scopeText(scope?: string) {
  switch (scope) {
    case 'full':
      return '全量'
    case 'incremental':
      return '增量'
    case 'mixed':
      return '全量+增量'
    default:
      return '未声明'
  }
}

function compensationText(value?: string) {
  switch (value) {
    case 'builtin':
      return '自带补偿'
    case 'none':
      return '不补偿'
    default:
      return '未声明'
  }
}

function timeoutText(seconds?: number) {
  if (!seconds) return '不超时'
  return `${seconds} 秒`
}

function jobStatusLabel(status: string) {
  switch (status) {
    case 'ACTIVE':
      return '已注册'
    case 'ORPHANED':
      return '失联'
    case 'DISABLED':
      return '已停用'
    default:
      return status || '—'
  }
}

const serviceId = computed(() => route.params.serviceId as string)
const jobId = computed(() => route.params.jobId as string)

async function loadExecStats() {
  const [from, to] = rangeLastDays(7)
  try {
    execStats.value = await executionsApi.stats({
      from,
      to,
      job_id: jobId.value,
    })
  } catch (err) {
    toastError(err, '加载执行趋势失败')
    execStats.value = null
  }
}

async function load() {
  loading.value = true
  try {
    job.value = await jobsApi.get(serviceId.value, jobId.value)
    crumbs.setServiceTitle(job.value.service_name || job.value.service_code || '服务')
    crumbs.setJobTitle(job.value.name || job.value.code)
    if (tab.value === 'overview') await loadExecStats()
  } catch (err) {
    toastError(err, '加载任务失败')
  } finally {
    loading.value = false
  }
}

function goExecution(executionId: string) {
  void router.push(`/services/${serviceId.value}/jobs/${jobId.value}/executions/${executionId}`)
}

async function onTriggered(payload: { executionId: string; replay: boolean }) {
  // 先刷新列表，再询问是否跳转（确认框在父页面，不受触发弹窗销毁影响）
  await load()
  if (tab.value === 'executions') {
    await executionsPanel.value?.reload()
  }
  if (await confirmViewExecution(payload.replay)) {
    goExecution(payload.executionId)
  }
}

function openEdit() {
  if (!job.value) return
  editForm.name = job.value.name
  editForm.description = job.value.description || ''
  editForm.enabled = job.value.enabled
  editVisible.value = true
}

async function saveEdit() {
  if (!job.value) return
  if (job.value.enabled && !editForm.enabled) {
    const ok = await confirmDisable('job', job.value.name)
    if (!ok) return
  }
  saving.value = true
  try {
    await jobsApi.patch(serviceId.value, jobId.value, { ...editForm })
    ElMessage.success('已更新')
    editVisible.value = false
    await load()
  } catch (err) {
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function toggleEnabled() {
  if (!job.value) return
  const next = !job.value.enabled
  if (!next) {
    const ok = await confirmDisable('job', job.value.name)
    if (!ok) return
  }
  try {
    await jobsApi.patch(serviceId.value, jobId.value, { enabled: next })
    ElMessage.success(next ? '已启用' : '已停用')
    await load()
  } catch (err) {
    toastError(err, '更新失败')
  }
}

async function onDelete() {
  if (!job.value) return
  const mode = await confirmDelete(job.value.name, true, '在线执行器仍注册了该任务时无法删除。历史执行会保留。')
  if (!mode) return
  try {
    await jobsApi.remove(serviceId.value, job.value.id, mode === 'hard')
    ElMessage.success(mode === 'hard' ? '已永久删除' : '已停用')
    if (mode === 'hard') await router.push(`/services/${serviceId.value}?tab=jobs`)
    else await load()
  } catch (err) {
    toastError(err, '删除失败')
  }
}

watch(tab, (value) => {
  void router.replace({ query: { ...route.query, tab: value } })
  if (value === 'overview' && job.value) void loadExecStats()
})

watch(
  () => route.params.jobId,
  () => {
    void load()
  },
)

onMounted(() => {
  void load()
})
</script>

<style scoped>
.entity-tabs {
  background: #fff;
  border: 1px solid var(--jc-border);
  border-radius: 12px;
  padding: 0 16px 16px;
  box-shadow: var(--jc-shadow);
}
.overview {
  padding-top: 8px;
}
.section {
  margin-top: 20px;
}
.trend-card {
  padding: 14px 16px 10px;
}
.trend-card .card-head {
  margin-bottom: 4px;
}
.section :deep(.el-col) {
  display: flex;
}
.section-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.section-title .el-icon {
  color: var(--jc-primary);
  font-size: 16px;
}
.traits {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.trait {
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--jc-border);
  border-radius: 12px;
  background: #f8f9fc;
}
.trait-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
  color: var(--jc-text-muted);
  font-size: 12px;
  line-height: 1.4;
}
.trait-label .el-icon {
  font-size: 14px;
  color: var(--jc-primary);
}
.trait-value {
  display: block;
  color: var(--jc-text);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}
.trait.unset .trait-value {
  color: var(--jc-text-muted);
  font-weight: 500;
}
.registry {
  display: grid;
  grid-template-columns: 88px minmax(0, 1.3fr) 88px minmax(0, 1fr);
  gap: 12px 20px;
  margin: 18px 0 0;
  padding-top: 18px;
  border-top: 1px solid var(--jc-border);
}
.registry dt {
  color: var(--jc-text-muted);
  font-size: 13px;
  line-height: 22px;
}
.registry dd {
  margin: 0;
  min-width: 0;
  line-height: 22px;
  overflow-wrap: anywhere;
}
.registry dd.span {
  grid-column: 2 / -1;
}
@media (max-width: 900px) {
  .traits {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .registry {
    grid-template-columns: 88px minmax(0, 1fr);
  }
  .registry dd.span {
    grid-column: auto;
  }
}
.fill {
  display: flex;
  flex-direction: column;
  width: 100%;
}
.info { padding: 20px 24px; }
.schema .json-pre {
  flex: 1;
  min-height: 180px;
  max-height: 420px;
}
.sched-list { display: flex; flex-direction: column; gap: 12px; }
.sched-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sched-action { align-self: flex-start; margin-top: 16px; }
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.card-head .jc-section-title { margin: 0 0 12px; }
.recent-row {
  display: block;
  width: 100%;
  margin: 0 0 10px;
  padding: 10px 14px;
  border: 1px solid var(--jc-border);
  border-radius: 10px;
  background: #fff;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.recent-row:last-child { margin-bottom: 0; }
.recent-time {
  white-space: nowrap;
}
.recent-row:hover {
  border-color: var(--jc-primary-mid);
  background: var(--jc-primary-soft);
}
.recent-note {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--jc-text-secondary);
  font-size: 12px;
}
</style>
