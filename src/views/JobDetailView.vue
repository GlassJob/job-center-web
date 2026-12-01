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
            <div class="jc-card info basics">
              <h3 class="jc-section-title">基本信息</h3>
              <dl class="jc-kv">
                <dt>任务 ID</dt>
                <dd class="jc-code">{{ job.id }}</dd>
                <dt>所属服务</dt>
                <dd>
                  <router-link :to="`/services/${job.service_id}`">{{ job.service_name || job.service_code || '服务' }}</router-link>
                  <div v-if="job.service_code" class="jc-code">{{ job.service_code }}</div>
                </dd>
                <dt>注册状态</dt>
                <dd><StatusTag :status="job.status" :label="jobStatusLabel(job.status)" /></dd>
                <dt>是否启用</dt>
                <dd>{{ job.enabled ? '已启用' : '未启用' }}</dd>
                <dt>处理器</dt>
                <dd>{{ job.handler || '—' }}<template v-if="job.handler_version"> @{{ job.handler_version }}</template></dd>
                <dt>语言</dt>
                <dd>{{ job.language || '—' }}</dd>
                <dt>默认超时</dt>
                <dd>{{ job.default_timeout_seconds }} 秒</dd>
                <dt>幂等</dt>
                <dd>{{ enumLabel(job.idempotency_mode, IDEMPOTENCY_MODE_LABELS) }} · {{ job.idempotency_verified ? '已验证' : '未验证' }}</dd>
                <dt>能力</dt>
                <dd class="caps">
                  <el-tag size="small" :type="job.supports_cancel ? 'primary' : 'info'" effect="plain">取消</el-tag>
                  <el-tag size="small" :type="job.supports_timeout ? 'primary' : 'info'" effect="plain">超时</el-tag>
                  <el-tag size="small" :type="job.supports_progress ? 'primary' : 'info'" effect="plain">进度</el-tag>
                  <el-tag size="small" :type="job.supports_state ? 'primary' : 'info'" effect="plain">游标</el-tag>
                </dd>
                <dt>元数据版本</dt>
                <dd>{{ job.metadata_version }}</dd>
                <dt>首次注册</dt>
                <dd>{{ formatTimeTzLabel(job.first_registered_at) }}</dd>
                <dt>最近注册</dt>
                <dd>{{ formatTimeTzLabel(job.last_registered_at) }}</dd>
                <dt>创建时间</dt>
                <dd>{{ formatTimeTzLabel(job.created_at) }}</dd>
                <dt>更新时间</dt>
                <dd>{{ formatTimeTzLabel(job.updated_at) }}</dd>
              </dl>
            </div>
            <div class="lower">
              <div class="rail">
                <div class="jc-card info">
                  <JobCronPolicy :job="job" @updated="load" />
                </div>
                <div class="jc-card info">
                  <h3 class="jc-section-title">调度摘要</h3>
                  <el-empty v-if="!(job.schedules || []).length" description="还没有调度" :image-size="64" />
                  <div v-else class="sched-list">
                    <div v-for="item in job.schedules" :key="item.id" class="sched">
                      <div class="sched-top">
                        <strong>{{ item.name }}</strong>
                        <StatusTag :status="item.enabled ? 'ACTIVE' : 'DISABLED'" :label="item.enabled ? '运行中' : '已停用'" />
                      </div>
                      <div class="jc-code">{{ item.cron_expression || '手动 / API' }}</div>
                      <div class="jc-muted">下次：{{ formatTimeTzLabel(item.next_fire_at) }}</div>
                      <div class="jc-muted">上次：{{ formatTimeTzLabel(item.last_fire_at) }}</div>
                    </div>
                  </div>
                  <el-button style="margin-top: 10px" @click="tab = 'schedules'">管理调度</el-button>
                </div>
                <div class="jc-card info">
                  <h3 class="jc-section-title">参数结构</h3>
                  <pre class="json-pre">{{ prettyJson(job.params_schema) || '暂无' }}</pre>
                </div>
              </div>
              <div class="jc-card info recent">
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
                  <StatusTag :status="item.status" />
                  <TimeText class="recent-time" :value="item.finished_at || item.started_at || item.created_at" />
                  <span class="recent-note">{{ item.error_message || item.result_summary || enumLabel(item.trigger_type, TRIGGER_TYPE_LABELS) }}</span>
                </button>
              </div>
            </div>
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
        <el-form-item label="幂等已验证">
          <el-switch v-model="editForm.idempotency_verified" />
        </el-form-item>
        <el-form-item label="默认超时(秒)">
          <el-input-number v-model="editForm.default_timeout_seconds" :min="0" :controls="false" />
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
import { formatTimeTzLabel } from '@/utils/time'
import { IDEMPOTENCY_MODE_LABELS, TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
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
  idempotency_verified: false,
  default_timeout_seconds: 0,
})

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
  editForm.idempotency_verified = job.value.idempotency_verified
  editForm.default_timeout_seconds = job.value.default_timeout_seconds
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
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 8px;
}
.basics .jc-kv {
  grid-template-columns: 112px minmax(0, 1fr) 112px minmax(0, 1fr);
}
.basics .jc-code {
  white-space: nowrap;
}
@media (max-width: 1100px) {
  .basics .jc-kv { grid-template-columns: 112px minmax(0, 1fr); }
  .basics .jc-code { white-space: normal; }
}
.lower {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.rail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.recent { min-width: 0; }
@media (max-width: 1100px) {
  .lower { grid-template-columns: 1fr; }
}
.info { padding: 18px 20px; }
.sched-list { display: flex; flex-direction: column; gap: 12px; }
.sched-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.card-head .jc-section-title { margin: 0 0 12px; }
.recent-row {
  display: grid;
  grid-template-columns: 72px 96px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  width: 100%;
  margin: 0 0 8px;
  padding: 8px 12px;
  border: 1px solid var(--jc-border);
  border-radius: 10px;
  background: #fff;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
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
