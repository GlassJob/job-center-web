<template>
  <div class="jc-page" v-loading="loading">
    <template v-if="execution">
      <EntityHeader
        :name="`执行 ${shortId(execution.id)}`"
        :code="execution.id"
        :status="execution.status"
        :icon="VideoPlay"
        tile-color="#0E9F6E"
      >
        <el-button @click="goJob">返回任务</el-button>
        <el-button v-if="instanceLink" @click="goInstance">返回执行器</el-button>
        <el-button @click="load">刷新</el-button>
        <el-button
          v-if="!isFinalExecution(execution.status)"
          type="danger"
          :loading="cancelling"
          @click="onCancel"
        >取消执行</el-button>
      </EntityHeader>

      <div class="grid">
        <div class="jc-card info">
          <h3 class="jc-section-title">执行信息</h3>
          <dl class="jc-kv">
            <dt>执行 ID</dt>
            <dd class="jc-code">{{ execution.id }}</dd>
            <dt>任务</dt>
            <dd>
              <router-link :to="jobLink">{{ execution.job_name || execution.job_code || '任务' }}</router-link>
              <div v-if="execution.job_name && execution.job_code" class="jc-code">{{ execution.job_code }}</div>
            </dd>
            <dt>状态</dt>
            <dd>
              <StatusTag :status="execution.status" />
              <span v-if="execution.status_reason" class="jc-secondary"> · {{ execution.status_reason }}</span>
            </dd>
            <dt>触发</dt>
            <dd>{{ enumLabel(execution.trigger_type, TRIGGER_TYPE_LABELS) }} / {{ execution.triggered_by || '—' }}</dd>
            <dt>尝试</dt>
            <dd>{{ execution.attempt_count }} / {{ execution.max_attempts }}（当前 #{{ execution.current_attempt_no }}）</dd>
            <dt>当前尝试</dt>
            <dd class="jc-code">{{ execution.current_attempt_id || '—' }}</dd>
            <dt>超时</dt>
            <dd>{{ execution.timeout_seconds }} 秒</dd>
            <dt>处理器版本</dt>
            <dd>{{ execution.handler_version || '—' }}</dd>
            <dt>排队 / 开始 / 结束</dt>
            <dd>
              {{ formatTime(execution.queued_at) }} /
              {{ formatTime(execution.started_at) }} /
              {{ formatTime(execution.finished_at) }}
            </dd>
            <dt>创建 / 更新</dt>
            <dd>{{ formatTimeTzLabel(execution.created_at) }} / {{ formatTimeTzLabel(execution.updated_at) }}</dd>
            <dt>错误</dt>
            <dd>
              <template v-if="execution.error_code || execution.error_message">
                {{ execution.error_code }} {{ execution.error_message }}
              </template>
              <template v-else>—</template>
            </dd>
            <dt>结果摘要</dt>
            <dd>{{ execution.result_summary || '—' }}</dd>
          </dl>
        </div>

        <div class="stack">
          <div class="jc-card info">
            <h3 class="jc-section-title">当前尝试</h3>
            <template v-if="execution.attempt">
              <dl class="jc-kv">
                <dt>尝试 ID</dt>
                <dd class="jc-code">{{ execution.attempt.id }}</dd>
                <dt>序号</dt>
                <dd>#{{ execution.attempt.attempt_no }}</dd>
                <dt>状态</dt>
                <dd><StatusTag :status="execution.attempt.status" /></dd>
                <dt>实例</dt>
                <dd>
                  <router-link
                    v-if="execution.attempt.instance_id"
                    :to="`/services/${serviceId}/instances/${execution.attempt.instance_id}`"
                  >{{ execution.attempt.instance_key || execution.attempt.instance_id }}</router-link>
                  <template v-else>{{ execution.attempt.instance_key || '—' }}</template>
                </dd>
                <dt>进度</dt>
                <dd>
                  <ExecutionProgress
                    variant="inline"
                    :percent="execution.attempt.progress_percent"
                    :message="execution.attempt.progress_message"
                    :updated-at="execution.attempt.progress_updated_at"
                    :status="execution.status"
                  />
                </dd>
                <dt>取消状态</dt>
                <dd>{{ enumLabel(execution.attempt.cancel_state, CANCEL_STATE_LABELS) }}</dd>
                <dt>租约到期</dt>
                <dd>{{ formatTime(execution.attempt.lease_expires_at) }}</dd>
                <dt>派发 / 确认</dt>
                <dd>{{ formatTime(execution.attempt.dispatched_at) }} / {{ formatTime(execution.attempt.acked_at) }}</dd>
                <dt>开始 / 结束</dt>
                <dd>{{ formatTime(execution.attempt.started_at) }} / {{ formatTime(execution.attempt.finished_at) }}</dd>
                <dt>错误</dt>
                <dd>{{ execution.attempt.error_code || execution.attempt.error_message || '—' }}</dd>
                <dt>日志 WARN</dt>
                <dd>
                  总量 {{ execution.attempt.log_warn_count ?? 0 }}
                  （入库 {{ execution.attempt.log_warn_collected ?? 0 }}
                  · 丢弃 {{ execution.attempt.log_warn_dropped ?? 0 }}）
                </dd>
                <dt>日志 ERROR</dt>
                <dd>
                  总量 {{ execution.attempt.log_error_count ?? 0 }}
                  （入库 {{ execution.attempt.log_error_collected ?? 0 }}
                  · 丢弃 {{ execution.attempt.log_error_dropped ?? 0 }}）
                </dd>
                <dt>日志 INFO 入库/丢弃</dt>
                <dd>
                  {{ execution.attempt.log_info_collected ?? 0 }}
                  / {{ execution.attempt.log_info_dropped ?? 0 }}
                </dd>
              </dl>
            </template>
            <el-empty v-else description="暂无尝试详情" />
          </div>
        </div>
      </div>

      <div class="grid">
        <div class="jc-card info">
          <h3 class="jc-section-title">开始游标</h3>
          <p class="cursor-meta">版本 {{ execution.attempt?.state_version || 0 }}</p>
          <pre class="json-pre">{{ prettyJson(execution.attempt?.state_before) || '这次执行没有记录开始游标' }}</pre>
        </div>
        <div class="jc-card info">
          <h3 class="jc-section-title">结束游标</h3>
          <p class="cursor-meta">本次写回的 job_states.default</p>
          <pre class="json-pre">{{ prettyJson(execution.attempt?.state_after) || '这次执行没有写回游标' }}</pre>
        </div>
      </div>

      <div class="grid">
        <div class="jc-card info">
          <h3 class="jc-section-title">参数</h3>
          <pre class="json-pre">{{ prettyJson(execution.params) || '—' }}</pre>
        </div>
        <div class="jc-card info">
          <h3 class="jc-section-title">结果</h3>
          <pre class="json-pre">{{ prettyJson(execution.result || execution.attempt?.result) || '—' }}</pre>
        </div>
      </div>

      <div class="jc-card info logs-card">
        <div class="logs-head">
          <h3 class="jc-section-title">执行日志</h3>
          <div class="logs-actions">
            <el-button v-if="!stickToBottom && logs.length" link type="primary" @click="jumpBottom">回到底部</el-button>
            <el-button link type="primary" :loading="logsLoading" @click="() => loadLogs({ reset: true })">刷新</el-button>
          </div>
        </div>
        <el-empty v-if="!logsLoading && logs.length === 0" description="暂无日志（执行器需上报 task.log）" />
        <div v-else ref="logBox" class="log-stream" @scroll="onLogScroll">
          <div v-for="item in logs" :key="item.id" class="log-line">
            <span class="log-seq">#{{ item.sequence }}</span>
            <span class="log-level">{{ item.level }}</span>
            <div class="log-body">
              <span class="log-msg">{{ item.message }}</span>
              <span v-if="formatLogFields(item.fields)" class="log-fields">{{ formatLogFields(item.fields) }}</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { executionsApi } from '@/api'
import type { ExecutionLogView, ExecutionView } from '@/api/types'
import EntityHeader from '@/components/EntityHeader.vue'
import ExecutionProgress from '@/components/ExecutionProgress.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useCrumbsStore } from '@/stores/crumbs'
import { useSessionStore } from '@/stores/session'
import { handleConflict, toastError } from '@/utils/feedback'
import { prettyJson } from '@/utils/json'
import { CANCEL_STATE_LABELS, TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
import { isFinalExecution } from '@/utils/status'
import { formatTime, formatTimeTzLabel } from '@/utils/time'
import { VideoPlay } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const LOG_POLL_MS = 2000

const route = useRoute()
const router = useRouter()
const crumbs = useCrumbsStore()
const session = useSessionStore()
const loading = ref(false)
const cancelling = ref(false)
const execution = ref<ExecutionView | null>(null)
const logs = ref<ExecutionLogView[]>([])
const logsLoading = ref(false)
const logAfter = ref(0)
const logBox = ref<HTMLElement | null>(null)
const stickToBottom = ref(true)
let logPollTimer: ReturnType<typeof setInterval> | null = null

const serviceId = computed(() => route.params.serviceId as string)
const jobId = computed(() => route.params.jobId as string)
const executionId = computed(() => route.params.executionId as string)
const jobLink = computed(() => `/services/${serviceId.value}/jobs/${jobId.value}?tab=executions`)
const instanceLink = computed(() => {
  const instanceId = execution.value?.attempt?.instance_id
  if (!instanceId) return ''
  return `/services/${serviceId.value}/instances/${instanceId}`
})

function goJob() {
  void router.push(jobLink.value)
}

function goInstance() {
  if (!instanceLink.value) return
  void router.push(instanceLink.value)
}

function shortId(id: string): string {
  return id.length > 10 ? `${id.slice(0, 8)}…` : id
}

/** 结构化字段：空对象/null 不展示，压缩成一行 JSON。 */
function formatLogFields(fields: unknown): string {
  if (fields == null || fields === '') return ''
  let value: unknown = fields
  if (typeof fields === 'string') {
    const trimmed = fields.trim()
    if (!trimmed || trimmed === '{}' || trimmed === 'null' || trimmed === '[]') return ''
    try {
      value = JSON.parse(trimmed)
    } catch {
      return trimmed
    }
  }
  if (typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0) {
    return ''
  }
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

async function load() {
  loading.value = true
  try {
    execution.value = await executionsApi.get(serviceId.value, jobId.value, executionId.value)
    crumbs.setServiceTitle(execution.value.service_name || execution.value.service_code || '服务')
    crumbs.setJobTitle(execution.value.job_name || execution.value.job_code || '任务')
    session.updateExecution(execution.value.id, { status: execution.value.status })
    await loadLogs({ reset: true })
    startLogPoll()
  } catch (err) {
    toastError(err, '加载执行失败')
  } finally {
    loading.value = false
  }
}

async function loadLogs(opts?: { reset?: boolean; silent?: boolean }) {
  const reset = opts?.reset ?? true
  const silent = opts?.silent ?? false
  if (!silent) logsLoading.value = true
  try {
    if (reset) {
      logAfter.value = 0
      logs.value = []
    }
    const res = await executionsApi.logs(serviceId.value, jobId.value, executionId.value, {
      after: logAfter.value,
      limit: 200,
      attempt_id: execution.value?.current_attempt_id || undefined,
    })
    if (res.list.length > 0) {
      logs.value = reset ? res.list : logs.value.concat(res.list)
      const last = res.list[res.list.length - 1]
      if (last?.sequence != null) {
        logAfter.value = last.sequence
      }
    }
  } catch (err) {
    if (!silent) toastError(err, '加载日志失败')
  } finally {
    if (!silent) logsLoading.value = false
  }
}

function onLogScroll(event: Event) {
  const el = event.target as HTMLElement
  stickToBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 48
}

async function jumpBottom() {
  stickToBottom.value = true
  await nextTick()
  if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
}

function stopLogPoll() {
  if (logPollTimer != null) {
    clearInterval(logPollTimer)
    logPollTimer = null
  }
}

function startLogPoll() {
  stopLogPoll()
  if (!execution.value || isFinalExecution(execution.value.status)) return
  logPollTimer = setInterval(() => {
    void (async () => {
      try {
        const fresh = await executionsApi.get(serviceId.value, jobId.value, executionId.value)
        execution.value = fresh
        session.updateExecution(fresh.id, { status: fresh.status })
        await loadLogs({ reset: false, silent: true })
        if (isFinalExecution(fresh.status)) {
          stopLogPoll()
        }
      } catch {
        // 轮询失败静默，保留已有日志
      }
    })()
  }, LOG_POLL_MS)
}

async function onCancel() {
  try {
    const { value } = await ElMessageBox.prompt('可选填写取消原因', '取消执行', {
      confirmButtonText: '确认取消',
      cancelButtonText: '返回',
      inputPlaceholder: 'reason',
      inputType: 'textarea',
    })
    cancelling.value = true
    const result = await executionsApi.cancel(serviceId.value, jobId.value, executionId.value, {
      reason: String(value || '').trim() || undefined,
    })
    ElMessage.success(result.idempotent ? '已处于取消流程（幂等）' : result.message || '已提交取消')
    await load()
  } catch (err) {
    if (err === 'cancel' || err === 'close') return
    if (await handleConflict(err, load)) return
    toastError(err, '取消失败')
  } finally {
    cancelling.value = false
  }
}

watch(logs, () => {
  if (!stickToBottom.value) return
  void nextTick(() => {
    if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
  })
})

onMounted(() => {
  void load()
})

onUnmounted(() => {
  stopLogPoll()
})
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: 16px;
}
@media (max-width: 1100px) {
  .grid { grid-template-columns: 1fr; }
}
.stack { display: flex; flex-direction: column; gap: 16px; }
.info { padding: 18px 20px; }
.cursor-meta {
  margin: -4px 0 8px;
  color: var(--jc-text-muted);
  font-size: 12px;
}
.logs-card { margin-top: 16px; }
.logs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.logs-head .jc-section-title { margin: 0; }
.logs-actions { display: flex; align-items: center; gap: 8px; }
.log-stream {
  max-height: 360px;
  overflow: auto;
  font-family: var(--jc-font-mono, ui-monospace, monospace);
  font-size: 12px;
  line-height: 1.55;
  background: #0f172a0a;
  border-radius: 8px;
  padding: 10px 12px;
}
.log-line { display: flex; gap: 6px; align-items: flex-start; }
.log-seq {
  color: var(--jc-text-muted);
  white-space: nowrap;
  flex-shrink: 0;
  min-width: 2.5em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.log-level {
  color: var(--jc-text-muted);
  white-space: nowrap;
  flex-shrink: 0;
  min-width: 5ch;
}
.log-body {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}
.log-msg { white-space: pre-wrap; word-break: break-word; }
.log-fields {
  color: var(--jc-text-muted);
  word-break: break-all;
}
</style>
