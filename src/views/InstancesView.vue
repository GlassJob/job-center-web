<template>
  <div class="jc-page">
    <PageHeader title="执行器" description="查看各服务下执行器的在线状态、心跳和宿主机信息。">
      <el-button :loading="loading" @click="fetchList">刷新</el-button>
    </PageHeader>

    <el-alert
      v-if="scopeMissing"
      type="warning"
      show-icon
      :closable="false"
      title="当前客户端缺少「实例查看」权限，执行器列表可能不完整。请在「API 客户端」中勾选该权限。"
    />
    <el-alert
      v-if="unhealthyLimited"
      type="info"
      show-icon
      :closable="false"
      title="非在线筛选会在当前搜索条件下检查前 100 条执行器。"
    />

    <div class="jc-card table-card">
      <div class="jc-toolbar">
        <el-select
          v-model="serviceId"
          clearable
          filterable
          placeholder="全部服务"
          style="width: 220px"
        >
          <el-option
            v-for="item in services"
            :key="item.id"
            :label="`${item.name} (${item.code})`"
            :value="item.id"
          />
        </el-select>
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索执行器、主机名或 IP"
          style="width: 240px"
        />
        <div class="jc-chips">
          <button
            v-for="item in healthChips"
            :key="item.value"
            type="button"
            class="jc-chip"
            :class="{ 'is-on': health === item.value }"
            @click="health = item.value"
          >
            {{ item.label }}
          </button>
        </div>
        <el-select v-model="status" clearable placeholder="具体状态" style="width: 150px">
          <el-option v-for="item in INSTANCE_STATUSES" :key="item" :label="statusLabel(item)" :value="item" />
        </el-select>
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goDetail">
        <el-table-column label="执行器" min-width="200">
          <template #default="{ row }">
            <div class="name">{{ row.instance_key || row.id }}</div>
            <div class="jc-code">{{ row.id }}</div>
          </template>
        </el-table-column>
        <el-table-column label="服务" min-width="150">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$router.push(`/services/${row.service_id}?tab=instances`)">
              {{ row.service_name || row.service_code || '服务' }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }"><StatusTag :status="row.status" /></template>
        </el-table-column>
        <el-table-column label="注册" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <div v-for="item in rejectedIssues(row)" :key="`${item.job_code}-${item.code}`" class="reject">
              {{ item.job_code || '任务' }} 未注册：{{ item.message || item.code }}
            </div>
            <span v-if="!rejectedIssues(row).length" class="jc-muted">正常</span>
          </template>
        </el-table-column>
        <el-table-column label="主机 / IP" min-width="180">
          <template #default="{ row }">
            <div>{{ row.hostname || '—' }}</div>
            <div class="jc-code">{{ row.ip_address || '—' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="运行时" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">
            {{ [row.language, row.runtime_version, row.sdk_version].filter(Boolean).join(' · ') || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="最近心跳" width="120">
          <template #default="{ row }">
            <TimeText :value="row.last_heartbeat_at" />
          </template>
        </el-table-column>
        <el-table-column label="并发" width="100">
          <template #default="{ row }">
            {{ row.running_count ?? 0 }} / {{ row.max_concurrency ?? '—' }}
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
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { instancesApi, servicesApi } from '@/api'
import { INSTANCE_STATUSES } from '@/api/types'
import type { InstanceView, RegisterIssue, ServiceDetail } from '@/api/types'
import { ApiError } from '@/api/client'
import { toastError } from '@/utils/feedback'
import { statusLabel } from '@/utils/status'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import TimeText from '@/components/TimeText.vue'

const healthChips = [
  { value: 'all', label: '全部' },
  { value: 'online', label: '在线' },
  { value: 'unhealthy', label: '非在线' },
] as const

type HealthFilter = (typeof healthChips)[number]['value']

const route = useRoute()
const router = useRouter()
const services = ref<ServiceDetail[]>([])
const list = ref<InstanceView[]>([])
const total = ref(0)
const loading = ref(false)
const scopeMissing = ref(false)
const unhealthyLimited = ref(false)
const serviceId = ref('')
const keyword = ref('')
const status = ref('')
const health = ref<HealthFilter>('all')
const page = ref(1)
const limit = ref(20)
const hydrating = ref(true)

let keywordTimer: number | undefined
let unhealthyRows: InstanceView[] | null = null
let unhealthyKey = ''

function qstr(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function writeQuery() {
  const query: Record<string, string> = {}
  if (serviceId.value) query.service = serviceId.value
  const q = keyword.value.trim()
  if (q) query.q = q
  if (status.value) query.status = status.value
  if (health.value !== 'all') query.health = health.value
  if (page.value > 1) query.page = String(page.value)
  void router.replace({ query })
}

function serverStatus(): string | undefined {
  if (status.value) return status.value
  if (health.value === 'online') return 'ONLINE'
  return undefined
}

async function fetchList() {
  loading.value = true
  writeQuery()
  try {
    const filters = {
      keyword: keyword.value.trim() || undefined,
      service_id: serviceId.value || undefined,
      status: serverStatus(),
    }
    const localUnhealthy = health.value === 'unhealthy' && !status.value
    if (localUnhealthy) {
      const key = `${filters.keyword || ''}|${filters.service_id || ''}`
      if (unhealthyKey !== key || !unhealthyRows) {
        const res = await instancesApi.listGlobal({ page: 1, limit: 100, ...filters })
        unhealthyKey = key
        unhealthyRows = res.list.filter((item) => item.status !== 'ONLINE')
        unhealthyLimited.value = res.total > res.list.length
      }
      total.value = unhealthyRows.length
      const start = (page.value - 1) * limit.value
      list.value = unhealthyRows.slice(start, start + limit.value)
      scopeMissing.value = false
      return
    }
    unhealthyRows = null
    unhealthyKey = ''
    unhealthyLimited.value = false
    const res = await instancesApi.listGlobal({
      page: page.value,
      limit: limit.value,
      ...filters,
    })
    list.value = res.list
    total.value = res.total
    scopeMissing.value = false
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    scopeMissing.value = err instanceof ApiError && err.httpStatus === 403 || message.includes('job.instance.view')
    if (!scopeMissing.value) toastError(err, '加载执行器失败')
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function queueFetch(resetPage: boolean) {
  if (hydrating.value) return
  unhealthyRows = null
  if (resetPage && page.value !== 1) {
    page.value = 1
    return
  }
  void fetchList()
}

function rejectedIssues(row: InstanceView): RegisterIssue[] {
  return (row.register_issues || []).filter((item) => item.kind === 'rejected')
}

function goDetail(row: InstanceView) {
  void router.push(`/services/${row.service_id}/instances/${row.id}`)
}

watch([serviceId, status, health], () => queueFetch(true))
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
  serviceId.value = qstr(route.query.service)
  keyword.value = qstr(route.query.q)
  status.value = qstr(route.query.status)
  const h = qstr(route.query.health)
  if (h === 'online' || h === 'unhealthy') health.value = h
  const nextPage = Number(route.query.page)
  if (Number.isFinite(nextPage) && nextPage > 0) page.value = nextPage
  try {
    services.value = (await servicesApi.list({ page: 1, limit: 100 })).list
  } catch {
    services.value = []
  }
  await fetchList()
  hydrating.value = false
})

onUnmounted(() => {
  if (keywordTimer) window.clearTimeout(keywordTimer)
})
</script>

<style scoped>
.table-card { padding: 16px 16px 8px; }
.name { font-weight: 600; }
.reject { color: var(--el-color-danger); }
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
</style>
