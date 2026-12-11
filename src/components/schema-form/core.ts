import Ajv2020 from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import type {Json, Schema, SchemaObject, UIField, UISchema, Validation} from './types'

export const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
export const obj = (v: unknown): v is Record<string, Json> => v !== null && typeof v === 'object' && !Array.isArray(v)
export const clone = <T>(v: T): T => v === undefined ? v : JSON.parse(JSON.stringify(v))
export const escapePointer = (s: string) => s.replace(/~/g, '~0').replace(/\//g, '~1')
export const child = (p: string, k: string | number) => p + '/' + escapePointer(String(k))

export function at(v: unknown, p: string): unknown {
    if (p === '') return v;
    if (!p.startsWith('/')) return undefined;
    for (const raw of p.slice(1).split('/')) {
        const k = raw.replace(/~1/g, '/').replace(/~0/g, '~');
        if (v === null || typeof v !== 'object' || !own(v, k)) return undefined;
        v = (v as Record<string, unknown>)[k]
    }
    return v
}

export function put(o: Record<string, Json>, k: string, v: Json | undefined) {
    if (v === undefined) delete o[k]; else Object.defineProperty(o, k, {
        value: v,
        enumerable: true,
        writable: true,
        configurable: true
    });
    return o
}

export function uiFor(s: Schema, p: string, ui: UISchema): UIField {
    const a = typeof s === 'object' ? s['x-ui'] ?? {} : {};
    const b = ui[p] ?? {};
    return {...a, ...b, props: {...a.props, ...b.props}}
}

/** Stable property key order: propertyOrder, then per-field order, then Object.keys index. */
export function propertyKeys(s: SchemaObject, path: string, ui: UISchema): string[] {
    const props = s.properties ?? {}
    const keys = Object.keys(props)
    if (keys.length <= 1) return keys
    const listed = uiFor(s, path, ui).propertyOrder
    const listedIndex = new Map<string, number>()
    if (Array.isArray(listed)) {
        listed.forEach((name, i) => {
            if (typeof name === 'string' && name && !listedIndex.has(name)) listedIndex.set(name, i)
        })
    }
    const weight = (k: string) => {
        const fromList = listedIndex.get(k)
        if (fromList !== undefined) return fromList
        const order = uiFor(props[k], child(path, k), ui).order
        if (typeof order === 'number' && Number.isFinite(order)) return 1_000_000 + order
        return 2_000_000 + keys.indexOf(k)
    }
    return [...keys].sort((a, b) => weight(a) - weight(b) || keys.indexOf(a) - keys.indexOf(b))
}

export function kind(s: Schema): string {
    if (typeof s === 'boolean') return 'json';
    if (s.enum) return 'enum';
    if (own(s, 'const')) return 'const';
    if (Array.isArray(s.type)) return 'json';
    return s.type ?? (s.properties ? 'object' : s.items !== undefined ? 'array' : 'json')
}

export function unsupported(s: Schema): boolean {
    return typeof s === 'boolean' || ['$ref', 'oneOf', 'anyOf', 'allOf', 'if', 'prefixItems', 'patternProperties', 'dependentSchemas'].some(k => own(s, k))
}

export function defaults(s: Schema, v: Json | undefined, depth = 0): Json | undefined {
    if (depth > 50 || typeof s === 'boolean') return clone(v);
    if (v === undefined && own(s, 'default')) v = clone(s.default);
    if (v === undefined && own(s, 'const')) v = clone(s.const);
    if (kind(s) === 'object' && (v === undefined || obj(v))) {
        const result = clone(v ?? {}) as Record<string, Json>;
        for (const [k, sub] of Object.entries(s.properties ?? {})) {
            const prior = own(result, k) ? result[k] : undefined;
            if (prior === undefined && typeof sub === 'object' && !own(sub, 'default') && !own(sub, 'const') && kind(sub) === 'object' && !s.required?.includes(k)) continue;
            const next = defaults(sub, prior, depth + 1);
            if (next !== undefined) put(result, k, next)
        }
        return result
    }
    if (Array.isArray(v) && s.items !== undefined) return v.map(x => defaults(s.items!, x, depth + 1) ?? null);
    return clone(v)
}

export function seed(s: Schema): Json {
    const d = defaults(s, undefined);
    if (d !== undefined) return d;
    if (typeof s === 'object' && s.enum?.length) return clone(s.enum[0]);
    switch (kind(s)) {
        case 'object':
            return {};
        case 'array':
            return [];
        case 'string':
            return '';
        case 'number':
        case 'integer':
            return 0;
        case 'boolean':
            return false;
        default:
            return null
    }
}

const temporalFormats = new Set(['date', 'time', 'date-time'])

/**
 * 有 x-ui.props.valueFormat 时，日期写出格式由 Element Plus 决定，
 * 校验不再套用 JSON Schema 的 date/time/date-time（否则会和自定义串冲突）。
 */
export function schemaForValidation(schema: Schema): Schema {
    if (typeof schema !== 'object' || schema === null) return schema
    const out: SchemaObject = {...schema}
    const vf = out['x-ui']?.props?.valueFormat
    if (
        typeof out.format === 'string' &&
        temporalFormats.has(out.format) &&
        typeof vf === 'string' &&
        vf.length > 0
    ) {
        delete out.format
    }
    if (out.properties) {
        out.properties = Object.fromEntries(
            Object.entries(out.properties).map(([k, v]) => [k, schemaForValidation(v)]),
        )
    }
    if (out.items !== undefined && typeof out.items !== 'boolean') {
        out.items = schemaForValidation(out.items)
    }
    return out
}

export function validator(schema: Schema): (data: unknown) => Validation {
    try {
        const ajv = new Ajv2020({
            allErrors: true,
            strict: false,
            coerceTypes: false,
            useDefaults: false,
            removeAdditional: false
        });
        addFormats(ajv);
        ajv.addKeyword({keyword: 'x-ui', valid: true});
        const validate = ajv.compile(schemaForValidation(schema));
        return data => {
            const valid = validate(data) === true;
            return {
                valid,
                errors: (validate.errors ?? []).map(e => ({
                    path: e.keyword === 'required' ? child(e.instancePath, String(e.params.missingProperty)) : e.keyword === 'additionalProperties' ? child(e.instancePath, String(e.params.additionalProperty)) : e.instancePath,
                    keyword: e.keyword,
                    message: e.message ?? e.keyword,
                    schemaPath: e.schemaPath
                }))
            }
        }
    } catch (e) {
        return () => ({valid: false, errors: [{path: '', keyword: 'schema', message: String(e), schemaPath: ''}]})
    }
}

export function safeProps(ui: UIField): Record<string, unknown> {
    const allowed = new Set(['placeholder', 'clearable', 'filterable', 'multiple', 'rows', 'maxlength', 'showWordLimit', 'controlsPosition', 'step', 'precision', 'format', 'valueFormat', 'startPlaceholder', 'endPlaceholder', 'rangeSeparator', 'size', 'type', 'showPassword', 'min', 'max', 'style']);
    return Object.fromEntries(Object.entries(ui.props ?? {}).filter(([k, v]) => allowed.has(k) && typeof v !== 'function'))
}

export function visible(ui: UIField, root: Json | undefined) {
    if (ui.hidden) return false;
    const c = ui.visibleWhen;
    if (!c) return true;
    const v = at(root, c.path);
    if (c.operator === 'exists') return v !== undefined;
    const equal = JSON.stringify(v) === JSON.stringify(c.value);
    return c.operator === 'eq' ? equal : !equal
}
