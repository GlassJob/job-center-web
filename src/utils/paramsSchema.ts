import type { JsonObject, JsonValue } from '@/api/types'
import { defaults } from '@/components/schema-form'
import type { Json, Schema } from '@/components/schema-form'

const LOOSE_OBJECT_SCHEMA: Schema = { type: 'object', additionalProperties: true }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Resolve registered params_schema or a loose object shell when undeclared. */
export function effectiveParamsSchema(schema: unknown): Schema {
  if (!isPlainObject(schema) || Object.keys(schema).length === 0) return LOOSE_OBJECT_SCHEMA
  return schema as Schema
}

export function paramsFromUnknown(raw: unknown): JsonObject {
  if (raw == null || raw === '') return {}
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw)
      return isPlainObject(parsed) ? (parsed as JsonObject) : {}
    } catch {
      return {}
    }
  }
  return isPlainObject(raw) ? (raw as JsonObject) : {}
}

/** Apply schema defaults onto optional prefill (task registration params_schema). */
export function paramsWithSchemaDefaults(schema: unknown, prefill?: unknown): JsonObject {
  const effective = effectiveParamsSchema(schema)
  const base = prefill === undefined ? undefined : (paramsFromUnknown(prefill) as Json)
  const next = defaults(effective, base)
  if (next !== null && typeof next === 'object' && !Array.isArray(next)) return next as JsonObject
  return {}
}

export function isEmptyParams(value: JsonObject | null | undefined): boolean {
  return !value || Object.keys(value).length === 0
}

export type { JsonValue }
