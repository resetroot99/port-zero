export type Address = Readonly<{
  version: 1;
  veil: number;
  path: readonly string[];
  local: string;
}>;

const DECIMAL = /^(0|[1-9][0-9]*)$/;
const RADIX = 36;
const maxInput = 16_384;

function validate(address: Address) {
  if (address.version !== 1 || !Number.isInteger(address.veil) || address.veil < 1 || address.veil > 7) {
    throw new Error('Unsupported coordinate version or Veil');
  }
  if (!Array.isArray(address.path) || !address.path.every(validDecimal) || !validDecimal(address.local)) {
    throw new Error('Coordinate integers must be canonical nonnegative decimal strings');
  }
}

function validDecimal(value: unknown): value is string {
  return typeof value === 'string' && DECIMAL.test(value);
}

export function encodeAddress(address: Address): string {
  validate(address);
  return [String(address.version), String(address.veil), ...address.path, address.local]
    .map(value => `${value.length}:${value}`).join('');
}

export function decodeAddress(encoded: string): Address {
  if (encoded.length > maxInput) throw new Error('Coordinate exceeds the inline request budget');
  const fields: string[] = [];
  let cursor = 0;
  while (cursor < encoded.length) {
    const separator = encoded.indexOf(':', cursor);
    if (separator < 0 || separator - cursor > String(maxInput).length) throw new Error('Invalid coordinate length');
    const count = encoded.slice(cursor, separator);
    if (!DECIMAL.test(count) || count === '0') throw new Error('Invalid coordinate length');
    const end = separator + 1 + Number(count);
    if (end > encoded.length) throw new Error('Truncated coordinate');
    const field = encoded.slice(separator + 1, end);
    if (!validDecimal(field)) throw new Error('Invalid coordinate integer');
    fields.push(field);
    cursor = end;
  }
  if (fields.length < 3 || fields[0] !== '1') throw new Error('Unsupported or incomplete coordinate');
  const address = { version: 1 as const, veil: Number(fields[1]), path: fields.slice(2, -1), local: fields[fields.length - 1] };
  validate(address);
  return address;
}

export function childRegion(parent: Address, segment: string): Address {
  const child = { ...parent, path: [...parent.path, segment], local: '0' };
  validate(child);
  return child;
}

export function regionSeed(address: Address, generatorVersion: number): string {
  if (!Number.isSafeInteger(generatorVersion) || generatorVersion < 1) throw new Error('Invalid generator version');
  const key = `infinity/layout/${generatorVersion}/${encodeAddress(address)}`;
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < key.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(key.charCodeAt(i))) * 0x100000001b3n);
  }
  return hash.toString(RADIX);
}
