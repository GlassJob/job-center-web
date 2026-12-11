import type { Component } from 'vue'

export type JsonPrimitive = null | boolean | number | string
export interface JsonObject {
  [key: string]: Json
}
export type JsonArray = Json[]
export type Json = JsonPrimitive | JsonArray | JsonObject
export type Schema = boolean | SchemaObject

export interface SchemaObject {
  [key: string]: unknown

  type?: string | string[]
  title?: string
  description?: string
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
  additionalProperties?: Schema | boolean
  enum?: Json[]
  const?: Json
  default?: Json
  format?: string
  readOnly?: boolean
  writeOnly?: boolean
  minimum?: number
  maximum?: number
  minItems?: number
  maxItems?: number
  'x-ui'?: UIField
}

export interface UIField {
  widget?: string
  props?: Record<string, unknown>
  /** Enum option labels: map by stringified value, or array aligned with enum order. */
  enumLabels?: Record<string, string> | string[]
  /** Object-level field order (property names). Takes precedence over per-field order when listed. */
  propertyOrder?: string[]
  span?: number
  /** Per-field sort weight; lower first. Unset fields keep relative Object.keys order after ordered ones. */
  order?: number
  hidden?: boolean
  readonly?: boolean
  disabled?: boolean
  collapsible?: boolean
  visibleWhen?: { path: string; operator: 'eq' | 'ne' | 'exists'; value?: Json }
}

export type UISchema = Record<string, UIField>

export interface Issue {
  path: string
  keyword: string
  message: string
  schemaPath: string
}

export interface Validation {
  valid: boolean
  errors: Issue[]
}

export type Widgets = Record<string, Component>
