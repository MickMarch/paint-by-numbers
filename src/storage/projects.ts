import type { BoardColorId } from '../engine/boards';
import type { TuningSettings } from '../engine/config';
import type { PhotoCredit } from '../engine/dailyPhoto';
import type { Puzzle } from '../engine/pipeline';
import { freshRealistic, type RealisticProgress } from '../engine/realistic';
import { STORES, dbDeleteEverywhere, dbGet, dbGetAll, dbPut, dbPutMany } from './db';

export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Painted share of the image, 0..100. */
  percent: number;
  width: number;
  height: number;
}

export interface ProjectData {
  id: string;
  puzzle: Puzzle;
  settings: TuningSettings;
  resolution: number;
  /** Original photo, kept so the project can be remade with different settings. */
  photo: Blob;
  /** Set when the photo was downloaded from a free photo service. */
  credit?: PhotoCredit;
}

export interface ProjectProgress {
  id: string;
  filled: Uint8Array;
  /** Regions in the order they were painted, for replay. */
  fillOrder: Int32Array;
  selectedColor: number | null;
  /** Set on realistic paintings, whose `filled` only says that an area has some paint. */
  realistic?: RealisticProgress;
}

interface ThumbRecord {
  id: string;
  blob: Blob;
}

export interface LoadedProject {
  meta: ProjectMeta;
  data: ProjectData;
  progress: ProjectProgress;
}

const FILE_EXTENSION = /\.[^.]+$/;
const DEFAULT_PROJECT_NAME = 'Untitled painting';

export function projectNameFromFile(file: Blob): string {
  const name = file instanceof File ? file.name.replace(FILE_EXTENSION, '').trim() : '';
  return name || DEFAULT_PROJECT_NAME;
}

/** Asks the browser not to evict saved paintings under storage pressure. */
async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Best effort: storage still works without the persistence grant.
  }
}

async function writeFreshProject(
  id: string,
  createdAt: number,
  name: string,
  photo: Blob,
  puzzle: Puzzle,
  settings: TuningSettings,
  resolution: number,
  credit?: PhotoCredit,
): Promise<LoadedProject> {
  const meta: ProjectMeta = {
    id,
    name,
    createdAt,
    updatedAt: Date.now(),
    percent: 0,
    width: puzzle.width,
    height: puzzle.height,
  };
  const data: ProjectData = { id, puzzle, settings, resolution, photo, credit };
  const progress: ProjectProgress = {
    id,
    filled: new Uint8Array(puzzle.regionCount),
    fillOrder: new Int32Array(0),
    selectedColor: 0,
    ...(puzzle.realistic && { realistic: freshRealistic(puzzle.regionCount) }),
  };
  await dbPutMany([
    { store: STORES.meta, value: meta },
    { store: STORES.data, value: data },
    { store: STORES.progress, value: progress },
  ]);
  void requestPersistentStorage();
  return { meta, data, progress };
}

export function createProject(
  name: string,
  photo: Blob,
  puzzle: Puzzle,
  settings: TuningSettings,
  resolution: number,
  credit?: PhotoCredit,
): Promise<LoadedProject> {
  return writeFreshProject(crypto.randomUUID(), Date.now(), name, photo, puzzle, settings, resolution, credit);
}

/** Overwrites a painting with a new puzzle, clearing its progress but keeping its id and creation date. */
export async function replaceProject(
  id: string,
  name: string,
  photo: Blob,
  puzzle: Puzzle,
  settings: TuningSettings,
  resolution: number,
  credit?: PhotoCredit,
): Promise<LoadedProject> {
  const existing = await dbGet<ProjectMeta>(STORES.meta, id);
  return writeFreshProject(id, existing?.createdAt ?? Date.now(), name, photo, puzzle, settings, resolution, credit);
}

export async function listProjects(): Promise<ProjectMeta[]> {
  const all = await dbGetAll<ProjectMeta>(STORES.meta);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProject(id: string): Promise<LoadedProject | null> {
  const [meta, data, progress] = await Promise.all([
    dbGet<ProjectMeta>(STORES.meta, id),
    dbGet<ProjectData>(STORES.data, id),
    dbGet<ProjectProgress>(STORES.progress, id),
  ]);
  if (!meta || !data || !progress) return null;
  return { meta, data, progress };
}

export async function saveProgress(meta: ProjectMeta, progress: ProjectProgress): Promise<void> {
  await dbPutMany([
    { store: STORES.meta, value: meta },
    { store: STORES.progress, value: progress },
  ]);
}

/** Renames a painting without touching its dates, so it keeps its place in every list. */
export async function renameProject(id: string, name: string): Promise<void> {
  const meta = await dbGet<ProjectMeta>(STORES.meta, id);
  if (!meta) return;
  const renamed: ProjectMeta = { ...meta, name };
  await dbPut(STORES.meta, renamed);
}

/** Sets the board behind a pixel art painting, keeping its progress and dates. */
export async function setBoardColor(id: string, boardColor: BoardColorId): Promise<LoadedProject | null> {
  const project = await loadProject(id);
  if (!project || project.data.puzzle.kind !== 'beads') return null;
  const { puzzle, settings } = project.data;
  // Settings keep it too, so a remake starts on the same board.
  const data: ProjectData = {
    ...project.data,
    puzzle: { ...puzzle, boardColor },
    settings: { ...settings, boardColor },
  };
  await dbPut(STORES.data, data);
  return { ...project, data };
}

/** Thumbs-store slot for the latest painting as it hangs in the chosen room. */
const SHOWCASE_SNAPSHOT_ID = 'showcase-snapshot';

interface SnapshotRecord extends ThumbRecord {
  artId: string;
}

export async function saveShowcaseSnapshot(artId: string, blob: Blob): Promise<void> {
  const record: SnapshotRecord = { id: SHOWCASE_SNAPSHOT_ID, artId, blob };
  await dbPut(STORES.thumbs, record);
}

/** The room snapshot, if it shows this painting. */
export async function loadShowcaseSnapshot(artId: string): Promise<Blob | null> {
  const record = await dbGet<SnapshotRecord>(STORES.thumbs, SHOWCASE_SNAPSHOT_ID);
  return record?.artId === artId ? record.blob : null;
}

export async function saveThumbnail(id: string, blob: Blob): Promise<void> {
  const record: ThumbRecord = { id, blob };
  await dbPut(STORES.thumbs, record);
}

export async function loadThumbnail(id: string): Promise<Blob | null> {
  const record = await dbGet<ThumbRecord>(STORES.thumbs, id);
  return record?.blob ?? null;
}

export async function deleteProject(id: string): Promise<void> {
  await dbDeleteEverywhere(id);
}
