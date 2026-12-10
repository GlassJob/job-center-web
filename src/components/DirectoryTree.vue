<template>
  <aside class="dir-tree">
    <div class="dir-head">
      <span>目录</span>
      <el-button link type="primary" @click="openCreate()">新建</el-button>
    </div>
    <button type="button" class="dir-item" :class="{ on: modelValue === '' }" @click="pick('')">全部</button>
    <button type="button" class="dir-item" :class="{ on: modelValue === 'none' }" @click="pick('none')">未归类</button>
    <el-tree
      v-if="tree.length"
      :data="tree"
      node-key="id"
      :current-node-key="currentKey"
      highlight-current
      default-expand-all
      :expand-on-click-node="false"
      @node-click="onNode"
    >
      <template #default="{ data }">
        <span class="node">
          <span class="node-name">{{ data.name }}</span>
          <el-dropdown trigger="click" @command="(command: string) => onCommand(command, data)">
            <el-button link class="more" aria-label="目录操作" @click.stop>
              <el-icon><MoreFilled /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="create">新建下级</el-dropdown-item>
                <el-dropdown-item command="rename">改名</el-dropdown-item>
                <el-dropdown-item command="remove">删除</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </span>
      </template>
    </el-tree>
    <p v-else class="empty">还没有目录</p>

    <el-dialog v-model="visible" :title="renaming ? '重命名目录' : '新建目录'" width="420px" append-to-body>
      <el-form label-width="72px">
        <el-form-item label="名称" required>
          <el-input v-model="name" maxlength="128" placeholder="不能包含 /" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { MoreFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import type { DirectoryNode } from '@/api/types'

const props = defineProps<{
  nodes: DirectoryNode[]
  modelValue: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  create: [payload: { name: string; parent_id?: string }]
  rename: [payload: { id: string; name: string }]
  remove: [id: string]
}>()

interface TreeItem extends DirectoryNode {
  children: TreeItem[]
}

const tree = computed(() => {
  const items = new Map<string, TreeItem>()
  for (const node of props.nodes) {
    items.set(node.id, { ...node, children: [] })
  }
  const roots: TreeItem[] = []
  for (const item of items.values()) {
    const parent = item.parent_id ? items.get(item.parent_id) : undefined
    if (parent) parent.children.push(item)
    else roots.push(item)
  }
  return roots
})

const currentKey = computed(() => (props.modelValue && props.modelValue !== 'none' ? props.modelValue : undefined))

const visible = ref(false)
const renaming = ref<DirectoryNode | null>(null)
const parentId = ref<string | undefined>()
const name = ref('')

function pick(value: string) {
  emit('update:modelValue', value)
}

function onNode(data: DirectoryNode) {
  emit('update:modelValue', data.id)
}

function onCommand(command: string, node: DirectoryNode) {
  if (command === 'create') openCreate(node.id)
  else if (command === 'rename') openRename(node)
  else if (command === 'remove') emit('remove', node.id)
}

function openCreate(parent?: string) {
  renaming.value = null
  parentId.value = parent
  name.value = ''
  visible.value = true
}

function openRename(node: DirectoryNode) {
  renaming.value = node
  name.value = node.name
  visible.value = true
}

function submit() {
  const value = name.value.trim()
  if (!value || value.includes('/') || value.includes('\\')) {
    ElMessage.warning('请填写不含 / 的目录名称')
    return
  }
  if (renaming.value) {
    emit('rename', { id: renaming.value.id, name: value })
  } else {
    emit('create', { name: value, parent_id: parentId.value })
  }
  visible.value = false
}
</script>

<style scoped>
.dir-tree {
  width: 240px;
  flex: none;
  padding: 12px 12px 16px;
  border-right: 1px solid var(--jc-border);
}
.dir-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-weight: 600;
}
.dir-item {
  display: block;
  width: 100%;
  margin: 0 0 4px;
  padding: 6px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.dir-item.on,
.dir-item:hover {
  background: var(--jc-primary-soft);
  color: var(--jc-primary);
}
.node {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-width: 0;
}
.dir-tree :deep(.el-tree-node__content) {
  padding-right: 4px;
}
.node-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.more {
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  color: var(--jc-text-muted);
}
.more:hover {
  color: var(--jc-primary);
}
.empty {
  margin: 8px 0 0;
  color: var(--jc-text-muted);
  font-size: 12px;
}
</style>
