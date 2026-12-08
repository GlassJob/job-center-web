/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_JC_PROXY_TARGET?: string
  readonly VITE_JC_BASE_URL?: string
  readonly VITE_JC_CLIENT_ID?: string
  readonly VITE_JC_CLIENT_SECRET?: string
  readonly VITE_JC_OPERATOR_ID?: string
  readonly VITE_JC_OPERATOR_NAME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
