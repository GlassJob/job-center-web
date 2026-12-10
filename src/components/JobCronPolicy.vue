<template>
  <div class="cron-policy">
    <div v-if="withTitle" class="cron-policy-head">
      <h3 class="jc-section-title section-title">
        <el-icon><Timer /></el-icon>
        执行器 Cron
      </h3>
    </div>
    <el-alert
      v-if="job.executor_cron_conflict"
      class="conflict"
      type="warning"
      :closable="false"
      show-icon
      title="在线实例声明的 Cron 不一致，不会覆盖生效排班"
    />
    <el-descriptions :column="1" border label-width="88px">
      <el-descriptions-item label="声明值">
        <span v-if="declared" class="jc-code">{{ declared }}</span>
        <span v-else class="jc-muted">{{ job.executor_cron_conflict ? '声明不一致' : '暂无一致声明' }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="生效值">
        <span v-if="effective" class="jc-code">{{ effective }}</span>
        <span v-else class="jc-muted">尚无 default 排班</span>
        <el-tag v-if="differs" size="small" type="warning" effect="plain" class="diff-tag">与声明不同</el-tag>
      </el-descriptions-item>
      <el-descriptions-item label="允许覆盖">
        <el-switch
          :model-value="!!job.executor_cron_priority"
          :loading="saving"
          @change="onToggle"
        />
        <div class="jc-muted hint">
          打开后，所有在线实例声明一致且与生效值不同时，可覆盖 default 排班的 Cron。管理员改过生效 Cron 后，开关会自动关闭。
        </div>
      </el-descriptions-item>
    </el-descriptions>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Timer } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { jobsApi } from '@/api'
import type { JobView } from '@/api/types'
import { toastError } from '@/utils/feedback'

const props = withDefaults(defineProps<{ job: JobView; withTitle?: boolean }>(), {
  withTitle: true,
})
const emit = defineEmits<{ updated: [] }>()
const saving = ref(false)

const declared = computed(() => props.job.executor_declared_cron?.trim() || '')
const effective = computed(() => {
  const def = (props.job.schedules || []).find((item) => item.code === 'default')
  return (def?.cron_expression || '').trim()
})
const differs = computed(() => Boolean(declared.value && effective.value && declared.value !== effective.value))

async function onToggle(value: string | number | boolean) {
  const next = Boolean(value)
  if (next === !!props.job.executor_cron_priority) return
  saving.value = true
  try {
    await jobsApi.patch(props.job.service_id, props.job.id, { executor_cron_priority: next })
    ElMessage.success(next ? '已允许执行器覆盖 default 排班' : '已关闭执行器覆盖')
    emit('updated')
  } catch (err) {
    toastError(err, '更新失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.section-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.section-title .el-icon {
  color: var(--jc-primary);
  font-size: 16px;
}
.cron-policy-head .jc-section-title {
  margin-bottom: 12px;
}
.conflict {
  margin-bottom: 12px;
}
.diff-tag {
  margin-left: 8px;
  vertical-align: middle;
}
.hint {
  margin-top: 6px;
  line-height: 1.5;
}
</style>
