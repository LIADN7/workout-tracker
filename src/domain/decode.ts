/**
 * Small runtime validation toolkit.
 *
 * Everything that enters the app from outside the type system (IndexedDB records, remote JSON,
 * static content) passes through a decoder. Types are derived from the decoders, so the compiler
 * and the runtime checks cannot drift apart.
 *
 * Decoders rebuild their output in a fixed key order and reject unknown keys. As a result the
 * JSON of a decoded value is canonical and can be compared as text.
 */

/** Describes where and why validation failed. Never contains the offending value. */
export class DecodeError extends Error {
  constructor(
    readonly path: string,
    readonly reason: string,
  ) {
    super(`${path}: ${reason}`);
    this.name = 'DecodeError';
  }
}

export type Decoder<T> = (value: unknown, path?: string) => T;
export type Infer<D> = D extends Decoder<infer T> ? T : never;

const ROOT = '$';

export function string(
  options: { pattern?: RegExp; maxLength?: number; allowEmpty?: boolean } = {},
): Decoder<string> {
  const { pattern, maxLength = 2000, allowEmpty = false } = options;
  return (value, path = ROOT) => {
    if (typeof value !== 'string') throw new DecodeError(path, 'expected a string');
    if (!allowEmpty && value.trim() === '') throw new DecodeError(path, 'must not be empty');
    if (value.length > maxLength) throw new DecodeError(path, 'is too long');
    if (pattern && !pattern.test(value)) throw new DecodeError(path, 'has an invalid format');
    return value;
  };
}

export function number(options: { min: number; max: number; integer?: boolean }): Decoder<number> {
  const { min, max, integer = false } = options;
  return (value, path = ROOT) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new DecodeError(path, 'expected a finite number');
    }
    if (integer && !Number.isInteger(value)) throw new DecodeError(path, 'expected an integer');
    if (value < min || value > max) throw new DecodeError(path, 'is out of range');
    return value;
  };
}

export const boolean: Decoder<boolean> = (value, path = ROOT) => {
  if (typeof value !== 'boolean') throw new DecodeError(path, 'expected a boolean');
  return value;
};

export function literal<const T extends string | number>(...allowed: readonly T[]): Decoder<T> {
  return (value, path = ROOT) => {
    const match = allowed.find((candidate) => candidate === value);
    if (match === undefined) throw new DecodeError(path, `expected one of: ${allowed.join(', ')}`);
    return match;
  };
}

export function nullable<T>(decoder: Decoder<T>): Decoder<T | null> {
  return (value, path = ROOT) => (value === null ? null : decoder(value, path));
}

export function array<T>(
  decoder: Decoder<T>,
  options: { minLength?: number; maxLength?: number } = {},
): Decoder<T[]> {
  const { minLength = 0, maxLength = 1000 } = options;
  return (value, path = ROOT) => {
    if (!Array.isArray(value)) throw new DecodeError(path, 'expected an array');
    if (value.length < minLength) throw new DecodeError(path, 'has too few items');
    if (value.length > maxLength) throw new DecodeError(path, 'has too many items');
    return value.map((item, index) => decoder(item, `${path}[${index}]`));
  };
}

export type Shape = Record<string, Decoder<unknown>>;
type Decoded<S extends Shape> = { [K in keyof S]: Infer<S[K]> };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function object<S extends Shape>(shape: S): Decoder<Decoded<S>> {
  const keys = Object.keys(shape);
  return (value, path = ROOT) => {
    if (!isRecord(value)) throw new DecodeError(path, 'expected an object');
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(shape, key)) throw new DecodeError(path, 'has an unknown property');
    }
    const entries = keys.map((key) => {
      if (!Object.hasOwn(value, key)) throw new DecodeError(`${path}.${key}`, 'is missing');
      return [key, shape[key]?.(value[key], `${path}.${key}`)];
    });
    return Object.fromEntries(entries) as Decoded<S>;
  };
}

/** Union discriminated by a `kind` property. */
export function variant<D extends Record<string, Decoder<{ kind: string }>>>(
  decoders: D,
): Decoder<Infer<D[keyof D]>> {
  return (value, path = ROOT) => {
    const kind = isRecord(value) ? value['kind'] : undefined;
    const decoder =
      typeof kind === 'string' && Object.hasOwn(decoders, kind) ? decoders[kind] : undefined;
    if (!decoder) throw new DecodeError(`${path}.kind`, 'is not a known kind');
    return decoder(value, path) as Infer<D[keyof D]>;
  };
}

/** Adds a cross-field rule. `rule` returns a failure reason, or null when the value is valid. */
export function refine<T>(decoder: Decoder<T>, rule: (value: T) => string | null): Decoder<T> {
  return (value, path = ROOT) => {
    const decoded = decoder(value, path);
    const reason = rule(decoded);
    if (reason !== null) throw new DecodeError(path, reason);
    return decoded;
  };
}

/** Returns the first duplicated item, or null when all items are unique. */
export function findDuplicate(items: readonly string[]): string | null {
  return items.find((item, index) => items.indexOf(item) !== index) ?? null;
}
