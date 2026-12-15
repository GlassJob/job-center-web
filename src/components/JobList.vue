<template>
  <div class="job-list">
    <div class="charts-row">
      <div v-loading="statsLoading" class="jc-card chart-card chart-trend">
        <div class="chart-head">
          <h3>执行趋势</h3>
          <div class="chart-tools">
            <span class="jc-muted">{{ trendHint }}</span>
            <DateTimeRangeFilter v-model="range" :clearable="false" width="320px" />
          </div>
        </div>
        <EChart :option="trendOption" height="260px" />
      </div>
      <div v-loading="statsLoading" class="jc-card chart-card chart-pie">
        <div class="chart-head">
          <h3>最近执行分布</h3>
          <span class="jc-muted">{{ distHint }}</span>
        </div>
        <EChart :option="distOption" height="260px" />
      </div>
    </div>

    <el-alert
      v-if="variant === 'global' && scheduleLimited"
      class="schedule-alert"
      type="info"
      show-icon
      :closable="false"
      title="调度筛选会在当前搜索条件下检查前 100 条任务。"
    />

    <div :class="frameClass">
      <DirectoryTree
        v-if="showTree"
        :nodes="directories"
        v-model="directoryId"
        @create="onCreateDirectory"
        @rename="onRenameDirectory"
        @remove="onRemoveDirectory"
      />
      <div :class="variant === 'global' ? 'split-main' : 'job-main'">
        <div class="jc-toolbar">
          <ServicePicker v-if="showServicePicker" v-model="pickedServiceId" />
          <el-input
            v-if="variant === 'global'"
            v-model="keyword"
            clearable
            placeholder="搜索任务名称、编码或处理器"
            style="width: 260px"
          />
          <el-input
            v-else
            v-model="keyword"
            clearable
            placeholder="搜索任务"
            @keyup.enter="queueFetch(true)"
            @clear="queueFetch(true)"
          />
          <div v-if="variant === 'global'" class="jc-chips">
            <button
              v-for="item in enabledChips"
              :key="item.value"
              type="button"
              class="jc-chip"
              :class="{ 'is-on': enabled === item.value }"
              @click="enabled = item.value"
            >
              {{ item.label }}
            </button>
          </div>
          <el-select
            v-if="variant === 'global'"
            v-model="jobStatus"
            clearable
            placeholder="注册状态"
            style="width: 140px"
          >
            <el-option label="已注册" value="ACTIVE" />
            <el-option label="失联" value="ORPHANED" />
            <el-option label="已停用" value="DISABLED" />
          </el-select>
          <template v-else>
            <el-select v-model="jobStatus" clearable placeholder="状态" style="width: 140px">
              <el-option label="启用" value="ACTIVE" />
              <el-option label="停用" value="DISABLED" />
            </el-select>
            <el-select v-model="enabled" clearable placeholder="是否启用" style="width: 140px">
              <el-option label="启用" value="true" />
              <el-option label="停用" value="false" />
            </el-select>
            <el-button @click="queueFetch(true)">查询</el-button>
          </template>
          <el-select
            v-if="variant === 'global'"
            v-model="scheduleState"
            clearable
            placeholder="调度"
            style="width: 150px"
          >
            <el-option label="有启用中的调度" value="on" />
            <el-option label="无启用调度" value="off" />
          </el-select>
          <span class="jc-toolbar-spacer" />
          <span v-if="variant === 'global'" class="jc-muted">共 {{ total }} 条</span>
          <el-button v-if="manageable" type="primary" @click="openCreate">新建任务</el-button>
        </div>

        <el-table v-if="variant === 'global'" v-loading="loading" :data="list" @row-click="goDetail">
          <el-table-column label="服务" min-width="160">
            <template #default="{ row }">
              <el-button link type="primary" @click.stop="goService(row.service_id)">
                {{ row.service_name || row.service_code || '服务' }}
              </el-button>
              <div class="jc-code">{{ row.service_code }}</div>
            </template>
          </el-table-column>
          <el-table-column label="任务" min-width="220">
            <template #default="{ row }">
              <div class="name">{{ row.name }}</div>
              <div class="jc-code">{{ row.code }}</div>
            </template>
          </el-table-column>
          <el-table-column label="启用" width="80">
            <template #default="{ row }">
              <el-switch
                :model-value="row.enabled"
                @click.stop
                @change="(v: boolean) => toggleEnabled(row, v)"
              />
            </template>
          </el-table-column>
          <el-table-column label="目录" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.directory_path || '未归类' }}</template>
          </el-table-column>
          <el-table-column label="调度" min-width="200">
            <template #default="{ row }">
              <div>{{ scheduleSummary(row.schedules) }}</div>
              <div class="jc-muted">{{ scheduleStateText(row.schedules) }}</div>
            </template>
          </el-table-column>
          <el-table-column label="下次触发" width="140">
            <template #default="{ row }">
              <TimeText :value="primarySchedule(row.schedules)?.next_fire_at" />
            </template>
          </el-table-column>
          <el-table-column label="最近执行" width="170">
            <template #default="{ row }">
              <button
                v-if="row.last_execution_id"
                type="button"
                class="last-exec"
                @click.stop="goExecution(row)"
              >
                <StatusTag :status="row.last_execution_status" />
                <TimeText :value="row.last_execution_at" />
              </button>
              <span v-else class="placeholder">—</span>
            </template>
          </el-table-column>
          <el-table-column label="处理器" min-width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.handler || '—' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click.stop="openTrigger(row)">执行一次</el-button>
              <el-button link type="primary" @click.stop="goDetail(row)">详情</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-table v-else v-loading="loading" :data="list" @row-click="goDetail">
          <el-table-column label="任务" min-width="220">
            <template #default="{ row }">
              <div class="name">{{ row.name }}</div>
              <div class="jc-code">{{ row.code }}</div>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="110">
            <template #default="{ row }"><StatusTag :status="row.status" /></template>
          </el-table-column>
          <el-table-column label="启用" width="80">
            <template #default="{ row }">
              <el-switch
                :model-value="row.enabled"
                @click.stop
                @change="(v: boolean) => toggleEnabled(row, v)"
              />
            </template>
          </el-table-column>
          <el-table-column label="最近执行" width="170">
            <template #default="{ row }">
              <button
                v-if="row.last_execution_id"
                type="button"
                class="last-exec"
                @click.stop="goExecution(row)"
              >
                <StatusTag :status="row.last_execution_status" />
                <TimeText :value="row.last_execution_at" />
              </button>
              <span v-else class="placeholder">—</span>
            </template>
          </el-table-column>
          <el-table-column label="目录" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ row.directory_path || '未归类' }}</template>
          </el-table-column>
          <el-table-column label="超时(秒)" width="100" prop="default_timeout_seconds" />
          <el-table-column label="处理器" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ row.handler || '—' }}</template>
          </el-table-column>
          <el-table-column label="更新时间" width="180">
            <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="210" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click.stop="openTrigger(row)">执行一次</el-button>
              <el-button v-if="manageable" link type="primary" @click.stop="openEdit(row)">编辑</el-button>
              <el-button v-if="manageable" link type="danger" @click.stop="onDelete(row)">删除</el-button>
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

    <el-dialog v-if="manageable" v-model="editorVisible" :title="editing ? '编辑任务' : '新建任务'" width="560px">
      <el-form label-width="120px">
        <el-form-item v-if="!editing" label="编码" required>
          <el-input v-model="form.code" placeholder="任务唯一编码" />
        </el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" />
        </el-form-item>
        <el-form-item label="目录">
          <el-select v-model="form.directory_id" clearable filterable placeholder="未归类" style="width: 100%">
            <el-option v-for="item in directories" :key="item.id" :label="item.path || item.name" :value="item.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editorVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">保存</el-button>
      </template>
    </el-dialog>

    <TriggerJobDialog
      v-model="triggerVisible"
      :service-id="triggerTarget?.service_id || effectiveServiceId"
      :job-id="triggerTarget?.id || ''"
      :job-name="triggerTarget?.name"
      :service-name="triggerTarget?.service_name || triggerTarget?.service_code"
      :params-schema="triggerTarget?.params_schema"
      @triggered="onTriggered"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { directoriesApi, jobsApi } from '@/api'
import type { DirectoryNode, JobStatsView, JobView, ScheduleSummary } from '@/api/types'
import { confirmAction, confirmDelete, confirmDisable, confirmViewExecution, toastError } from '@/utils/feedback'
import { emptyChartOption, executionTrendOption, triggerExecutionPieOption } from '@/utils/charts'
import { primarySchedule, scheduleSummary } from '@/utils/schedule'
import { formatTime, rangeLastDays } from '@/utils/time'
import DateTimeRangeFilter from '@/components/DateTimeRangeFilter.vue'
import DirectoryTree from '@/components/DirectoryTree.vue'
import EChart from '@/components/charts/EChart.vue'
import ServicePicker from '@/components/ServicePicker.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'
import TriggerJobDialog from '@/components/TriggerJobDialog.vue'

const enabledChips = [
  { value: '', label: '全部' },
  { value: 'true', label: '启用' },
  { value: 'false', label: '停用' },
]

const props = withDefaults(
  defineProps<{
    /** 传入后锁定该服务，不显示服务选择器。 */
    serviceId?: string
    /** global：跨服务列表；service：服务详情里的任务列表。 */
    variant?: 'global' | 'service'
    /** 新建、编辑、删除。服务详情为 true，菜单任务页为 false。 */
    manageable?: boolean
    /** 把筛选记到地址栏。只用于菜单任务页，避免改掉服务详情的 tab。 */
    syncQuery?: boolean
  }>(),
  {
    serviceId: '',
    variant: 'global',
    manageable: false,
    syncQuery: false,
  },
)

const emit = defineEmits<{
  loading: [value: boolean]
}>()

const route = useRoute()
const router = useRouter()
const list = ref<JobView[]>([])
const total = ref(0)
const loading = ref(false)
const statsLoading = ref(true)
const saving = ref(false)
const scheduleLimited = ref(false)
const stats = ref<JobStatsView | null>(null)
const pickedServiceId = ref('')
const directories = ref<DirectoryNode[]>([])
const directoryId = ref('')
const keyword = ref('')
const enabled = ref('')
const scheduleState = ref('')
const jobStatus = ref('')
const page = ref(1)
const limit = ref(20)
const range = ref<[string, string] | null>(rangeLastDays(7))
const triggerVisible = ref(false)
const triggerTarget = ref<JobView | null>(null)
const editorVisible = ref(false)
const editing = ref<JobView | null>(null)
const hydrating = ref(true)
const form = reactive({
  code: '',
  name: '',
  description: '',
  enabled: true,
  directory_id: '',
})

const serviceLocked = computed(() => !!props.serviceId)
const effectiveServiceId = computed(() => props.serviceId || pickedServiceId.value)
const showServicePicker = computed(() => props.variant === 'global' && !serviceLocked.value)
const showTree = computed(() => props.variant === 'service' || !!effectiveServiceId.value)
const frameClass = computed(() => (props.variant === 'global' ? 'jc-card table-card split' : 'job-split'))

const trendHint = computed(() =>
  props.variant === 'global' && scheduleState.value
    ? '按执行创建日；调度筛选统计全部命中任务'
    : '按执行创建日，与当前筛选一致',
)
const distHint = computed(() =>
  props.variant === 'global' && scheduleState.value
    ? '各任务最近一次执行；调度筛选统计全部命中任务'
    : '各任务最近一次执行，与当前筛选一致',
)

const trendOption = computed(() => {
  const days = stats.value?.days || []
  if (!days.some((day) => day.total > 0)) return emptyChartOption()
  return executionTrendOption(days)
})
const distOption = computed(() => {
  const counts = stats.value?.by_last_execution_status || {}
  if (!Object.values(counts).some((count) => count > 0)) return emptyChartOption()
  return triggerExecutionPieOption(counts)
})

let keywordTimer: number | undefined
let scheduleRows: JobView[] | null = null
let scheduleKey = ''
let listSeq = 0
let statsSeq = 0
let skipDirectoryWatch = false

watch(loading, (value) => emit('loading', value), { immediate: true })

function qstr(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function hydrate() {
  pickedServiceId.value = qstr(route.query.service)
  directoryId.value = qstr(route.query.directory)
  keyword.value = qstr(route.query.q)
  enabled.value = qstr(route.query.enabled)
  scheduleState.value = qstr(route.query.schedule)
  jobStatus.value = qstr(route.query.status)
  const nextPage = Number(route.query.page)
  const nextLimit = Number(route.query.limit)
  if (Number.isFinite(nextPage) && nextPage > 0) page.value = nextPage
  if ([10, 20, 50].includes(nextLimit)) limit.value = nextLimit
}

function writeQuery() {
  if (!props.syncQuery) return
  const query: Record<string, string> = {}
  if (effectiveServiceId.value && !serviceLocked.value) query.service = effectiveServiceId.value
  if (directoryId.value) query.directory = directoryId.value
  const q = keyword.value.trim()
  if (q) query.q = q
  if (enabled.value) query.enabled = enabled.value
  if (scheduleState.value) query.schedule = scheduleState.value
  if (jobStatus.value) query.status = jobStatus.value
  if (page.value > 1) query.page = String(page.value)
  if (limit.value !== 20) query.limit = String(limit.value)
  void router.replace({ query })
}

function scheduleStateText(schedules: ScheduleSummary[] | undefined) {
  const rows = schedules || []
  const on = rows.filter((item) => item.enabled).length
  if (!rows.length) return '未配置'
  if (!on) return '调度已停用'
  return on === rows.length ? '调度运行中' : `${on}/${rows.length} 条运行中`
}

function applySchedule(rows: JobView[]) {
  if (scheduleState.value === 'on') {
    return rows.filter((row) => (row.schedules || []).some((item) => item.enabled))
  }
  if (scheduleState.value === 'off') {
    return rows.filter((row) => !(row.schedules || []).some((item) => item.enabled))
  }
  return rows
}

function directoryParam(): string | undefined {
  if (!directoryId.value) return undefined
  if (directoryId.value === 'none') return ''
  return directoryId.value
}

function currentFilters() {
  return {
    keyword: keyword.value.trim() || undefined,
    service_id: effectiveServiceId.value || undefined,
    enabled: enabled.value || undefined,
    status: jobStatus.value || undefined,
    directory_id: directoryParam(),
    schedule: props.variant === 'global' && scheduleState.value ? scheduleState.value : undefined,
  }
}

function serviceOf(row: JobView) {
  return row.service_id || effectiveServiceId.value
}

async function fetchStats() {
  if (props.variant === 'service' && !props.serviceId) {
    stats.value = null
    statsLoading.value = false
    return
  }
  if (!range.value) {
    stats.value = null
    statsLoading.value = false
    return
  }
  const seq = ++statsSeq
  statsLoading.value = true
  try {
    const filters = currentFilters()
    const res = await jobsApi.stats({
      from: range.value[0],
      to: range.value[1],
      ...filters,
    })
    if (seq !== statsSeq) return
    stats.value = res
  } catch (err) {
    if (seq !== statsSeq) return
    stats.value = null
    toastError(err, '加载任务统计失败')
  } finally {
    if (seq === statsSeq) statsLoading.value = false
  }
}

async function fetchList() {
  if (props.variant === 'service' && !props.serviceId) {
    list.value = []
    total.value = 0
    return
  }
  const seq = ++listSeq
  loading.value = true
  writeQuery()
  try {
    const filters = currentFilters()
    const listQuery = {
      keyword: filters.keyword,
      service_id: props.variant === 'global' ? filters.service_id : undefined,
      enabled: filters.enabled,
      status: filters.status,
      directory_id: filters.directory_id,
    }
    if (props.variant === 'global' && scheduleState.value) {
      const key = `${listQuery.keyword || ''}|${listQuery.service_id || ''}|${listQuery.enabled || ''}|${listQuery.status || ''}|${listQuery.directory_id ?? ''}|${scheduleState.value}`
      if (scheduleKey !== key || !scheduleRows) {
        const res = await jobsApi.listGlobal({ page: 1, limit: 100, ...listQuery })
        if (seq !== listSeq) return
        scheduleKey = key
        scheduleRows = applySchedule(res.list)
        scheduleLimited.value = res.total > res.list.length
      }
      total.value = scheduleRows.length
      const start = (page.value - 1) * limit.value
      list.value = scheduleRows.slice(start, start + limit.value)
      return
    }
    scheduleRows = null
    scheduleKey = ''
    scheduleLimited.value = false
    const res =
      props.variant === 'service'
        ? await jobsApi.list(props.serviceId, {
            page: page.value,
            limit: limit.value,
            ...listQuery,
          })
        : await jobsApi.listGlobal({
            page: page.value,
            limit: limit.value,
            ...listQuery,
          })
    if (seq !== listSeq) return
    list.value = res.list
    total.value = res.total
  } catch (err) {
    if (seq !== listSeq) return
    toastError(err, '加载任务失败')
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

function queueFetch(resetPage: boolean) {
  if (hydrating.value) return
  scheduleRows = null
  void fetchStats()
  if (resetPage && page.value !== 1) {
    page.value = 1
    return
  }
  void fetchList()
}

async function reload() {
  scheduleRows = null
  await Promise.all([fetchList(), fetchStats()])
}

function goDetail(row: JobView) {
  const serviceId = serviceOf(row)
  if (!serviceId) return
  void router.push(`/services/${serviceId}/jobs/${row.id}`)
}

function goService(id: string) {
  void router.push(`/services/${id}`)
}

function goExecution(row: JobView) {
  if (!row.last_execution_id) return
  void router.push(`/services/${row.service_id}/jobs/${row.id}/executions/${row.last_execution_id}`)
}

function openTrigger(row: JobView) {
  triggerTarget.value = row
  triggerVisible.value = true
}

async function onTriggered(payload: { executionId: string; replay: boolean }) {
  const job = triggerTarget.value
  if (!job) return
  if (await confirmViewExecution(payload.replay)) {
    void router.push(
      `/services/${serviceOf(job)}/jobs/${job.id}/executions/${payload.executionId}`,
    )
  }
}

async function toggleEnabled(row: JobView, value: boolean) {
  if (!value) {
    const ok = await confirmDisable('job', row.name)
    if (!ok) return
  }
  try {
    await jobsApi.patch(serviceOf(row), row.id, { enabled: value })
    row.enabled = value
    ElMessage.success(value ? '已启用' : '已停用')
  } catch (err) {
    toastError(err, '更新失败')
  }
}

function openCreate() {
  editing.value = null
  form.code = ''
  form.name = ''
  form.description = ''
  form.enabled = true
  form.directory_id = directoryId.value && directoryId.value !== 'none' ? directoryId.value : ''
  editorVisible.value = true
}

function openEdit(row: JobView) {
  editing.value = row
  form.code = row.code
  form.name = row.name
  form.description = row.description || ''
  form.enabled = row.enabled
  form.directory_id = row.directory_id || ''
  editorVisible.value = true
}

async function onSubmit() {
  const serviceId = effectiveServiceId.value
  if (!serviceId) return
  if (!form.name.trim() || (!editing.value && !form.code.trim())) {
    ElMessage.warning('请填写编码和名称')
    return
  }
  if (editing.value?.enabled && !form.enabled) {
    const ok = await confirmDisable('job', editing.value.name)
    if (!ok) return
  }
  saving.value = true
  try {
    if (editing.value) {
      await jobsApi.patch(serviceId, editing.value.id, {
        name: form.name.trim(),
        description: form.description,
        enabled: form.enabled,
        directory_id: form.directory_id,
      })
    } else {
      await jobsApi.create(serviceId, {
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description,
        enabled: form.enabled,
        directory_id: form.directory_id || undefined,
      })
    }
    ElMessage.success('已保存')
    editorVisible.value = false
    await reload()
  } catch (err) {
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onDelete(row: JobView) {
  const mode = await confirmDelete(row.name, true, '在线执行器仍注册了该任务时无法删除。历史执行会保留。')
  if (!mode) return
  try {
    await jobsApi.remove(serviceOf(row), row.id, mode === 'hard')
    ElMessage.success(mode === 'hard' ? '已永久删除' : '已停用')
    await reload()
  } catch (err) {
    toastError(err, '删除失败')
  }
}

async function loadDirectories() {
  const serviceId = effectiveServiceId.value
  if (!serviceId) {
    directories.value = []
    return
  }
  try {
    directories.value = await directoriesApi.listJobs(serviceId)
  } catch (err) {
    toastError(err, '加载目录失败')
  }
}

async function onCreateDirectory(payload: { name: string; parent_id?: string }) {
  const serviceId = effectiveServiceId.value
  if (!serviceId) return
  try {
    await directoriesApi.createJob(serviceId, payload)
    ElMessage.success('已创建目录')
    await loadDirectories()
  } catch (err) {
    toastError(err, '创建目录失败')
  }
}

async function onRenameDirectory(payload: { id: string; name: string }) {
  const serviceId = effectiveServiceId.value
  if (!serviceId) return
  try {
    await directoriesApi.updateJob(serviceId, payload.id, { name: payload.name })
    ElMessage.success('已重命名')
    await loadDirectories()
    queueFetch(false)
  } catch (err) {
    toastError(err, '重命名失败')
  }
}

async function onRemoveDirectory(id: string) {
  const serviceId = effectiveServiceId.value
  if (!serviceId) return
  const ok = await confirmAction('只删除空目录。目录里还有子目录或任务时不会删除。', '删除目录')
  if (!ok) return
  try {
    await directoriesApi.removeJob(serviceId, id)
    ElMessage.success('已删除目录')
    if (directoryId.value === id) directoryId.value = ''
    await loadDirectories()
    queueFetch(false)
  } catch (err) {
    toastError(err, '删除目录失败')
  }
}

async function onServiceScopeChange(id: string, prev: string | undefined) {
  if (id !== prev && directoryId.value) {
    skipDirectoryWatch = true
    directoryId.value = ''
    await nextTick()
    skipDirectoryWatch = false
  }
  await loadDirectories()
  queueFetch(true)
}

watch(pickedServiceId, async (id, prev) => {
  if (hydrating.value || props.variant !== 'global' || serviceLocked.value) return
  await onServiceScopeChange(id, prev)
})

watch(
  () => props.serviceId,
  async (id, prev) => {
    if (hydrating.value || !id || id === prev) return
    await onServiceScopeChange(id, prev)
  },
)

watch([enabled, scheduleState, jobStatus], () => queueFetch(true))
watch(directoryId, () => {
  if (hydrating.value || skipDirectoryWatch) return
  queueFetch(true)
})
watch(keyword, () => {
  if (props.variant !== 'global' || hydrating.value) return
  if (keywordTimer) window.clearTimeout(keywordTimer)
  keywordTimer = window.setTimeout(() => queueFetch(true), 300)
})
watch(page, () => {
  if (hydrating.value) return
  void fetchList()
})
watch(limit, () => {
  if (hydrating.value) return
  if (props.variant === 'service' && page.value !== 1) {
    page.value = 1
    return
  }
  void fetchList()
})
watch(range, () => {
  if (hydrating.value) return
  void fetchStats()
})

onMounted(async () => {
  if (props.syncQuery) hydrate()
  await loadDirectories()
  await Promise.all([fetchList(), fetchStats()])
  hydrating.value = false
})

onUnmounted(() => {
  if (keywordTimer) window.clearTimeout(keywordTimer)
})

defineExpose({ reload })
</script>

<style scoped>
.charts-row {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 14px;
  margin-bottom: 14px;
}
@media (max-width: 1100px) {
  .charts-row { grid-template-columns: 1fr; }
}
.chart-card { padding: 10px 12px 12px; }
.chart-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 4px;
  padding: 0 4px;
}
.chart-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
.chart-tools {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}
.schedule-alert { margin-bottom: 14px; }
.split { display: flex; align-items: stretch; padding: 0; }
.split-main { flex: 1; min-width: 0; padding: 16px 16px 8px; }
.job-split { display: flex; align-items: stretch; min-width: 0; }
.job-main { flex: 1; min-width: 0; }
.name { font-weight: 600; }
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
.placeholder { color: var(--jc-text-muted); font-size: 12px; }
.last-exec {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.last-exec:hover :deep(.jc-status) {
  text-decoration: underline;
}
</style>
