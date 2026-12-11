<template>
  <div class="jc-page">
    <PageHeader title="任务" description="按服务、启用和注册状态搜索全部任务。筛选会记在地址栏里，刷新或分享链接后仍然有效。">
      <el-button :loading="loading" @click="fetchList">刷新</el-button>
    </PageHeader>

    <el-alert
      v-if="scheduleLimited"
      type="info"
      show-icon
      :closable="false"
      title="调度筛选会在当前搜索条件下检查前 100 条任务。"
    />

    <div class="jc-card table-card split">
      <DirectoryTree
        v-if="serviceId"
        :nodes="directories"
        v-model="directoryId"
        @create="onCreateDirectory"
        @rename="onRenameDirectory"
        @remove="onRemoveDirectory"
      />
      <div class="split-main">
      <div class="jc-toolbar">
        <ServicePicker v-model="serviceId" />
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索任务名称、编码或处理器"
          style="width: 260px"
        />
        <div class="jc-chips">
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
        <el-select v-model="jobStatus" clearable placeholder="注册状态" style="width: 140px">
          <el-option label="已注册" value="ACTIVE" />
          <el-option label="失联" value="ORPHANED" />
          <el-option label="已停用" value="DISABLED" />
        </el-select>
        <el-select v-model="scheduleState" clearable placeholder="调度" style="width: 150px">
          <el-option label="有启用中的调度" value="on" />
          <el-option label="无启用调度" value="off" />
        </el-select>
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goDetail">
        <el-table-column label="任务" min-width="220">
          <template #default="{ row }">
            <div class="name">{{ row.name }}</div>
            <div class="jc-code">{{ row.code }}</div>
          </template>
        </el-table-column>
        <el-table-column label="服务" min-width="160">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="goService(row.service_id)">
              {{ row.service_name || row.service_code || '服务' }}
            </el-button>
            <div class="jc-code">{{ row.service_code }}</div>
          </template>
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
        <el-table-column label="目录" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.directory_path || '未归类' }}</template>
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

    <TriggerJobDialog
      v-model="triggerVisible"
      :service-id="triggerTarget?.service_id || ''"
      :job-id="triggerTarget?.id || ''"
      :job-name="triggerTarget?.name"
      :service-name="triggerTarget?.service_name || triggerTarget?.service_code"
      :params-schema="triggerTarget?.params_schema"
      @triggered="onTriggered"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { directoriesApi, jobsApi } from '@/api'
import type { DirectoryNode, JobView, ScheduleSummary } from '@/api/types'
import { confirmAction, confirmViewExecution, toastError } from '@/utils/feedback'
import { primarySchedule, scheduleSummary } from '@/utils/schedule'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'
import TriggerJobDialog from '@/components/TriggerJobDialog.vue'
import DirectoryTree from '@/components/DirectoryTree.vue'
import ServicePicker from '@/components/ServicePicker.vue'

const enabledChips = [
  { value: '', label: '全部' },
  { value: 'true', label: '启用' },
  { value: 'false', label: '停用' },
]

const route = useRoute()
const router = useRouter()
const list = ref<JobView[]>([])
const total = ref(0)
const loading = ref(false)
const scheduleLimited = ref(false)
const serviceId = ref('')
const directories = ref<DirectoryNode[]>([])
const directoryId = ref('')
const keyword = ref('')
const enabled = ref('')
const scheduleState = ref('')
const jobStatus = ref('')
const page = ref(1)
const limit = ref(20)
const triggerVisible = ref(false)
const triggerTarget = ref<JobView | null>(null)
const hydrating = ref(true)

let keywordTimer: number | undefined
let scheduleRows: JobView[] | null = null
let scheduleKey = ''

function qstr(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function hydrate() {
  serviceId.value = qstr(route.query.service)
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
  const query: Record<string, string> = {}
  if (serviceId.value) query.service = serviceId.value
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
  const list = schedules || []
  const on = list.filter((item) => item.enabled).length
  if (!list.length) return '未配置'
  if (!on) return '调度已停用'
  return on === list.length ? '调度运行中' : `${on}/${list.length} 条运行中`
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

async function fetchList() {
  loading.value = true
  writeQuery()
  try {
    const filters = {
      keyword: keyword.value.trim() || undefined,
      service_id: serviceId.value || undefined,
      enabled: enabled.value || undefined,
      status: jobStatus.value || undefined,
      directory_id: directoryId.value === 'none' ? '' : directoryId.value || undefined,
    }
    if (scheduleState.value) {
      const key = `${filters.keyword || ''}|${filters.service_id || ''}|${filters.enabled || ''}|${filters.status || ''}|${filters.directory_id ?? ''}|${scheduleState.value}`
      if (scheduleKey !== key || !scheduleRows) {
        const res = await jobsApi.listGlobal({ page: 1, limit: 100, ...filters })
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
    const res = await jobsApi.listGlobal({
      page: page.value,
      limit: limit.value,
      ...filters,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载任务失败')
  } finally {
    loading.value = false
  }
}

function queueFetch(resetPage: boolean) {
  if (hydrating.value) return
  scheduleRows = null
  if (resetPage && page.value !== 1) {
    page.value = 1
    return
  }
  void fetchList()
}

function goDetail(row: JobView) {
  void router.push(`/services/${row.service_id}/jobs/${row.id}`)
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
      `/services/${job.service_id}/jobs/${job.id}/executions/${payload.executionId}`,
    )
  }
}

async function toggleEnabled(row: JobView, value: boolean) {
  try {
    await jobsApi.patch(row.service_id, row.id, { enabled: value })
    row.enabled = value
    ElMessage.success(value ? '已启用' : '已停用')
  } catch (err) {
    toastError(err, '更新失败')
  }
}

async function loadJobDirectories() {
  if (!serviceId.value) {
    directories.value = []
    return
  }
  try {
    directories.value = await directoriesApi.listJobs(serviceId.value)
  } catch (err) {
    toastError(err, '加载目录失败')
  }
}

async function onCreateDirectory(payload: { name: string; parent_id?: string }) {
  if (!serviceId.value) return
  try {
    await directoriesApi.createJob(serviceId.value, payload)
    ElMessage.success('已创建目录')
    await loadJobDirectories()
  } catch (err) {
    toastError(err, '创建目录失败')
  }
}

async function onRenameDirectory(payload: { id: string; name: string }) {
  if (!serviceId.value) return
  try {
    await directoriesApi.updateJob(serviceId.value, payload.id, { name: payload.name })
    ElMessage.success('已重命名')
    await loadJobDirectories()
    queueFetch(false)
  } catch (err) {
    toastError(err, '重命名失败')
  }
}

async function onRemoveDirectory(id: string) {
  if (!serviceId.value) return
  const ok = await confirmAction('只删除空目录。目录里还有子目录或任务时不会删除。', '删除目录')
  if (!ok) return
  try {
    await directoriesApi.removeJob(serviceId.value, id)
    ElMessage.success('已删除目录')
    if (directoryId.value === id) directoryId.value = ''
    await loadJobDirectories()
    queueFetch(false)
  } catch (err) {
    toastError(err, '删除目录失败')
  }
}

let skipDirectoryWatch = false
watch(serviceId, async (id, prev) => {
  if (hydrating.value) return
  if (id !== prev && directoryId.value) {
    skipDirectoryWatch = true
    directoryId.value = ''
    skipDirectoryWatch = false
  }
  await loadJobDirectories()
  queueFetch(true)
})
watch([enabled, scheduleState, jobStatus], () => queueFetch(true))
watch(directoryId, () => {
  if (hydrating.value || skipDirectoryWatch) return
  queueFetch(true)
})
watch(keyword, () => {
  if (hydrating.value) return
  if (keywordTimer) window.clearTimeout(keywordTimer)
  keywordTimer = window.setTimeout(() => queueFetch(true), 300)
})
watch([page, limit], () => {
  if (hydrating.value) return
  void fetchList()
})

onMounted(async () => {
  hydrate()
  await loadJobDirectories()
  await fetchList()
  hydrating.value = false
})

onUnmounted(() => {
  if (keywordTimer) window.clearTimeout(keywordTimer)
})
</script>

<style scoped>
.split { display: flex; align-items: stretch; padding: 0; }
.split-main { flex: 1; min-width: 0; padding: 16px 16px 8px; }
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
