import type { JsonObject, JsonValue } from '@/api/types'
import { assertObjectSize } from '@/utils/json'

export const PARAM_SCHEMA_TYPES = ['string', 'number', 'integer', 'boolean'] as const
export type ParamSchemaType = (typeof PARAM_SCHEMA_TYPES)[number]

interface ParamSchemaFieldBase {
  name: string
  title?: string
  description?: string
  required: boolean
  enumValues?: JsonValue[]
  defaultValue?: JsonValue
}

export interface ParamSchemaScalarField extends ParamSchemaFieldBase {
  type: ParamSchemaType
}

export interface ParamSchemaArrayField extends ParamSchemaFieldBase {
  type: 'array'
  itemType: ParamSchemaType
}

export type ParamSchemaField = ParamSchemaScalarField | ParamSchemaArrayField

const STRUCTURAL_KEYS = new Set([
  '$ref',
  '$defs',
  'definitions',
  'oneOf',
  'anyOf',
  'allOf',
  'not',
  'if',
  'then',
  'else',
  'items',
  'prefixItems',
  'additionalItems',
  'unevaluatedItems',
  'unevaluatedProperties',
  'patternProperties',
  'dependentSchemas',
  'dependentRequired',
  'propertyNames',
  'contains',
  'minContains',
  'maxContains',
  'properties',
])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasStructuralKey(node: Record<string, unknown>, allowProperties = false, allowItems = false): boolean {
  for (const key of Object.keys(node)) {
    if (key === 'properties' && allowProperties) continue
    if (key === 'items' && allowItems) continue
    if (key === 'additionalProperties') {
      const extra = node[key]
      if (extra !== undefined && typeof extra !== 'boolean') return true
      continue
    }
    if (STRUCTURAL_KEYS.has(key)) return true
  }
  return false
}

function isType(value: unknown, type: ParamSchemaType): boolean {
  if (type === 'string') return typeof value === 'string'
  if (type === 'boolean') return typeof value === 'boolean'
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value)
  return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value)
}

function parseEnum(raw: unknown, type: ParamSchemaType): { ok: true; values?: JsonValue[] } | { ok: false } {
  if (raw === undefined) return { ok: true }
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false }
  if (!raw.every((item) => isType(item, type))) return { ok: false }
  return { ok: true, values: raw as JsonValue[] }
}

function isItemList(value: unknown, itemType: ParamSchemaType, enumValues?: JsonValue[]): value is JsonValue[] {
  return (
    Array.isArray(value) &&
    value.every((item) => isType(item, itemType) && (!enumValues || enumValues.includes(item as JsonValue)))
  )
}

function annotation(spec: Record<string, unknown>, field: ParamSchemaFieldBase): boolean {
  if (spec.description !== undefined && typeof spec.description !== 'string') return false
  if (spec.title !== undefined && typeof spec.title !== 'string') return false
  if (typeof spec.title === 'string' && spec.title) field.title = spec.title
  if (typeof spec.description === 'string' && spec.description) field.description = spec.description
  return true
}

function parseScalarField(name: string, spec: Record<string, unknown>, required: boolean): ParamSchemaScalarField | null {
  if (typeof spec.type !== 'string' || !PARAM_SCHEMA_TYPES.includes(spec.type as ParamSchemaType)) return null
  if (hasStructuralKey(spec)) return null
  const fieldType = spec.type as ParamSchemaType
  const enumResult = parseEnum(spec.enum, fieldType)
  if (!enumResult.ok) return null
  const field: ParamSchemaScalarField = { name, type: fieldType, required }
  if (!annotation(spec, field)) return null
  if (enumResult.values) field.enumValues = enumResult.values
  if (spec.default !== undefined && isType(spec.default, fieldType)) {
    if (!enumResult.values || enumResult.values.includes(spec.default as JsonValue)) {
      field.defaultValue = spec.default as JsonValue
    }
  }
  return field
}

function parseArrayField(name: string, spec: Record<string, unknown>, required: boolean): ParamSchemaArrayField | null {
  if (hasStructuralKey(spec, false, true)) return null
  if (spec.enum !== undefined) return null
  if (!isPlainObject(spec.items) || hasStructuralKey(spec.items)) return null
  if (typeof spec.items.type !== 'string' || !PARAM_SCHEMA_TYPES.includes(spec.items.type as ParamSchemaType)) {
    return null
  }
  const itemType = spec.items.type as ParamSchemaType
  const enumResult = parseEnum(spec.items.enum, itemType)
  if (!enumResult.ok) return null
  const field: ParamSchemaArrayField = { name, type: 'array', itemType, required }
  if (!annotation(spec, field)) return null
  if (enumResult.values) field.enumValues = enumResult.values
  if (spec.default !== undefined && isItemList(spec.default, itemType, enumResult.values)) {
    field.defaultValue = spec.default as JsonValue
  }
  return field
}

/** Returns field list for a flat object of scalars or arrays of scalars; otherwise null (fallback to JSON editor). */
export function parseParamsSchema(schema: unknown): ParamSchemaField[] | null {
  if (!isPlainObject(schema)) return null
  const type = schema.type
  const properties = schema.properties
  if (type !== undefined && type !== 'object') return null
  if (!isPlainObject(properties) || Object.keys(properties).length === 0) return null
  if (type === undefined && properties === undefined) return null
  if (hasStructuralKey(schema, true)) return null

  const requiredRaw = schema.required
  if (requiredRaw !== undefined && (!Array.isArray(requiredRaw) || !requiredRaw.every((item) => typeof item === 'string'))) {
    return null
  }
  const required = new Set<string>(Array.isArray(requiredRaw) ? requiredRaw : [])

  const fields: ParamSchemaField[] = []
  for (const [name, spec] of Object.entries(properties)) {
    if (!isPlainObject(spec)) return null
    const field =
      spec.type === 'array'
        ? parseArrayField(name, spec, required.has(name))
        : parseScalarField(name, spec, required.has(name))
    if (!field) return null
    fields.push(field)
  }
  return fields
}

export function canRenderParamsSchema(schema: unknown): boolean {
  return parseParamsSchema(schema) !== null
}

export function schemaDefaultParams(fields: ParamSchemaField[]): JsonObject {
  const values: JsonObject = {}
  for (const field of fields) {
    if (field.defaultValue !== undefined) values[field.name] = field.defaultValue
  }
  return values
}

export function mergeParamsWithSchema(fields: ParamSchemaField[], prefill: unknown): JsonObject {
  const values = schemaDefaultParams(fields)
  if (!isPlainObject(prefill)) return values
  for (const [key, value] of Object.entries(prefill)) {
    if (value === undefined) continue
    values[key] = value as JsonValue
  }
  return values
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

export interface ParamsFieldError {
  name: string
  message: string
}

export function validateSchemaParams(
  fields: ParamSchemaField[],
  values: JsonObject,
  label = '参数',
): { value: JsonObject; errors: ParamsFieldError[] } {
  const errors: ParamsFieldError[] = []
  const value: JsonObject = { ...values }

  for (const field of fields) {
    const current = value[field.name]
    if (field.type === 'array') {
      const empty = current === undefined || current === null || (Array.isArray(current) && current.length === 0)
      if (empty) {
        if (field.required) errors.push({ name: field.name, message: '此项必填' })
        else if (Array.isArray(current)) delete value[field.name]
        continue
      }
      if (!Array.isArray(current)) {
        errors.push({ name: field.name, message: '必须是数组' })
        continue
      }
      if (!current.every((item) => isType(item, field.itemType))) {
        errors.push({
          name: field.name,
          message: field.itemType === 'integer' ? '每一项必须是整数' : `每一项必须是 ${field.itemType}`,
        })
        continue
      }
      if (field.enumValues && !current.every((item) => field.enumValues?.includes(item))) {
        errors.push({ name: field.name, message: '存在不在可选值范围内的项' })
      }
      continue
    }
    const missing = current === undefined || current === null || (field.type === 'string' && current === '')
    if (missing) {
      if (field.required) {
        errors.push({ name: field.name, message: '此项必填' })
      } else if (current === '') {
        delete value[field.name]
      }
      continue
    }
    if (!isType(current, field.type)) {
      errors.push({
        name: field.name,
        message: field.type === 'integer' ? '必须是整数' : `必须是 ${field.type}`,
      })
      continue
    }
    if (field.enumValues && !field.enumValues.includes(current)) {
      errors.push({ name: field.name, message: '不在可选值范围内' })
    }
  }

  if (errors.length === 0) {
    assertObjectSize(value, label)
  }
  return { value, errors }
}

export function isEmptyParams(value: JsonObject | null | undefined): boolean {
  return !value || Object.keys(value).length === 0
}
