<template>
  <div class="jc-page" v-loading="loading">
    <template v-if="instance">
      <EntityHeader
        :name="instance.instance_key || instance.id"
        :code="instance.id"
        :status="instance.status"
        :icon="Monitor"
        tile-color="#1C64F2"
      >
        <el-button @click="load">刷新</el-button>
      </EntityHeader>

      <el-tabs v-model="tab" class="entity-tabs">
      <el-tab-pane label="概览" name="overview">
      <div class="grid">
        <div class="jc-card info">
          <h3 class="jc-section-title">连接与负载</h3>
          <dl class="jc-kv">
            <dt>实例 ID</dt>
            <dd class="jc-code">{{ instance.id }}</dd>
            <dt>实例标识</dt>
            <dd class="jc-code">{{ instance.instance_key || '—' }}</dd>
            <dt>会话</dt>
            <dd>
              <span class="jc-code">{{ instance.session_id || '—' }}</span>
              <span class="jc-secondary"> · epoch {{ instance.session_epoch }}</span>
            </dd>
            <dt>环境</dt>
            <dd>{{ instance.environment || '—' }}</dd>
            <dt>主机 / PID</dt>
            <dd>{{ instance.hostname || '—' }} / {{ instance.pid ?? '—' }}</dd>
            <dt>IP</dt>
            <dd>{{ instance.ip_address || '—' }}</dd>
            <dt>上报 IP</dt>
            <dd>{{ instance.reported_ip || '—' }}</dd>
            <dt>并发</dt>
            <dd>{{ instance.running_count }} / {{ instance.max_concurrency > 0 ? instance.max_concurrency : '不限' }}</dd>
            <dt>网关节点</dt>
            <dd>{{ instance.gateway_node_id || '—' }}</dd>
          </dl>
        </div>

        <div class="jc-card info">
          <h3 class="jc-section-title">运行时与时间</h3>
          <dl class="jc-kv">
            <dt>语言 / 运行时</dt>
            <dd>{{ instance.language || '—' }} {{ instance.runtime_version || '' }}</dd>
            <dt>SDK / 协议</dt>
            <dd>{{ instance.sdk_version || '—' }} / {{ instance.protocol_version || '—' }}</dd>
            <dt>应用版本</dt>
            <dd>{{ instance.app_version || '—' }}</dd>
            <dt>Git 提交</dt>
            <dd class="jc-code">{{ instance.git_commit || '—' }}</dd>
            <dt>构建时间</dt>
            <dd>{{ formatTimeTzLabel(instance.build_time) }}</dd>
            <dt>启动 / 注册</dt>
            <dd>{{ formatTime(instance.started_at) }} / {{ formatTime(instance.registered_at) }}</dd>
            <dt>连接 / 断开</dt>
            <dd>{{ formatTime(instance.connected_at) }} / {{ formatTime(instance.disconnected_at) }}</dd>
            <dt>最近心跳</dt>
            <dd>{{ formatTimeTzLabel(instance.last_heartbeat_at) }}</dd>
            <dt>创建 / 更新</dt>
            <dd>{{ formatTimeTzLabel(instance.created_at) }} / {{ formatTimeTzLabel(instance.updated_at) }}</dd>
          </dl>
        </div>
      </div>

      <el-alert
        v-if="rejected.length"
        class="issue"
        type="error"
        show-icon
        :closable="false"
        title="有任务没有注册成功"
      >
        <div v-for="item in rejected" :key="`${item.job_code}-${item.code}`" class="issue-line">
          {{ issueText(item) }}
        </div>
      </el-alert>
      <el-alert
        v-if="warnings.length"
        class="issue"
        type="warning"
        show-icon
        :closable="false"
        title="注册有警告"
      >
        <div v-for="item in warnings" :key="`${item.job_code}-${item.code}`" class="issue-line">
          {{ issueText(item) }}
        </div>
      </el-alert>

      <div class="jc-card info">
        <h3 class="jc-section-title">已注册任务</h3>
        <el-empty v-if="!jobs.length" description="该实例尚未注册任务" />
        <el-table v-else :data="jobs" @row-click="goJob">
          <el-table-column label="任务" min-width="200">
            <template #default="{ row }">
              <div class="name">{{ row.job_name || row.job_code }}</div>
              <div v-if="row.job_name && row.job_code" class="jc-code">{{ row.job_code }}</div>
            </template>
          </el-table-column>
          <el-table-column label="任务 ID" min-width="220">
            <template #default="{ row }"><span class="jc-code">{{ row.job_id }}</span></template>
          </el-table-column>
          <el-table-column label="处理器版本" min-width="160" prop="handler_version" />
          <el-table-column label="声明 Cron" min-width="180">
            <template #default="{ row }">
              <span v-if="row.declared_cron" class="jc-code">{{ row.declared_cron }}</span>
              <span v-else class="jc-muted">—</span>
            </template>
          </el-table-column>
          <el-table-column label="时区" min-width="140">
            <template #default="{ row }">
              <span v-if="row.declared_timezone" class="jc-code">{{ row.declared_timezone }}</span>
              <span v-else class="jc-muted">未声明</span>
            </template>
          </el-table-column>
          <el-table-column label="数据范围" width="110">
            <template #default="{ row }">{{ scopeText(row.declared_data_scope) }}</template>
          </el-table-column>
          <el-table-column label="补偿" width="110">
            <template #default="{ row }">{{ compensationText(row.declared_compensation) }}</template>
          </el-table-column>
          <el-table-column label="取消" width="100">
            <template #default="{ row }">{{ cancelText(row.declared_cancellable) }}</template>
          </el-table-column>
          <el-table-column label="超时" width="100">
            <template #default="{ row }">{{ timeoutText(row.declared_timeout_seconds) }}</template>
          </el-table-column>
          <el-table-column label="最大并发" width="120">
            <template #default="{ row }">{{ row.max_concurrency > 0 ? row.max_concurrency : '不限' }}</template>
          </el-table-column>
          <el-table-column label="注册时间" width="180">
            <template #default="{ row }">{{ formatTime(row.registered_at) }}</template>
          </el-table-column>
        </el-table>
      </div>

      <div class="jc-card info">
        <h3 class="jc-section-title">元数据</h3>
        <pre class="json">{{ pretty(instance.metadata) }}</pre>
      </div>
      </el-tab-pane>
      <el-tab-pane label="执行记录" name="executions">
        <ExecutionsView
          v-if="tab === 'executions'"
          :fixed-service-id="instance.service_id"
          :fixed-instance-id="instance.id"
        />
      </el-tab-pane>
      </el-tabs>
    </template>
  </div>
</template>

<script setup lang="ts">
import { instancesApi, servicesApi } from '@/api'
import type { InstanceJobView, InstanceView, RegisterIssue } from '@/api/types'
import EntityHeader from '@/components/EntityHeader.vue'
import { useCrumbsStore } from '@/stores/crumbs'
import { toastError } from '@/utils/feedback'
import { prettyJson } from '@/utils/json'
import { formatTime, formatTimeTzLabel } from '@/utils/time'
import { Monitor } from '@element-plus/icons-vue'
import ExecutionsView from '@/views/ExecutionsView.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
const crumbs = useCrumbsStore()
const loading = ref(false)
const tab = ref((route.query.tab as string) || 'overview')
const instance = ref<InstanceView | null>(null)

const serviceId = () => route.params.serviceId as string
const instanceId = () => route.params.instanceId as string

const jobs = computed(() => instance.value?.jobs || [])
const rejected = computed(() => (instance.value?.register_issues || []).filter((item) => item.kind === 'rejected'))
const warnings = computed(() => (instance.value?.register_issues || []).filter((item) => item.kind === 'warning'))

function issueText(item: RegisterIssue) {
  const who = item.job_code || '任务'
  return item.message ? `${who}：${item.message}` : `${who}：${item.code}`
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

function cancelText(value: boolean | null | undefined) {
  if (value == null) return '未声明'
  return value ? '可取消' : '不可取消'
}

function timeoutText(seconds: number | null | undefined) {
  if (seconds == null) return '未声明'
  if (!seconds) return '不超时'
  return `${seconds} 秒`
}

function pretty(value: unknown) {
  return prettyJson(value ?? {})
}

function goJob(row: InstanceJobView) {
  void router.push(`/services/${serviceId()}/jobs/${row.job_id}`)
}

async function load() {
  loading.value = true
  try {
    const [detail, service] = await Promise.all([
      instancesApi.get(serviceId(), instanceId()),
      servicesApi.get(serviceId()).catch(() => null),
    ])
    instance.value = detail
    crumbs.setInstanceTitle(detail.instance_key || detail.id)
    if (service) crumbs.setServiceTitle(service.name || service.code)
  } catch (err) {
    toastError(err, '加载实例失败')
  } finally {
    loading.value = false
  }
}

watch(
  () => [route.params.serviceId, route.params.instanceId],
  () => {
    void load()
  },
)

onMounted(() => {
  void load()
})
</script>

<style scoped>
.issue {
  margin-bottom: 16px;
}
.issue-line + .issue-line {
  margin-top: 4px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.info {
  padding: 18px 20px;
}
.json {
  margin: 0;
  padding: 12px 14px;
  background: #f8f8fc;
  border-radius: 8px;
  font-size: 12px;
  line-height: 1.5;
  overflow: auto;
  max-height: 280px;
}
.name {
  font-weight: 600;
  color: var(--jc-primary);
  cursor: pointer;
}
@media (max-width: 960px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
