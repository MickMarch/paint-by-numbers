/**
 * Backup file format (gzip-compressed):
 *   8 bytes  magic "PBNBAK01"
 *   4 bytes  manifest length (uint32, little endian)
 *   N bytes  manifest JSON (UTF-8)
 *   ...      binary parts referenced by the manifest
 *
 * Typed arrays and Blobs anywhere in a record are replaced in the manifest by part
 * references, so new record fields are carried along without format changes.
 */
import { STORAGE_NAMESPACE } from '../channel';
import { STORES, dbGetAll, dbPutMany, type StoreName } from './db';
import { loadWallet, mergeWallets, type Wallet } from './studio';

const MAGIC = 'PBNBAK01';
const FORMAT_VERSION = 1;
const HEADER_LENGTH_BYTES = 4;
const LITTLE_ENDIAN = true;
const COMPRESSION = 'gzip';
export const BACKUP_EXTENSION = '.pbn';
export const BACKUP_ACCEPT = `${BACKUP_EXTENSION},application/gzip,application/octet-stream`;
const BACKUP_MIME = 'application/octet-stream';
const BACKUP_FILE_PREFIX = `${STORAGE_NAMESPACE}-backup-`;
const ISO_DATE_LENGTH = 10;

const TYPED_ARRAYS = {
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
} as const;
type TypedArrayName = keyof typeof TYPED_ARRAYS;
type AnyTypedArray = InstanceType<(typeof TYPED_ARRAYS)[TypedArrayName]>;
type Bytes = Uint8Array<ArrayBuffer>;

interface PartRef {
  $part: number;
  $kind: 'typed' | 'blob';
  $type: string;
}

interface Manifest {
  version: number;
  createdAt: number;
  parts: number[];
  stores: Partial<Record<StoreName, unknown[]>>;
}

interface ProjectRecord {
  id: string;
  updatedAt?: number;
}

export interface RestoreResult {
  added: number;
  updated: number;
  skipped: number;
}

function isPartRef(value: unknown): value is PartRef {
  return typeof value === 'object' && value !== null && '$part' in value && '$kind' in value;
}

function typedArrayName(value: unknown): TypedArrayName | null {
  for (const name of Object.keys(TYPED_ARRAYS) as TypedArrayName[]) {
    if (value instanceof TYPED_ARRAYS[name]) return name;
  }
  return null;
}

async function encodeValue(value: unknown, parts: Bytes[]): Promise<unknown> {
  if (value instanceof Blob) {
    parts.push(new Uint8Array(await value.arrayBuffer()));
    return { $part: parts.length - 1, $kind: 'blob', $type: value.type } satisfies PartRef;
  }
  const typedName = typedArrayName(value);
  if (typedName) {
    const typed = value as AnyTypedArray;
    parts.push(new Uint8Array(typed.buffer.slice(typed.byteOffset, typed.byteOffset + typed.byteLength)));
    return { $part: parts.length - 1, $kind: 'typed', $type: typedName } satisfies PartRef;
  }
  if (Array.isArray(value)) return Promise.all(value.map((item) => encodeValue(item, parts)));
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = await encodeValue(item, parts);
    return out;
  }
  return value;
}

function decodeValue(value: unknown, parts: Bytes[]): unknown {
  if (isPartRef(value)) {
    const bytes = parts[value.$part];
    if (value.$kind === 'blob') return new Blob([bytes.slice()], { type: value.$type });
    const Ctor = TYPED_ARRAYS[value.$type as TypedArrayName];
    if (!Ctor) throw new Error(`Unknown data type in backup: ${value.$type}`);
    return new Ctor(bytes.slice().buffer);
  }
  if (Array.isArray(value)) return value.map((item) => decodeValue(item, parts));
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = decodeValue(item, parts);
    return out;
  }
  return value;
}

async function transform(data: Blob, stream: CompressionStream | DecompressionStream): Promise<Bytes> {
  const buffer = await new Response(data.stream().pipeThrough(stream)).arrayBuffer();
  return new Uint8Array(buffer);
}

/** Packs every saved painting into one compressed backup file. */
export async function createBackup(): Promise<{ blob: Blob; fileName: string; projectCount: number }> {
  const parts: Bytes[] = [];
  const stores: Manifest['stores'] = {};
  let projectCount = 0;
  for (const store of Object.values(STORES)) {
    const records = await dbGetAll<unknown>(store);
    if (store === STORES.meta) projectCount = records.length;
    stores[store] = (await encodeValue(records, parts)) as unknown[];
  }
  const manifest: Manifest = {
    version: FORMAT_VERSION,
    createdAt: Date.now(),
    parts: parts.map((part) => part.byteLength),
    stores,
  };
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest));
  const header = new Uint8Array(MAGIC.length + HEADER_LENGTH_BYTES);
  header.set(new TextEncoder().encode(MAGIC), 0);
  new DataView(header.buffer).setUint32(MAGIC.length, manifestBytes.byteLength, LITTLE_ENDIAN);

  const raw = new Blob([header, manifestBytes, ...parts]);
  const compressed = await transform(raw, new CompressionStream(COMPRESSION));
  const date = new Date().toISOString().slice(0, ISO_DATE_LENGTH);
  return {
    blob: new Blob([compressed], { type: BACKUP_MIME }),
    fileName: `${BACKUP_FILE_PREFIX}${date}${BACKUP_EXTENSION}`,
    projectCount,
  };
}

/**
 * Restores paintings from a backup. A painting already on this device is replaced
 * only when the backup copy is newer, so restoring an old file never loses work.
 */
export async function restoreBackup(file: Blob): Promise<RestoreResult> {
  let bytes: Bytes;
  try {
    bytes = await transform(file, new DecompressionStream(COMPRESSION));
  } catch {
    throw new Error('This file is not a Paint by Numbers backup.');
  }
  const magic = new TextDecoder().decode(bytes.subarray(0, MAGIC.length));
  if (magic !== MAGIC) throw new Error('This file is not a Paint by Numbers backup.');
  const manifestLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(MAGIC.length, LITTLE_ENDIAN);
  const manifestStart = MAGIC.length + HEADER_LENGTH_BYTES;
  const manifest = JSON.parse(
    new TextDecoder().decode(bytes.subarray(manifestStart, manifestStart + manifestLength)),
  ) as Manifest;
  if (manifest.version > FORMAT_VERSION) {
    throw new Error('This backup was made by a newer version of the app. Reload the app and try again.');
  }

  const parts: Bytes[] = [];
  let offset = manifestStart + manifestLength;
  for (const length of manifest.parts) {
    parts.push(bytes.subarray(offset, offset + length));
    offset += length;
  }

  const incomingMeta = (manifest.stores[STORES.meta] ?? []) as ProjectRecord[];
  const existingMeta = new Map((await dbGetAll<ProjectRecord>(STORES.meta)).map((meta) => [meta.id, meta]));
  const accepted = new Set<string>();
  const result: RestoreResult = { added: 0, updated: 0, skipped: 0 };
  for (const meta of incomingMeta) {
    const existing = existingMeta.get(meta.id);
    if (!existing) {
      accepted.add(meta.id);
      result.added++;
    } else if ((meta.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
      accepted.add(meta.id);
      result.updated++;
    } else {
      result.skipped++;
    }
  }

  const writes: { store: StoreName; value: { id: string } }[] = [];
  for (const store of Object.values(STORES)) {
    for (const record of manifest.stores[store] ?? []) {
      const decoded = decodeValue(record, parts) as ProjectRecord;
      if (accepted.has(decoded.id)) writes.push({ store, value: decoded });
    }
  }
  // The wallet belongs to no painting, so it is merged rather than replaced.
  const incomingWallet = (manifest.stores[STORES.studio] ?? [])[0] as Partial<Wallet> | undefined;
  if (incomingWallet) writes.push({ store: STORES.studio, value: mergeWallets(await loadWallet(), incomingWallet) });
  if (writes.length > 0) await dbPutMany(writes);
  return result;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url));
}
