<template>
  <div class="exec-panel">
    <div class="jc-card form-card">
      <h3 class="jc-section-title">手动触发</h3>
      <p class="hint">可以从调度的默认参数，或最近一次执行的参数预填，触发后跳转到执行详情。</p>
      <el-form label-width="120px">
        <el-form-item label="预填参数来源">
          <el-select
            v-model="prefillId"
            clearable
            filterable
            placeholder="选择调度或最近一次执行"
            style="width: 420px"
            @change="applyPrefill"
          >
            <el-option-group v-if="schedules.length" label="调度">
              <el-option
                v-for="item in schedules"
                :key="item.id"
                :label="`${item.name} (${item.code})`"
                :value="`schedule:${item.id}`"
              />
            </el-option-group>
            <el-option-group v-if="recentList.length" label="最近执行">
              <el-option
                v-for="item in recentList"
                :key="item.id"
                :label="executionLabel(item)"
                :value="`execution:${item.id}`"
              />
            </el-option-group>
          </el-select>
        </el-form-item>
        <el-form-item label="参数">
          <SchemaParamsForm ref="paramsEditor" v-model="params" :schema="paramsSchema" label="参数" />
        </el-form-item>
        <el-form-item label="幂等键">
          <el-input v-model="idempotencyKey" placeholder="可选，幂等键" />
        </el-form-item>
        <el-form-item label="指定实例">
          <el-select
            v-model="instanceId"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="可选，优先列出已注册该任务的在线实例"
            style="width: 360px"
          >
            <el-option
              v-for="item in instanceOptions"
              :key="item.id"
              :label="instanceLabel(item)"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="triggering" @click="onTrigger">触发执行</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="jc-card form-card">
      <div class="list-head">
        <h3 class="jc-section-title">最近执行</h3>
        <el-button link type="primary" :loading="loadingList" @click="loadRecent">刷新</el-button>
      </div>
      <el-empty v-if="!loadingList && recentList.length === 0" description="还没有执行记录" />
      <el-table v-else v-loading="loadingList" :data="recentList" @row-click="(row: ExecutionView) => go(row.id)">
        <el-table-column label="执行 ID" min-width="220">
          <template #default="{ row }"><span class="clickable-id">{{ row.id }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="触发" width="120">
          <template #default="{ row }">{{ enumLabel(row.trigger_type, TRIGGER_TYPE_LABELS) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="180">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="实例" min-width="140">
          <template #default="{ row }">
            {{ row.attempt?.instance_key || row.attempt?.instance_id || '—' }}
          </template>
        </el-table-column>
      </el-table>
    </div>

    <div class="jc-card form-card">
      <h3 class="jc-section-title">按 ID 查看</h3>
      <div class="lookup">
        <el-input v-model="lookupId" placeholder="输入执行 ID（ULID）" @keyup.enter="onLookup" />
        <el-button type="primary" @click="onLookup">查看</el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { executionsApi, instancesApi, schedulesApi } from '@/api'
import type { ExecutionView, InstanceView, JsonObject, ScheduleView } from '@/api/types'
import { toastError } from '@/utils/feedback'
import { TRIGGER_TYPE_LABELS, enumLabel } from '@/utils/labels'
import { statusLabel } from '@/utils/status'
import { formatTime } from '@/utils/time'
import { useSessionStore } from '@/stores/session'
import SchemaParamsForm from '@/components/SchemaParamsForm.vue'
import StatusTag from '@/components/StatusTag.vue'
import { mergeParamsWithSchema, paramsFromUnknown, parseParamsSchema, schemaDefaultParams } from '@/utils/paramsSchema'

const props = defineProps<{ serviceId: string; jobId: string; paramsSchema?: JsonObject | null }>()
const router = useRouter()
const session = useSessionStore()
const schedules = ref<ScheduleView[]>([])
const instances = ref<InstanceView[]>([])
const recentList = ref<ExecutionView[]>([])
const loadingList = ref(false)
const prefillId = ref('')
const params = ref<JsonObject>({})
const idempotencyKey = ref('')
const instanceId = ref('')
const lookupId = ref('')
const triggering = ref(false)
const paramsEditor = ref<InstanceType<typeof SchemaParamsForm>>()

const instanceOptions = computed(() => {
  const registered = instances.value.filter((item) =>
    (item.jobs || []).some((job) => job.job_id === props.jobId),
  )
  const rest = instances.value.filter((item) => !registered.includes(item))
  const ranked = (list: InstanceView[]) =>
    [...list].sort((a, b) => Number(b.status === 'ONLINE') - Number(a.status === 'ONLINE'))
  return [...ranked(registered), ...ranked(rest)]
})

function instanceLabel(item: InstanceView) {
  const bits = [item.instance_key || item.id]
  if (item.hostname) bits.push(item.hostname)
  if (item.status) bits.push(item.status)
  return bits.join(' · ')
}

async function loadSchedules() {
  try {
    const res = await schedulesApi.list(props.serviceId, props.jobId, { page: 1, limit: 50 })
    schedules.value = res.list
  } catch {
    schedules.value = []
  }
}

async function loadInstances() {
  try {
    const res = await instancesApi.list(props.serviceId, { page: 1, limit: 100 })
    instances.value = res.list
  } catch {
    instances.value = []
  }
}

async function loadRecent() {
  loadingList.value = true
  try {
    const res = await executionsApi.listByJob(props.serviceId, props.jobId, { page: 1, limit: 20 })
    recentList.value = res.list
  } catch (err) {
    toastError(err, '加载执行列表失败')
    recentList.value = []
  } finally {
    loadingList.value = false
  }
}

function executionLabel(item: ExecutionView) {
  const id = item.id.length > 8 ? `${item.id.slice(0, 8)}…` : item.id
  return `${statusLabel(item.status)} · ${formatTime(item.created_at, false)} · ${id}`
}

function emptyParams(): JsonObject {
  const fields = parseParamsSchema(props.paramsSchema)
  return fields ? schemaDefaultParams(fields) : {}
}

function paramsFromPrefill(raw: unknown): JsonObject {
  const fields = parseParamsSchema(props.paramsSchema)
  const incoming = paramsFromUnknown(raw)
  return fields ? mergeParamsWithSchema(fields, incoming) : incoming
}

async function applyPrefill(value: string) {
  if (!value) {
    params.value = emptyParams()
    return
  }
  if (value.startsWith('schedule:')) {
    const sch = schedules.value.find((item) => item.id === value.slice('schedule:'.length))
    params.value = paramsFromPrefill(sch?.default_params)
    return
  }
  if (value.startsWith('execution:')) {
    try {
      const exec = await executionsApi.get(props.serviceId, props.jobId, value.slice('execution:'.length))
      params.value = paramsFromPrefill(exec.params)
    } catch (err) {
      toastError(err, '读取执行参数失败')
    }
  }
}

function go(executionId: string) {
  void router.push(
    `/services/${props.serviceId}/jobs/${props.jobId}/executions/${executionId}`,
  )
}

function onLookup() {
  const id = lookupId.value.trim()
  if (!id) {
    ElMessage.warning('请输入执行 ID')
    return
  }
  go(id)
}

async function onTrigger() {
  let params
  try {
    params = paramsEditor.value?.validate()
  } catch {
    return
  }
  triggering.value = true
  try {
    const result = await executionsApi.trigger(props.serviceId, props.jobId, {
      params: params ?? {},
      idempotency_key: idempotencyKey.value.trim() || undefined,
      instance_id: instanceId.value.trim() || undefined,
    })
    session.rememberExecution({
      serviceId: props.serviceId,
      jobId: props.jobId,
      executionId: result.execution_id,
      status: result.status,
      message: result.message || (result.idempotent_replay ? '幂等重放' : ''),
      triggeredAt: new Date().toISOString(),
    })
    ElMessage.success(result.idempotent_replay ? '命中幂等，已打开原执行' : '已触发')
    void loadRecent()
    go(result.execution_id)
  } catch (err) {
    toastError(err, '触发失败')
  } finally {
    triggering.value = false
  }
}

watch(
  () => [props.serviceId, props.jobId] as const,
  () => {
    prefillId.value = ''
    params.value = emptyParams()
  },
  { immediate: true },
)

onMounted(() => {
  void loadSchedules()
  void loadInstances()
  void loadRecent()
})
</script>

<style scoped>
.exec-panel { display: flex; flex-direction: column; gap: 16px; padding-top: 8px; }
.form-card { padding: 16px 18px 18px; border: 1px solid var(--jc-border); box-shadow: none; }
.hint { margin: -4px 0 12px; color: var(--jc-text-secondary); font-size: 13px; }
.lookup { display: flex; gap: 8px; max-width: 560px; }
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.list-head .jc-section-title { margin: 0; }
.clickable-id { font-family: var(--jc-font-mono, monospace); cursor: pointer; }
</style>
