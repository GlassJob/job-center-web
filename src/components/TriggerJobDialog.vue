<template>
  <el-dialog
    :model-value="modelValue"
    width="760px"
    destroy-on-close
    align-center
    class="trigger-dialog"
    @close="emit('update:modelValue', false)"
  >
    <template #header>
      <div class="dialog-head">
        <div class="title-row">
          <div class="job">{{ jobName || '任务' }}</div>
          <div v-if="serviceName" class="trail">
            <span class="trail-k">所属服务</span>
            <span class="trail-v">{{ serviceName }}</span>
          </div>
        </div>
      </div>
    </template>

    <div class="trigger-body">
      <el-form class="trigger-meta" label-width="108px" label-position="left" @submit.prevent>
        <el-form-item label="指定实例">
          <el-select
            v-model="instanceId"
            clearable
            filterable
            allow-create
            default-first-option
            placeholder="可选，优先列出已注册该任务的在线实例"
            style="width: 100%"
          >
            <el-option
              v-for="item in instanceOptions"
              :key="item.id"
              :label="instanceLabel(item)"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="预填来源" class="is-last">
          <el-select
            v-model="prefillId"
            clearable
            filterable
            placeholder="选择调度或最近一次执行"
            style="width: 100%"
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
            <el-option-group v-if="recent.length" label="最近执行">
              <el-option
                v-for="item in recent"
                :key="item.id"
                :label="executionLabel(item)"
                :value="`execution:${item.id}`"
              />
            </el-option-group>
          </el-select>
        </el-form-item>
      </el-form>

      <SchemaParamsForm
        ref="paramsEditor"
        v-model="params"
        :schema="paramsSchema"
        title="执行参数"
        :hint="paramsHint"
      />
    </div>

    <template #footer>
      <el-button @click="emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="triggering" @click="onTrigger">触发执行</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { executionsApi, instancesApi, schedulesApi } from '@/api'
import type { ExecutionView, InstanceView, JsonObject, ScheduleView } from '@/api/types'
import SchemaParamsForm from '@/components/SchemaParamsForm.vue'
import { useSessionStore } from '@/stores/session'
import { toastError } from '@/utils/feedback'
import { paramsWithSchemaDefaults } from '@/utils/paramsSchema'
import { statusLabel } from '@/utils/status'
import { formatTime } from '@/utils/time'
import { ElMessage } from 'element-plus'
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  modelValue: boolean
  serviceId: string
  jobId: string
  jobName?: string
  serviceName?: string
  paramsSchema?: JsonObject | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  triggered: [payload: { executionId: string; replay: boolean }]
}>()

const session = useSessionStore()
const schedules = ref<ScheduleView[]>([])
const recent = ref<ExecutionView[]>([])
const instances = ref<InstanceView[]>([])
const prefillId = ref('')
const params = ref<JsonObject>({})
const instanceId = ref('')
const triggering = ref(false)
const paramsEditor = ref<InstanceType<typeof SchemaParamsForm>>()

const paramsHint = computed(() => {
  const schema = props.paramsSchema
  if (!schema || Array.isArray(schema)) return '无结构声明，可直接编辑 JSON'
  const properties = schema.properties
  if (
    properties &&
    typeof properties === 'object' &&
    !Array.isArray(properties) &&
    Object.keys(properties).length > 0
  ) {
    return '按任务声明的结构填写'
  }
  return '无结构声明，可直接编辑 JSON'
})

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

function executionLabel(item: ExecutionView) {
  const id = item.id.length > 8 ? `${item.id.slice(0, 8)}…` : item.id
  return `${statusLabel(item.status)} · ${formatTime(item.created_at, false)} · ${id}`
}

function emptyParams(): JsonObject {
  return paramsWithSchemaDefaults(props.paramsSchema)
}

function paramsFromPrefill(raw: unknown): JsonObject {
  return paramsWithSchemaDefaults(props.paramsSchema, raw)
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
    const id = value.slice('execution:'.length)
    try {
      const exec = await executionsApi.get(props.serviceId, props.jobId, id)
      params.value = paramsFromPrefill(exec.params)
    } catch (err) {
      toastError(err, '读取执行参数失败')
    }
  }
}

async function load() {
  prefillId.value = ''
  params.value = emptyParams()
  instanceId.value = ''
  try {
    const res = await schedulesApi.list(props.serviceId, props.jobId, { page: 1, limit: 50 })
    schedules.value = res.list
  } catch {
    schedules.value = []
  }
  try {
    const res = await instancesApi.list(props.serviceId, { page: 1, limit: 100 })
    instances.value = res.list
  } catch {
    instances.value = []
  }
  try {
    const res = await executionsApi.listByJob(props.serviceId, props.jobId, { page: 1, limit: 20 })
    recent.value = res.list
  } catch {
    recent.value = []
  }
}

async function onTrigger() {
  let params
  try {
    params = await paramsEditor.value?.validate()
  } catch {
    return
  }
  triggering.value = true
  try {
    const result = await executionsApi.trigger(props.serviceId, props.jobId, {
      params: params ?? {},
      instance_id: instanceId.value.trim() || undefined,
    })
    session.rememberExecution({
      serviceId: props.serviceId,
      jobId: props.jobId,
      executionId: result.execution_id,
      status: result.status,
      message: result.message || (result.idempotent_replay ? '已打开已有执行' : ''),
      triggeredAt: new Date().toISOString(),
    })
    const replay = !!result.idempotent_replay
    ElMessage.success(replay ? '已打开已有执行' : '已触发')
    emit('update:modelValue', false)
    // 确认跳转交给父页面，避免本弹窗 destroy-on-close 冲掉 MessageBox
    emit('triggered', { executionId: result.execution_id, replay })
  } catch (err) {
    toastError(err, '触发失败')
  } finally {
    triggering.value = false
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void load()
  },
)
</script>

<style scoped>
.dialog-head {
  padding-right: 28px;
}
.title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.job {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.3;
}
.trail {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #f5f6fb;
  border: 1px solid var(--jc-border);
  font-size: 12px;
  line-height: 18px;
}
.trail-k {
  color: var(--jc-text-muted);
}
.trail-v {
  color: var(--jc-text);
  font-weight: 600;
}

.trigger-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.trigger-meta {
  margin: 0;
  padding: 4px 2px 0;
}

.trigger-meta :deep(.el-form-item) {
  margin-bottom: 14px;
}

.trigger-meta :deep(.el-form-item.is-last) {
  margin-bottom: 0;
}

.trigger-meta :deep(.el-form-item__label) {
  color: var(--jc-text-secondary);
}
</style>

<style>
/* dialog 本体无 scoped：收紧内容区内边距，参数区可滚动 */
.trigger-dialog.el-dialog {
  max-height: min(88vh, 920px);
  display: flex;
  flex-direction: column;
  margin: 0 auto;
}
.trigger-dialog .el-dialog__header {
  padding: 16px 20px 10px;
  margin-right: 0;
}
.trigger-dialog .el-dialog__body {
  padding: 8px 20px 4px;
  overflow: auto;
  flex: 1 1 auto;
  min-height: 0;
}
.trigger-dialog .el-dialog__footer {
  padding: 12px 20px 16px;
  border-top: 1px solid var(--jc-border);
}
</style>
