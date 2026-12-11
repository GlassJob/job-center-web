import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export interface ConnectionSettings {
  /** 构建时 VITE_JC_BASE_URL 展开后的地址；运行时不可改。 */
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

/** 打包注入的原始值（如 getCurrentDomain / 空 / 完整 URL）。 */
export function configuredBaseUrlRaw(): string {
  return (import.meta.env.VITE_JC_BASE_URL ?? '').trim()
}

function configuredBaseUrl(): string {
  return expandBaseUrl(configuredBaseUrlRaw())
}

function credentialDefaults(): Pick<
  ConnectionSettings,
  'clientId' | 'clientSecret' | 'operatorId' | 'operatorName'
> {
  // 凭证只允许开发态从 env 预填；生产构建也会读 .env.local，勿把 CLIENT_* 打进包。
  if (!import.meta.env.DEV) {
    return { clientId: '', clientSecret: '', operatorId: '', operatorName: '' }
  }
  return {
    clientId: import.meta.env.VITE_JC_CLIENT_ID ?? '',
    clientSecret: import.meta.env.VITE_JC_CLIENT_SECRET ?? '',
    operatorId: import.meta.env.VITE_JC_OPERATOR_ID ?? '',
    operatorName: import.meta.env.VITE_JC_OPERATOR_NAME ?? '',
  }
}

function load(): ConnectionSettings {
  const baseUrl = configuredBaseUrl()
  const envCreds = credentialDefaults()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { baseUrl, ...envCreds }
    const parsed = JSON.parse(raw) as Partial<ConnectionSettings>
    return {
      baseUrl,
      clientId:
        typeof parsed.clientId === 'string' && parsed.clientId.trim()
          ? parsed.clientId
          : envCreds.clientId,
      clientSecret:
        typeof parsed.clientSecret === 'string' && parsed.clientSecret !== ''
          ? parsed.clientSecret
          : envCreds.clientSecret,
      operatorId:
        typeof parsed.operatorId === 'string' && parsed.operatorId.trim()
          ? parsed.operatorId
          : envCreds.operatorId,
      operatorName:
        typeof parsed.operatorName === 'string' && parsed.operatorName.trim()
          ? parsed.operatorName
          : envCreds.operatorName,
    }
  } catch {
    return { baseUrl, ...envCreds }
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<ConnectionSettings>(load())

  const hasCredentials = computed(() => {
    return Boolean(settings.value.clientId && settings.value.clientSecret)
  })

  const resolvedBaseUrl = computed(() => configuredBaseUrl())

  const displayOperator = computed(() => {
    return settings.value.operatorName.trim() || settings.value.operatorId.trim() || '未设置操作者'
  })

  function save(next: Omit<ConnectionSettings, 'baseUrl'> & { baseUrl?: string }) {
    const baseUrl = configuredBaseUrl()
    settings.value = {
      baseUrl,
      clientId: next.clientId.trim(),
      clientSecret: next.clientSecret,
      operatorId: next.operatorId.trim(),
      operatorName: next.operatorName.trim(),
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value))
  }

  /** 清除本机凭证并回到未登录状态。 */
  function clearCredentials() {
    const baseUrl = configuredBaseUrl()
    settings.value = {
      baseUrl,
      clientId: '',
      clientSecret: '',
      operatorId: '',
      operatorName: '',
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings.value))
  }

  return {
    settings,
    hasCredentials,
    resolvedBaseUrl,
    displayOperator,
    save,
    clearCredentials,
  }
})
