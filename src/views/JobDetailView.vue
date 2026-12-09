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
            <el-descriptions class="basics" title="基本信息" :column="3" border label-width="108px">
              <el-descriptions-item v-for="item in basicFields" :key="item.label" :label="item.label">
                <StatusTag v-if="item.kind === 'status'" :status="job.status" :label="jobStatusLabel(job.status)" />
                <div v-else-if="item.kind === 'caps'" class="caps">
                  <el-tag size="small" :type="job.supports_cancel ? 'primary' : 'info'" effect="plain">可取消</el-tag>
                  <el-tag size="small" :type="job.supports_state ? 'primary' : 'info'" effect="plain">游标</el-tag>
                </div>
                <template v-else>
                  <router-link v-if="item.to" :to="item.to">{{ item.text }}</router-link>
                  <span v-else :class="{ 'jc-code': item.code }">{{ item.text }}</span>
                  <div v-if="item.extra" class="jc-code">{{ item.extra }}</div>
                </template>
              </el-descriptions-item>
            </el-descriptions>

            <el-row :gutter="20" class="section">
              <el-col :xs="24" :md="12">
                <div class="jc-card info fill">
                  <JobCronPolicy :job="job" @updated="load" />
                </div>
              </el-col>
              <el-col :xs="24" :md="12">
                <div class="jc-card info fill">
                  <h3 class="jc-section-title">调度摘要</h3>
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

            <el-row :gutter="20" class="section">
              <el-col :xs="24" :md="12">
                <div class="jc-card info recent fill">
                  <div class="card-head">
                    <h3 class="jc-section-title">最近执行</h3>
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
                  <h3 class="jc-section-title">参数结构</h3>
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
        <el-tab-pane label="游标/状态" name="states">
          <JobStatesPanel v-if="tab === 'states'" :service-id="serviceId" :job-id="job.id" />
        </el-tab-pane>
        <el-tab-pane label="执行" name="executions">
          <JobExecutionsPanel
            v-if="tab === 'executions'"
            :service-id="serviceId"
            :job-id="job.id"
            :params-schema="job.params_schema"
          />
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
      :params-schema="job?.params_schema"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { List } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { jobsApi } from '@/api'
import type { JobView } from '@/api/types'
import { confirmDelete, toastError } from '@/utils/feedback'
import { prettyJson } from '@/utils/json'
import { formatTime, formatTimeTzLabel } from '@/utils/time'
import { CONCURRENCY_POLICY_LABELS, MISFIRE_POLICY_LABELS, TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
import { useCrumbsStore } from '@/stores/crumbs'
import EntityHeader from '@/components/EntityHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import JobSchedulesPanel from '@/views/panels/JobSchedulesPanel.vue'
import JobStatesPanel from '@/views/panels/JobStatesPanel.vue'
import TimeText from '@/components/TimeText.vue'
import JobExecutionsPanel from '@/views/panels/JobExecutionsPanel.vue'
import TriggerJobDialog from '@/components/TriggerJobDialog.vue'
import JobCronPolicy from '@/components/JobCronPolicy.vue'

const route = useRoute()
const router = useRouter()
const crumbs = useCrumbsStore()
const loading = ref(false)
const saving = ref(false)
const job = ref<JobView | null>(null)
const tab = ref((route.query.tab as string) || 'overview')
const editVisible = ref(false)
const triggerVisible = ref(false)
const editForm = reactive({
  name: '',
  description: '',
  enabled: true,
})

type BasicField = {
  label: string
  text?: string
  code?: boolean
  to?: string
  extra?: string
  kind?: 'status' | 'caps'
}

const basicFields = computed((): BasicField[] => {
  const current = job.value
  if (!current) return []
  return [
    { label: '任务 ID', text: current.id, code: true },
    {
      label: '所属服务',
      text: current.service_name || current.service_code || '服务',
      to: `/services/${current.service_id}`,
      extra: current.service_code,
    },
    { label: '注册状态', kind: 'status' as const },
    { label: '是否启用', text: current.enabled ? '已启用' : '未启用' },
    {
      label: '处理器',
      text: current.handler ? `${current.handler}${current.handler_version ? ` @${current.handler_version}` : ''}` : '—',
    },
    { label: '语言', text: current.language || '—' },
    { label: '数据范围', text: scopeText(current.data_scope) },
    { label: '补偿', text: compensationText(current.compensation) },
    { label: '超时', text: timeoutText(current.default_timeout_seconds) },
    { label: '能力', kind: 'caps' as const },
    { label: '元数据版本', text: String(current.metadata_version) },
    { label: '首次注册', text: formatTimeTzLabel(current.first_registered_at) },
    { label: '最近注册', text: formatTimeTzLabel(current.last_registered_at) },
    { label: '创建时间', text: formatTimeTzLabel(current.created_at) },
    { label: '更新时间', text: formatTimeTzLabel(current.updated_at) },
  ]
})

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

async function load() {
  loading.value = true
  try {
    job.value = await jobsApi.get(serviceId.value, jobId.value)
    crumbs.setServiceTitle(job.value.service_name || job.value.service_code || '服务')
    crumbs.setJobTitle(job.value.name || job.value.code)
  } catch (err) {
    toastError(err, '加载任务失败')
  } finally {
    loading.value = false
  }
}

function goExecution(executionId: string) {
  void router.push(`/services/${serviceId.value}/jobs/${jobId.value}/executions/${executionId}`)
}

function openEdit() {
  if (!job.value) return
  editForm.name = job.value.name
  editForm.description = job.value.description || ''
  editForm.enabled = job.value.enabled
  editVisible.value = true
}

async function saveEdit() {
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
})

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
.section :deep(.el-col) {
  display: flex;
}
.basics {
  margin-bottom: 0;
}
.basics :deep(.el-descriptions__title) {
  font-size: 15px;
  font-weight: 600;
}
.basics :deep(.el-descriptions__label) {
  color: var(--jc-text-muted);
  font-weight: 500;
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
.caps { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; min-height: 22px; }
</style>
