<template>
  <div class="jc-page">
    <PageHeader title="服务" description="管理执行器 / 应用。列表会补充任务数和实例数，方便直接进入日常运维。">
      <el-button type="primary" @click="openCreate">新建服务</el-button>
    </PageHeader>

    <div class="jc-card table-card split">
      <DirectoryTree
        :nodes="directories"
        v-model="directoryId"
        @create="onCreateDirectory"
        @rename="onRenameDirectory"
        @remove="onRemoveDirectory"
      />
      <div class="split-main">
      <div class="jc-toolbar">
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索名称或编码"
          @keyup.enter="reload"
          @clear="reload"
        />
        <el-button @click="reload">查询</el-button>
        <span class="jc-toolbar-spacer" />
        <span class="jc-muted">共 {{ total }} 条</span>
      </div>

      <el-table v-loading="loading" :data="list" @row-click="goDetail">
        <el-table-column label="服务" min-width="220">
          <template #default="{ row }">
            <div class="name">{{ row.name }}</div>
            <div class="jc-code">{{ row.code }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <StatusTag :status="row.status" />
          </template>
        </el-table-column>
        <el-table-column label="目录" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.directory_path || '未归类' }}</template>
        </el-table-column>
        <el-table-column label="执行器" min-width="168">
          <template #default="{ row }">
            <button type="button" class="inst-counts" @click.stop="$router.push(`/services/${row.id}?tab=instances`)">
              <span v-for="item in instanceCountParts(row)" :key="item.key" class="inst-count">
                {{ item.label }} {{ item.count }}
              </span>
            </button>
          </template>
        </el-table-column>
        <el-table-column label="任务" width="90">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$router.push(`/jobs?service=${row.id}`)">
              {{ row.job_count ?? '—' }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="描述" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.description || '—' }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="180">
          <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="$router.push(`/jobs?service=${row.id}`)">任务</el-button>
            <el-button link type="primary" @click.stop="openEdit(row)">编辑</el-button>
            <el-button
              v-if="row.status === 'ACTIVE'"
              link
              type="primary"
              @click.stop="toggleStatus(row, 'DISABLED')"
            >停用</el-button>
            <el-button v-else link type="primary" @click.stop="toggleStatus(row, 'ACTIVE')">启用</el-button>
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
      </div>
    </div>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑服务' : '新建服务'" width="520px">
      <el-form label-width="88px">
        <el-form-item v-if="!editing" label="编码" required>
          <el-input v-model="form.code" placeholder="服务唯一编码，创建后不可改" />
        </el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="form.name" placeholder="显示名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="目录">
          <el-select v-model="form.directory_id" clearable filterable placeholder="未归类" style="width: 100%">
            <el-option v-for="item in directories" :key="item.id" :label="item.path || item.name" :value="item.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editing" label="状态">
          <el-select v-model="form.status" style="width: 180px">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="停用" value="DISABLED" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { directoriesApi, servicesApi } from '@/api'
import type { DirectoryNode, OverviewInstanceCounts, Service, ServiceDetail } from '@/api/types'
import { confirmAction, confirmDelete, confirmDisable, toastError } from '@/utils/feedback'
import { formatTime } from '@/utils/time'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import DirectoryTree from '@/components/DirectoryTree.vue'

const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const list = ref<ServiceDetail[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const keyword = ref('')
const directories = ref<DirectoryNode[]>([])
const directoryId = ref('')

const dialogVisible = ref(false)
const editing = ref<Service | null>(null)
const form = reactive({ code: '', name: '', description: '', status: 'ACTIVE', directory_id: '' })

const instanceCountOrder: Array<[keyof OverviewInstanceCounts, string]> = [
  ['ONLINE', '在线'],
  ['REGISTERING', '注册中'],
  ['SUSPECT', '疑似离线'],
  ['DRAINING', '正在下线'],
  ['OFFLINE', '离线'],
]

function instanceCountParts(row: ServiceDetail) {
  const counts = row.instance_counts
  const parts = instanceCountOrder
    .map(([key, label]) => ({ key, label, count: counts?.[key] ?? 0 }))
    .filter((item) => item.count > 0)
  if (parts.length) return parts
  return [{ key: 'ONLINE', label: '在线', count: row.online_instance_count ?? 0 }]
}

function goDetail(row: Service) {
  void router.push(`/services/${row.id}`)
}

function openCreate() {
  editing.value = null
  form.code = ''
  form.name = ''
  form.description = ''
  form.status = 'ACTIVE'
  form.directory_id = directoryId.value && directoryId.value !== 'none' ? directoryId.value : ''
  dialogVisible.value = true
}

function openEdit(row: Service) {
  editing.value = row
  form.code = row.code
  form.name = row.name
  form.description = row.description || ''
  form.status = row.status
  form.directory_id = row.directory_id || ''
  dialogVisible.value = true
}

async function fetchList() {
  loading.value = true
  try {
    const res = await servicesApi.list({
      keyword: keyword.value.trim(),
      page: page.value,
      limit: limit.value,
      directory_id: directoryId.value === 'none' ? '' : directoryId.value || undefined,
    })
    total.value = res.total
    list.value = res.list
  } catch (err) {
    toastError(err, '加载服务失败')
  } finally {
    loading.value = false
  }
}

function reload() {
  page.value = 1
  void fetchList()
}

async function onSubmit() {
  if (!form.name.trim() || (!editing.value && !form.code.trim())) {
    ElMessage.warning('请填写编码和名称')
    return
  }
  if (editing.value && editing.value.status !== 'DISABLED' && form.status === 'DISABLED') {
    const ok = await confirmDisable('service', editing.value.name)
    if (!ok) return
  }
  saving.value = true
  try {
    if (editing.value) {
      await servicesApi.patch(editing.value.id, {
        name: form.name.trim(),
        description: form.description,
        status: form.status,
        directory_id: form.directory_id,
      })
      ElMessage.success('已更新')
    } else {
      await servicesApi.create({
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description,
        directory_id: form.directory_id || undefined,
      })
      ElMessage.success('已创建')
    }
    dialogVisible.value = false
    await fetchList()
  } catch (err) {
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row: Service, status: string) {
  if (status === 'DISABLED') {
    const ok = await confirmDisable('service', row.name)
    if (!ok) return
  }
  try {
    await servicesApi.patch(row.id, { status })
    ElMessage.success(status === 'ACTIVE' ? '已启用' : '已停用')
    await fetchList()
  } catch (err) {
    toastError(err, '更新状态失败')
  }
}

async function onDelete(row: Service) {
  const mode = await confirmDelete(row.name)
  if (!mode) return
  try {
    await servicesApi.remove(row.id, mode === 'hard')
    ElMessage.success(mode === 'hard' ? '已永久删除' : '已停用')
    await fetchList()
  } catch (err) {
    toastError(err, '删除失败')
  }
}

async function loadDirectories() {
  try {
    directories.value = await directoriesApi.listServices()
  } catch (err) {
    toastError(err, '加载目录失败')
  }
}

async function onCreateDirectory(payload: { name: string; parent_id?: string }) {
  try {
    await directoriesApi.createService(payload)
    ElMessage.success('已创建目录')
    await loadDirectories()
  } catch (err) {
    toastError(err, '创建目录失败')
  }
}

async function onRenameDirectory(payload: { id: string; name: string }) {
  try {
    await directoriesApi.updateService(payload.id, { name: payload.name })
    ElMessage.success('已重命名')
    await loadDirectories()
    await fetchList()
  } catch (err) {
    toastError(err, '重命名失败')
  }
}

async function onRemoveDirectory(id: string) {
  const ok = await confirmAction('只删除空目录。目录里还有子目录或服务时不会删除。', '删除目录')
  if (!ok) return
  try {
    await directoriesApi.removeService(id)
    ElMessage.success('已删除目录')
    if (directoryId.value === id) directoryId.value = ''
    await loadDirectories()
    await fetchList()
  } catch (err) {
    toastError(err, '删除目录失败')
  }
}

let keywordTimer: number | undefined
watch(directoryId, () => reload())

watch(keyword, () => {
  if (keywordTimer) window.clearTimeout(keywordTimer)
  keywordTimer = window.setTimeout(() => reload(), 300)
})

onMounted(() => {
  void loadDirectories()
  void fetchList()
})

onUnmounted(() => {
  if (keywordTimer) window.clearTimeout(keywordTimer)
})
</script>

<style scoped>
.split {
  display: flex;
  align-items: stretch;
  padding: 0;
}
.split-main {
  flex: 1;
  min-width: 0;
  padding: 16px 16px 12px;
}
.name {
  font-weight: 600;
}
.inst-counts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--jc-primary);
  font: inherit;
  cursor: pointer;
  text-align: left;
}
.inst-count {
  white-space: nowrap;
}
.pager {
  display: flex;
  justify-content: flex-end;
  padding: 14px 4px 4px;
}
</style>
