<template>
  <div>
    <div v-if="job" class="cron-bar jc-card info">
      <JobCronPolicy :job="job" :with-title="true" @updated="emit('updated')" />
    </div>
    <div class="jc-toolbar">
      <el-input v-model="keyword" clearable placeholder="搜索调度" @keyup.enter="reload" @clear="reload" />
      <el-select v-model="enabled" clearable placeholder="是否启用" style="width: 140px" @change="reload">
        <el-option label="启用" value="true" />
        <el-option label="停用" value="false" />
      </el-select>
      <el-button @click="reload">查询</el-button>
      <span class="jc-toolbar-spacer" />
      <el-button type="primary" @click="openCreate">新建调度</el-button>
    </div>

    <el-table v-loading="loading" :data="list" @row-click="openEdit">
      <el-table-column label="调度" min-width="200">
        <template #default="{ row }">
          <div class="name">{{ row.name }}</div>
          <div class="jc-code">{{ row.code }} · v{{ row.version }}</div>
        </template>
      </el-table-column>
      <el-table-column label="启用" width="80">
        <template #default="{ row }">
          <el-switch :model-value="row.enabled" @click.stop @change="(v: boolean) => toggleEnabled(row, v)" />
        </template>
      </el-table-column>
      <el-table-column label="手动" width="70">
        <template #default="{ row }">{{ row.manual_enabled ? '是' : '否' }}</template>
      </el-table-column>
      <el-table-column label="Cron / 时区" min-width="180">
        <template #default="{ row }">
          <div class="jc-code">{{ row.cron_expression || '—' }}</div>
          <div class="jc-muted">{{ row.timezone }}</div>
        </template>
      </el-table-column>
      <el-table-column label="配置来源" width="110">
        <template #default="{ row }">{{ enumLabel(row.config_source, CONFIG_SOURCE_LABELS) }}</template>
      </el-table-column>
      <el-table-column label="下次触发" width="220">
        <template #default="{ row }">
          <div>{{ formatTime(row.next_fire_at) }}</div>
          <div class="jc-muted">{{ row.timezone || 'Asia/Shanghai' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="上次触发" width="220">
        <template #default="{ row }">{{ formatTime(row.last_fire_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="240" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click.stop="openEdit(row)">编辑</el-button>
          <el-button link type="primary" @click.stop="goTriggers(row)">触点</el-button>
          <el-button
            link
            type="warning"
            :loading="regenId === row.id"
            @click.stop="onRegenerate(row)"
          >
            重生
          </el-button>
          <el-button link type="danger" @click.stop="onDelete(row)">删除</el-button>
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
        @current-change="fetchList"
        @size-change="reload"
      />
    </div>

    <el-dialog v-model="visible" :title="editing ? `编辑调度 · v${editing.version}` : '新建调度'" width="920px" top="6vh">
      <el-descriptions class="schedule-desc" :column="2" border label-width="128px">
        <el-descriptions-item v-if="!editing">
          <template #label><span class="req">编码</span></template>
          <el-input v-model="form.code" />
        </el-descriptions-item>
        <el-descriptions-item :span="editing ? 2 : 1">
          <template #label><span class="req">名称</span></template>
          <el-input v-model="form.name" />
        </el-descriptions-item>
        <el-descriptions-item label="启用">
          <el-switch v-model="form.enabled" />
        </el-descriptions-item>
        <el-descriptions-item label="允许手动触发">
          <el-switch v-model="form.manual_enabled" />
        </el-descriptions-item>
        <el-descriptions-item label="Cron 表达式" :span="2">
          <el-input v-model="form.cron_expression" placeholder="例如 0 */5 * * * *" />
          <el-checkbox v-if="editing" v-model="form.clearCron">清除 Cron 表达式</el-checkbox>
          <div v-if="editing" class="jc-muted cron-hint">
            当前来源：{{ enumLabel(editing.config_source, CONFIG_SOURCE_LABELS) }}。修改或清除 Cron 后，中心会把该排班标为管理员配置，并关闭任务的「允许执行器覆盖」开关。
          </div>
        </el-descriptions-item>
        <el-descriptions-item label="时区">
          <el-input v-model="form.timezone" placeholder="Asia/Shanghai" />
        </el-descriptions-item>
        <el-descriptions-item label="超时(秒)">
          <span>{{ timeoutText(form.timeout_seconds) }}</span>
          <div class="jc-muted">由任务声明</div>
        </el-descriptions-item>
        <el-descriptions-item label="最大重试">
          <span>{{ form.max_retries ?? 0 }} 次</span>
          <div class="jc-muted">由任务补偿方式决定</div>
        </el-descriptions-item>
        <el-descriptions-item label="追赶上限">
          <span>{{ form.catch_up_max ?? 10 }}</span>
          <div class="jc-muted">由任务特征决定，当前不使用追赶</div>
        </el-descriptions-item>
        <el-descriptions-item label="并发策略">
          <span v-if="concurrencyLocked">{{ enumLabel(form.concurrency_policy || 'FORBID', CONCURRENCY_POLICY_LABELS) }}</span>
          <el-select v-else v-model="form.concurrency_policy" clearable class="full">
            <el-option v-for="item in CONCURRENCY_POLICIES" :key="item" :label="enumLabel(item, CONCURRENCY_POLICY_LABELS)" :value="item" />
          </el-select>
          <div v-if="concurrencyLocked" class="jc-muted">增量或混合任务固定为禁止并发</div>
        </el-descriptions-item>
        <el-descriptions-item label="并发范围">
          <span v-if="concurrencyLocked">{{ enumLabel(form.concurrency_scope || 'JOB', CONCURRENCY_SCOPE_LABELS) }}</span>
          <el-select v-else v-model="form.concurrency_scope" clearable class="full">
            <el-option v-for="item in CONCURRENCY_SCOPES" :key="item" :label="enumLabel(item, CONCURRENCY_SCOPE_LABELS)" :value="item" />
          </el-select>
        </el-descriptions-item>
        <el-descriptions-item label="最大并发">
          <span v-if="concurrencyLocked">{{ form.max_concurrency ?? 1 }}</span>
          <el-input-number v-else v-model="form.max_concurrency" :min="1" :controls="false" class="full" />
        </el-descriptions-item>
        <el-descriptions-item label="队列上限">
          <el-input-number v-model="form.queue_max" :min="0" :controls="false" class="full" />
        </el-descriptions-item>
        <el-descriptions-item label="错过触发策略">
          <span>{{ enumLabel(form.misfire_policy || 'SKIP', MISFIRE_POLICY_LABELS) }}</span>
          <div class="jc-muted">由任务补偿方式决定</div>
        </el-descriptions-item>
        <el-descriptions-item label="错过触发阈值(秒)">
          <el-input-number v-model="form.misfire_threshold_seconds" :min="0" :controls="false" class="full" />
        </el-descriptions-item>
        <el-descriptions-item label="派发策略" :span="2">
          <el-select v-model="form.dispatch_strategy" clearable class="full">
            <el-option v-for="item in DISPATCH_STRATEGIES" :key="item" :label="enumLabel(item, DISPATCH_STRATEGY_LABELS)" :value="item" />
          </el-select>
        </el-descriptions-item>
        <el-descriptions-item label="默认参数">
          <SchemaParamsForm
            ref="paramsEditor"
            v-model="form.defaultParams"
            :schema="paramsSchema"
            clearable
            empty-as="null"
            label="默认参数"
          />
          <el-checkbox v-if="editing" v-model="form.clearParams">清空默认参数</el-checkbox>
        </el-descriptions-item>
        <el-descriptions-item label="重试退避">
          <span class="jc-code">{{ form.retryBackoffText || '固定 60 秒' }}</span>
          <div class="jc-muted">由任务声明，不能修改</div>
        </el-descriptions-item>
      </el-descriptions>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { schedulesApi } from '@/api'
import {
  CONCURRENCY_POLICIES,
  CONCURRENCY_SCOPES,
  DISPATCH_STRATEGIES,
  type CreateScheduleInput,
  type JobView,
  type JsonObject,
  type PatchScheduleInput,
  type ScheduleView,
} from '@/api/types'
import { confirmDelete, handleConflict, toastError } from '@/utils/feedback'
import {
  CONCURRENCY_POLICY_LABELS,
  CONCURRENCY_SCOPE_LABELS,
  CONFIG_SOURCE_LABELS,
  DISPATCH_STRATEGY_LABELS,
  MISFIRE_POLICY_LABELS,
  enumLabel,
} from '@/utils/labels'
import { prettyJson } from '@/utils/json'
import { formatTime } from '@/utils/time'
import SchemaParamsForm from '@/components/SchemaParamsForm.vue'
import JobCronPolicy from '@/components/JobCronPolicy.vue'
import { mergeParamsWithSchema, paramsFromUnknown, parseParamsSchema } from '@/utils/paramsSchema'

const props = defineProps<{ serviceId: string; jobId: string; job?: JobView | null; paramsSchema?: JsonObject | null }>()
const concurrencyLocked = computed(
  () => props.job?.data_scope === 'incremental' || props.job?.data_scope === 'mixed',
)

function timeoutText(seconds?: number) {
  if (!seconds) return '不超时'
  return `${seconds} 秒`
}
const emit = defineEmits<{ updated: [] }>()
const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const regenId = ref('')
const list = ref<ScheduleView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const keyword = ref('')
const enabled = ref('')
const visible = ref(false)
const editing = ref<ScheduleView | null>(null)
const paramsEditor = ref<InstanceType<typeof SchemaParamsForm>>()

const form = reactive({
  code: '',
  name: '',
  enabled: true,
  manual_enabled: true,
  cron_expression: '',
  timezone: 'Asia/Shanghai',
  timeout_seconds: undefined as number | undefined,
  max_retries: undefined as number | undefined,
  concurrency_policy: '' as string,
  concurrency_scope: '' as string,
  max_concurrency: undefined as number | undefined,
  queue_max: undefined as number | undefined,
  misfire_policy: '' as string,
  misfire_threshold_seconds: undefined as number | undefined,
  catch_up_max: undefined as number | undefined,
  dispatch_strategy: '' as string,
  defaultParams: null as JsonObject | null,
  retryBackoffText: '',
  clearCron: false,
  clearParams: false,
})

async function fetchList() {
  loading.value = true
  try {
    const res = await schedulesApi.list(props.serviceId, props.jobId, {
      keyword: keyword.value.trim(),
      enabled: enabled.value,
      page: page.value,
      limit: limit.value,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载调度失败')
  } finally {
    loading.value = false
  }
}

function reload() {
  page.value = 1
  void fetchList()
}

function goTriggers(row: ScheduleView) {
  void router.push({
    path: '/triggers',
    query: { schedule_id: row.id, service_id: props.serviceId, job_id: props.jobId },
  })
}

async function onRegenerate(row: ScheduleView) {
  try {
    await ElMessageBox.confirm(
      `重生排班「${row.name}」的未来触点（先删再插）？`,
      '单排班重生',
      { type: 'warning', confirmButtonText: '重生', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  regenId.value = row.id
  try {
    await schedulesApi.regenerate(props.serviceId, props.jobId, row.id)
    ElMessage.success('已重生触点')
    await fetchList()
  } catch (err) {
    toastError(err, '重生失败')
  } finally {
    regenId.value = ''
  }
}

function resetForm() {
  form.code = ''
  form.name = ''
  form.enabled = true
  form.manual_enabled = true
  form.cron_expression = ''
  form.timezone = 'Asia/Shanghai'
  form.timeout_seconds = props.job?.default_timeout_seconds ?? 0
  form.max_retries = props.job?.compensation === 'builtin' ? 3 : 0
  form.concurrency_policy = concurrencyLocked.value ? 'FORBID' : ''
  form.concurrency_scope = concurrencyLocked.value ? 'JOB' : ''
  form.max_concurrency = concurrencyLocked.value ? 1 : undefined
  form.queue_max = undefined
  form.misfire_policy = props.job?.compensation === 'builtin' ? 'FIRE_ONCE' : 'SKIP'
  form.misfire_threshold_seconds = undefined
  form.catch_up_max = 10
  form.dispatch_strategy = ''
  form.defaultParams = null
  form.retryBackoffText = ''
  form.clearCron = false
  form.clearParams = false
}

function openCreate() {
  editing.value = null
  resetForm()
  visible.value = true
}

function openEdit(row: ScheduleView) {
  editing.value = row
  form.code = row.code
  form.name = row.name
  form.enabled = row.enabled
  form.manual_enabled = row.manual_enabled
  form.cron_expression = row.cron_expression || ''
  form.timezone = row.timezone || 'Asia/Shanghai'
  form.timeout_seconds = row.timeout_seconds
  form.max_retries = row.max_retries
  form.concurrency_policy = row.concurrency_policy
  form.concurrency_scope = row.concurrency_scope
  form.max_concurrency = row.max_concurrency
  form.queue_max = row.queue_max
  form.misfire_policy = row.misfire_policy
  form.misfire_threshold_seconds = row.misfire_threshold_seconds
  form.catch_up_max = row.catch_up_max
  form.dispatch_strategy = row.dispatch_strategy
  form.defaultParams = (() => {
    const fields = parseParamsSchema(props.paramsSchema)
    const incoming = paramsFromUnknown(row.default_params)
    if (!row.default_params) return null
    return fields ? mergeParamsWithSchema(fields, incoming) : incoming
  })()
  form.retryBackoffText = prettyJson(row.retry_backoff)
  form.clearCron = false
  form.clearParams = false
  visible.value = true
}

async function onSubmit() {
  if (!form.name.trim() || (!editing.value && !form.code.trim())) {
    ElMessage.warning('请填写编码和名称')
    return
  }
  let defaultParams
  try {
    defaultParams = paramsEditor.value?.validate() ?? null
  } catch {
    return
  }
  saving.value = true
  try {
    if (editing.value) {
      const body: PatchScheduleInput = {
        version: editing.value.version,
        name: form.name.trim(),
        enabled: form.enabled,
        manual_enabled: form.manual_enabled,
        timezone: form.timezone || undefined,
        concurrency_policy: concurrencyLocked.value ? undefined : form.concurrency_policy || undefined,
        concurrency_scope: concurrencyLocked.value ? undefined : form.concurrency_scope || undefined,
        max_concurrency: concurrencyLocked.value ? undefined : form.max_concurrency,
        queue_max: form.queue_max,
        misfire_threshold_seconds: form.misfire_threshold_seconds,
        dispatch_strategy: form.dispatch_strategy || undefined,
      }
      if (form.clearCron) body.clear_cron_expression = true
      else if (form.cron_expression) body.cron_expression = form.cron_expression
      if (form.clearParams) body.clear_default_params = true
      else if (defaultParams) body.default_params = defaultParams
      await schedulesApi.patch(props.serviceId, props.jobId, editing.value.id, body)
      ElMessage.success('已保存（版本号已递增）')
    } else {
      const body: CreateScheduleInput = {
        code: form.code.trim(),
        name: form.name.trim(),
        enabled: form.enabled,
        manual_enabled: form.manual_enabled,
        cron_expression: form.cron_expression || undefined,
        timezone: form.timezone || undefined,
        default_params: defaultParams ?? undefined,
        concurrency_policy: concurrencyLocked.value ? undefined : form.concurrency_policy || undefined,
        concurrency_scope: concurrencyLocked.value ? undefined : form.concurrency_scope || undefined,
        max_concurrency: concurrencyLocked.value ? undefined : form.max_concurrency,
        queue_max: form.queue_max,
        misfire_threshold_seconds: form.misfire_threshold_seconds,
        dispatch_strategy: form.dispatch_strategy || undefined,
      }
      await schedulesApi.create(props.serviceId, props.jobId, body)
      ElMessage.success('已创建')
    }
    visible.value = false
    await fetchList()
    emit('updated')
  } catch (err) {
    if (await handleConflict(err, fetchList)) {
      visible.value = false
      return
    }
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function toggleEnabled(row: ScheduleView, value: boolean) {
  try {
    const updated = await schedulesApi.patch(props.serviceId, props.jobId, row.id, {
      version: row.version,
      enabled: value,
    })
    Object.assign(row, updated)
    ElMessage.success(value ? '已启用' : '已停用')
  } catch (err) {
    if (await handleConflict(err, fetchList)) return
    toastError(err, '更新失败')
  }
}

async function onDelete(row: ScheduleView) {
  const mode = await confirmDelete(row.name)
  if (!mode) return
  try {
    await schedulesApi.remove(props.serviceId, props.jobId, row.id, mode === 'hard')
    ElMessage.success(mode === 'hard' ? '已永久删除' : '已停用')
    await fetchList()
  } catch (err) {
    toastError(err, '删除失败')
  }
}

onMounted(() => {
  void fetchList()
})
</script>

<style scoped>
.name { font-weight: 600; }
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
.cron-bar { margin-bottom: 16px; padding: 16px 18px; }
.cron-hint { margin-top: 6px; line-height: 1.5; }
.schedule-desc :deep(.el-descriptions__label) {
  font-weight: 500;
}
.req::before {
  content: '*';
  margin-right: 4px;
  color: var(--el-color-danger);
}
.full { width: 100%; }
</style>
