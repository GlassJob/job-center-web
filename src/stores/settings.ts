import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export interface ConnectionSettings {
  baseUrl: string
  clientId: string
  clientSecret: string
  operatorId: string
  operatorName: string
}

const STORAGE_KEY = 'jc.admin.settings'

/** 对齐 buildadmin：生产可配 getCurrentDomain，运行时取当前访问域名。 */
export function expandBaseUrl(raw: string | undefined | null): string {
  const v = (raw ?? '').trim()
  if (!v || v === '/') return ''
  if (v === 'getCurrentDomain') {
    if (typeof window === 'undefined') return ''
    return `${window.location.protocol}//${window.location.host}`
  }
  return v.replace(/\/+$/, '')
}

function fromEnv(): ConnectionSettings {
  return {
    baseUrl: expandBaseUrl(import.meta.env.VITE_JC_BASE_URL),
    clientId: import.meta.env.VITE_JC_CLIENT_ID ?? '',
    clientSecret: import.meta.env.VITE_JC_CLIENT_SECRET ?? '',
    operatorId: import.meta.env.VITE_JC_OPERATOR_ID ?? '',
    operatorName: import.meta.env.VITE_JC_OPERATOR_NAME ?? '',
  }
}

function load(): ConnectionSettings {
  const env = fromEnv()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return env
    const parsed = JSON.parse(raw) as Partial<ConnectionSettings>
    return {
      baseUrl:
        typeof parsed.baseUrl === 'string' ? expandBaseUrl(parsed.baseUrl) : env.baseUrl,
      clientId: typeof parsed.clientId === 'string' && parsed.clientId.trim() ? parsed.clientId : env.clientId,
      clientSecret: typeof parsed.clientSecret === 'string' && parsed.clientSecret !== '' ? parsed.clientSecret : env.clientSecret,
      operatorId: typeof parsed.operatorId === 'string' && parsed.operatorId.trim() ? parsed.operatorId : env.operatorId,
      operatorName: typeof parsed.operatorName === 'string' && parsed.operatorName.trim() ? parsed.operatorName : env.operatorName,
    }
  } catch {
    return env
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<ConnectionSettings>(load())

  const hasCredentials = computed(() => {
    return Boolean(settings.value.clientId && settings.value.clientSecret)
  })

  const resolvedBaseUrl = computed(() => expandBaseUrl(settings.value.baseUrl))

  const displayOperator = computed(() => {
    return settings.value.operatorName.trim() || settings.value.operatorId.trim() || '未设置操作者'
  })

  function save(next: ConnectionSettings) {
    settings.value = {
      baseUrl: expandBaseUrl(next.baseUrl),
      clientId: next.clientId.trim(),
      clientSecret: next.clientSecret,
      operatorId: next.operatorId.trim(),
      operatorName: next.operatorName.trim(),
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value))
  }

  return {
    settings,
    hasCredentials,
    resolvedBaseUrl,
    displayOperator,
    save,
  }
})
