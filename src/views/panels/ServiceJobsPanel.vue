<template>
  <div class="job-split">
    <DirectoryTree
      :nodes="directories"
      v-model="directoryId"
      @create="onCreateDirectory"
      @rename="onRenameDirectory"
      @remove="onRemoveDirectory"
    />
    <div class="job-main">
    <div class="jc-toolbar">
      <el-input v-model="keyword" clearable placeholder="搜索任务" @keyup.enter="reload" @clear="reload" />
      <el-select v-model="status" clearable placeholder="状态" style="width: 140px" @change="reload">
        <el-option label="启用" value="ACTIVE" />
        <el-option label="停用" value="DISABLED" />
      </el-select>
      <el-select v-model="enabled" clearable placeholder="是否启用" style="width: 140px" @change="reload">
        <el-option label="启用" value="true" />
        <el-option label="停用" value="false" />
      </el-select>
      <el-button @click="reload">查询</el-button>
      <span class="jc-toolbar-spacer" />
      <el-button type="primary" @click="openCreate">新建任务</el-button>
    </div>

    <el-table v-loading="loading" :data="list" @row-click="goDetail">
      <el-table-column label="任务" min-width="220">
        <template #default="{ row }">
          <div class="name">{{ row.name }}</div>
          <div class="jc-code">{{ row.code }}</div>
        </template>
      </el-table-column>
        <el-table-column label="目录" min-width="140" show-overflow-tooltip>
          <template #default="{ row }">{{ row.directory_path || '未归类' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
        <template #default="{ row }"><StatusTag :status="row.status" /></template>
      </el-table-column>
      <el-table-column label="启用" width="80">
        <template #default="{ row }">
          <el-switch :model-value="row.enabled" @click.stop @change="(v: boolean) => toggleEnabled(row, v)" />
        </template>
      </el-table-column>
      <el-table-column label="超时(秒)" width="100" prop="default_timeout_seconds" />
      <el-table-column label="处理器" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.handler || '—' }}</template>
      </el-table-column>
      <el-table-column label="最近执行" width="130">
        <template #default>
          <span class="placeholder" title="需提供最近执行信息，或接入执行列表接口">待接入</span>
        </template>
      </el-table-column>
      <el-table-column label="更新时间" width="180">
        <template #default="{ row }">{{ formatTime(row.updated_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="210" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click.stop="openTrigger(row)">执行一次</el-button>
          <el-button link type="primary" @click.stop="openEdit(row)">编辑</el-button>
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

    <el-dialog v-model="visible" :title="editing ? '编辑任务' : '新建任务'" width="560px">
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
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="onSubmit">保存</el-button>
      </template>
    </el-dialog>

    <TriggerJobDialog
      v-model="triggerVisible"
      :service-id="serviceId"
      :job-id="triggerJob?.id || ''"
      :job-name="triggerJob?.name"
      :service-name="triggerJob?.service_name || triggerJob?.service_code"
      :params-schema="triggerJob?.params_schema"
      @triggered="onTriggered"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { directoriesApi, jobsApi } from '@/api'
import type { DirectoryNode, JobView } from '@/api/types'
import { confirmAction, confirmDelete, confirmViewExecution, toastError } from '@/utils/feedback'
import { formatTime } from '@/utils/time'
import StatusTag from '@/components/StatusTag.vue'
import TriggerJobDialog from '@/components/TriggerJobDialog.vue'
import DirectoryTree from '@/components/DirectoryTree.vue'

const props = defineProps<{ serviceId: string }>()
const router = useRouter()
const loading = ref(false)
const saving = ref(false)
const list = ref<JobView[]>([])
const total = ref(0)
const page = ref(1)
const limit = ref(20)
const keyword = ref('')
const status = ref('')
const enabled = ref('')
const visible = ref(false)
const triggerVisible = ref(false)
const triggerJob = ref<JobView | null>(null)
const editing = ref<JobView | null>(null)
const directories = ref<DirectoryNode[]>([])
const directoryId = ref('')
const form = reactive({
  code: '',
  name: '',
  description: '',
  enabled: true,
  directory_id: '',
})

function goDetail(row: JobView) {
  void router.push(`/services/${props.serviceId}/jobs/${row.id}`)
}

async function fetchList() {
  loading.value = true
  try {
    const res = await jobsApi.list(props.serviceId, {
      keyword: keyword.value.trim(),
      status: status.value,
      enabled: enabled.value,
      page: page.value,
      limit: limit.value,
      directory_id: directoryId.value === 'none' ? '' : directoryId.value || undefined,
    })
    list.value = res.list
    total.value = res.total
  } catch (err) {
    toastError(err, '加载任务失败')
  } finally {
    loading.value = false
  }
}

function reload() {
  page.value = 1
  void fetchList()
}

function openTrigger(row: JobView) {
  triggerJob.value = row
  triggerVisible.value = true
}

async function onTriggered(payload: { executionId: string; replay: boolean }) {
  const job = triggerJob.value
  if (!job) return
  if (await confirmViewExecution(payload.replay)) {
    void router.push(
      `/services/${props.serviceId}/jobs/${job.id}/executions/${payload.executionId}`,
    )
  }
}

function openCreate() {
  editing.value = null
  form.code = ''
  form.name = ''
  form.description = ''
  form.enabled = true
  form.directory_id = directoryId.value && directoryId.value !== 'none' ? directoryId.value : ''
  visible.value = true
}

function openEdit(row: JobView) {
  editing.value = row
  form.code = row.code
  form.name = row.name
  form.description = row.description || ''
  form.enabled = row.enabled
  form.directory_id = row.directory_id || ''
  visible.value = true
}

async function onSubmit() {
  if (!form.name.trim() || (!editing.value && !form.code.trim())) {
    ElMessage.warning('请填写编码和名称')
    return
  }
  saving.value = true
  try {
    if (editing.value) {
      await jobsApi.patch(props.serviceId, editing.value.id, {
        name: form.name.trim(),
        description: form.description,
        enabled: form.enabled,
        directory_id: form.directory_id,
      })
    } else {
      await jobsApi.create(props.serviceId, {
        code: form.code.trim(),
        name: form.name.trim(),
        description: form.description,
        enabled: form.enabled,
        directory_id: form.directory_id || undefined,
      })
    }
    ElMessage.success('已保存')
    visible.value = false
    await fetchList()
  } catch (err) {
    toastError(err, '保存失败')
  } finally {
    saving.value = false
  }
}

async function toggleEnabled(row: JobView, value: boolean) {
  try {
    await jobsApi.patch(props.serviceId, row.id, { enabled: value })
    row.enabled = value
    ElMessage.success(value ? '已启用' : '已停用')
  } catch (err) {
    toastError(err, '更新失败')
  }
}

async function onDelete(row: JobView) {
  const mode = await confirmDelete(row.name, true, '在线执行器仍注册了该任务时无法删除。历史执行会保留。')
  if (!mode) return
  try {
    await jobsApi.remove(props.serviceId, row.id, mode === 'hard')
    ElMessage.success(mode === 'hard' ? '已永久删除' : '已停用')
    await fetchList()
  } catch (err) {
    toastError(err, '删除失败')
  }
}

async function loadDirectories() {
  try {
    directories.value = await directoriesApi.listJobs(props.serviceId)
  } catch (err) {
    toastError(err, '加载目录失败')
  }
}

async function onCreateDirectory(payload: { name: string; parent_id?: string }) {
  try {
    await directoriesApi.createJob(props.serviceId, payload)
    ElMessage.success('已创建目录')
    await loadDirectories()
  } catch (err) {
    toastError(err, '创建目录失败')
  }
}

async function onRenameDirectory(payload: { id: string; name: string }) {
  try {
    await directoriesApi.updateJob(props.serviceId, payload.id, { name: payload.name })
    ElMessage.success('已重命名')
    await loadDirectories()
    await fetchList()
  } catch (err) {
    toastError(err, '重命名失败')
  }
}

async function onRemoveDirectory(id: string) {
  const ok = await confirmAction('只删除空目录。目录里还有子目录或任务时不会删除。', '删除目录')
  if (!ok) return
  try {
    await directoriesApi.removeJob(props.serviceId, id)
    ElMessage.success('已删除目录')
    if (directoryId.value === id) directoryId.value = ''
    await loadDirectories()
    await fetchList()
  } catch (err) {
    toastError(err, '删除目录失败')
  }
}

watch(directoryId, () => reload())

onMounted(() => {
  void loadDirectories()
  void fetchList()
})
</script>

<style scoped>
.job-split { display: flex; align-items: stretch; min-width: 0; }
.job-main { flex: 1; min-width: 0; }
.name { font-weight: 600; }
.placeholder { color: var(--jc-text-muted); font-size: 12px; }
.pager { display: flex; justify-content: flex-end; padding: 14px 4px 4px; }
</style>
