import { useEffect, useState } from 'react';
import { DesignScreen } from './components/DesignScreen';
import { GalleryScreen } from './components/GalleryScreen';
import { ArtGridScreen } from './components/ArtGridScreen';
import { MysteryDesignScreen } from './components/MysteryDesignScreen';
import { PlayScreen } from './components/PlayScreen';
import { PrintKitScreen } from './components/PrintKitScreen';
import type { RemakeMode } from './components/RemakeDialog';
import { SaveImageDialog } from './components/SaveImageDialog';
import { ShowcaseScreen } from './components/ShowcaseScreen';
import { PuzzleEngine } from './engine/client';
import {
  DEFAULT_BEAD_SHORT_SIDE,
  DEFAULT_BLUR_RADIUS,
  DEFAULT_DIFFICULTY,
  DEFAULT_PUZZLE_KIND,
  DEFAULT_LOOK_PRESET,
  DEFAULT_WORKING_RESOLUTION,
  sameSettings,
  type TuningSettings,
} from './engine/config';
import { downloadDailyPhoto, type DailyPreview, type PhotoCredit } from './engine/dailyPhoto';
import { loadSourceImage, type SourceImage } from './engine/image';
import { randomSurpriseTheme, surprisePalette } from './engine/surprise';
import { isSecretPicture, type Puzzle } from './engine/pipeline';
import { asPainted } from './engine/realistic';
import { createBackup, downloadBlob, restoreBackup } from './storage/backup';
import { preferences } from './storage/preferences';
import {
  createProject,
  deleteProject,
  listProjects,
  loadProject,
  projectNameFromFile,
  renameProject,
  replaceProject,
  type LoadedProject,
  type ProjectMeta,
} from './storage/projects';
import {
  isFinished,
  loadWallet,
  markRepainting,
  nextRoomProgress,
  rewardFinished,
  upcomingReward,
  updateOptions,
  type Wallet,
} from './storage/studio';
import { ArtistNameDialog } from './components/ArtistNameDialog';
import { forgetArt } from './studio/artImage';
import { preloadShowcase } from './studio/preload';

/** Long side of the photo copy used for Look thumbnails. */
const THUMBNAIL_MAX_SIDE = 180;
const IMAGE_MIME_PREFIX = 'image/';

const DEFAULT_SETTINGS: TuningSettings = {
  kind: DEFAULT_PUZZLE_KIND,
  beadShortSide: DEFAULT_BEAD_SHORT_SIDE,
  colorCount: DEFAULT_DIFFICULTY.colorCount,
  detailLevel: DEFAULT_DIFFICULTY.detailLevel,
  blurRadius: DEFAULT_BLUR_RADIUS,
  ...DEFAULT_LOOK_PRESET.look,
};

interface Draft {
  photo: Blob;
  name: string;
  credit?: PhotoCredit;
  /** Set when a remake should overwrite this painting instead of adding a new one. */
  replaceId?: string;
  /** The picture is a surprise, so only its outlines are shown. */
  mystery?: boolean;
}

/** Gives a surprise painting its random theme once, when it is saved, so the design preview never shows it. */
function withSurpriseColors(puzzle: Puzzle, settings: TuningSettings): Puzzle {
  if (!settings.surprise) return puzzle;
  const theme = randomSurpriseTheme();
  return { ...puzzle, palette: surprisePalette(puzzle.palette, puzzle.colorCount, theme), surpriseTheme: theme.id };
}

/** Separate workers keep thumbnail renders from delaying the main preview. */
function useEngine(): PuzzleEngine | null {
  const [engine, setEngine] = useState<PuzzleEngine | null>(null);
  useEffect(() => {
    const created = new PuzzleEngine();
    setEngine(created);
    return () => created.dispose();
  }, []);
  return engine;
}

function useLoadedImage(photo: Blob | null, maxSide: number, onError: (message: string) => void) {
  const [image, setImage] = useState<SourceImage | null>(null);
  useEffect(() => {
    setImage(null);
    if (!photo) return;
    let cancelled = false;
    loadSourceImage(photo, maxSide)
      .then((loaded) => !cancelled && setImage(loaded))
      .catch((err: unknown) => !cancelled && onError(`Could not read image: ${String(err)}`));
    return () => {
      cancelled = true;
    };
  }, [photo, maxSide]);
  return image;
}

export default function App() {
  const engine = useEngine();
  const thumbnailEngine = useEngine();
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [resolution, setResolution] = useState(DEFAULT_WORKING_RESOLUTION);
  const [settings, setSettings] = useState<TuningSettings>(DEFAULT_SETTINGS);
  const [activeProject, setActiveProject] = useState<LoadedProject | null>(null);
  const [printProject, setPrintProject] = useState<LoadedProject | null>(null);
  const [saveProject, setSaveProject] = useState<LoadedProject | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [artGrid, setArtGrid] = useState(preferences.artGrid);
  const [arrivingId, setArrivingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetchingDaily, setFetchingDaily] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState(preferences.lastBackupAt);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const source = useLoadedImage(draft?.photo ?? null, resolution, setError);
  const thumbnailSource = useLoadedImage(draft?.photo ?? null, THUMBNAIL_MAX_SIDE, setError);

  const refreshProjects = () =>
    listProjects()
      .then(async (list) => {
        setProjects(list);
        // Finished paintings pay coins once, including ones finished before coins existed.
        const { wallet: paid } = await rewardFinished(list);
        setWallet(paid);
      })
      .catch((err: unknown) => {
        setProjects([]);
        setError(`Saved paintings are unavailable: ${String(err)}`);
        void loadWallet().then(setWallet);
      });

  useEffect(() => {
    void refreshProjects();
  }, []);

  const firstFinishedId = projects?.find(isFinished)?.id;
  const walletLoaded = wallet !== null;
  useEffect(() => {
    if (!walletLoaded || showcaseOpen) return;
    return preloadShowcase(firstFinishedId);
  }, [firstFinishedId, walletLoaded, showcaseOpen]);
  const [nameAsked, setNameAsked] = useState(false);
  const saveArtistName = async (name: string) => {
    if (wallet) setWallet(await updateOptions(wallet, { artistName: name }));
    setNameAsked(true);
  };

  const startDraft = (nextDraft: Draft, draftSettings: TuningSettings, draftResolution: number) => {
    setError(null);
    setSettings(draftSettings);
    setResolution(draftResolution);
    setDraft(nextDraft);
  };

  const handleDailyPhoto = async (preview: DailyPreview) => {
    setError(null);
    setFetchingDaily(true);
    try {
      const daily = await downloadDailyPhoto(preview);
      startDraft(
        { photo: daily.blob, name: daily.name, credit: daily.credit, mystery: true },
        DEFAULT_SETTINGS,
        DEFAULT_WORKING_RESOLUTION,
      );
    } catch (err) {
      setError(`Could not download today's photo. Check your connection and try again. (${String(err)})`);
    } finally {
      setFetchingDaily(false);
    }
  };

  const handleChoosePhoto = (file: File) => {
    if (!file.type.startsWith(IMAGE_MIME_PREFIX)) return;
    startDraft({ photo: file, name: projectNameFromFile(file) }, DEFAULT_SETTINGS, DEFAULT_WORKING_RESOLUTION);
  };

  const handleOpen = async (id: string) => {
    const project = await loadProject(id);
    if (project) setActiveProject(project);
    else setError('That painting could not be opened.');
  };

  const handleRemake = async (id: string, mode: RemakeMode) => {
    const project = await loadProject(id);
    if (!project) return;
    const { photo, settings, resolution, credit } = project.data;
    const replaceId = mode === 'replace' ? id : undefined;
    // Once painted the picture is no longer a surprise, so a remake gets every option.
    const mystery = project.data.puzzle.mystery && !isFinished(project.meta);
    startDraft({ photo, name: project.meta.name, credit, replaceId, mystery }, settings, resolution);
  };

  const handleSaveImage = async (id: string) => {
    const project = await loadProject(id);
    if (project) setSaveProject(project);
    else setError('That painting could not be opened.');
  };

  const handlePrint = async (id: string) => {
    const project = await loadProject(id);
    if (project) setPrintProject(project);
    else setError('That painting could not be opened.');
  };

  const handleDelete = async (id: string) => {
    await deleteProject(id);
    forgetArt(id);
    await refreshProjects();
  };

  const handleStart = async (puzzle: Puzzle) => {
    if (!draft) return;
    try {
      const { name, photo, credit, replaceId, mystery } = draft;
      const finalPuzzle = { ...withSurpriseColors(puzzle, settings), mystery, realistic: settings.realistic };
      if (replaceId) forgetArt(replaceId);
      const previous = replaceId ? await loadProject(replaceId) : null;
      const project = replaceId
        ? await replaceProject(replaceId, name, photo, finalPuzzle, settings, resolution, credit)
        : await createProject(name, photo, finalPuzzle, settings, resolution, credit);
      if (replaceId && previous) {
        const changed = previous.data.resolution !== resolution || !sameSettings(previous.data.settings, settings);
        setWallet(await markRepainting(replaceId, changed));
      }
      setDraft(null);
      setActiveProject(project);
    } catch (err) {
      setError(`Could not save this painting: ${String(err)}`);
    }
  };

  const handleBackup = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const { blob, fileName, projectCount } = await createBackup();
      downloadBlob(blob, fileName);
      preferences.markBackedUp();
      setLastBackupAt(preferences.lastBackupAt());
      const plural = projectCount === 1 ? 'painting' : 'paintings';
      setBackupMessage(`Saved ${projectCount} ${plural} to ${fileName}. Keep it somewhere safe, like cloud storage.`);
    } catch (err) {
      setBackupMessage(`Backup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestore = async (file: File) => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const { added, updated, skipped } = await restoreBackup(file);
      const parts = [`${added} added`, `${updated} updated`];
      if (skipped > 0) parts.push(`${skipped} already up to date`);
      setBackupMessage(`Restore complete: ${parts.join(', ')}.`);
      await refreshProjects();
    } catch (err) {
      setBackupMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(false);
    }
  };

  const hangFinished = async (id: string) => {
    setActiveProject(null);
    setDraft(null);
    await refreshProjects();
    setArrivingId(id);
    setShowcaseOpen(true);
  };

  const handleRename = async (id: string, name: string) => {
    await renameProject(id, name);
    await refreshProjects();
  };

  const returnToGallery = () => {
    setActiveProject(null);
    setDraft(null);
    void refreshProjects();
  };

  if (printProject) {
    return (
      <PrintKitScreen
        name={printProject.meta.name}
        puzzle={printProject.data.puzzle}
        credit={printProject.data.credit}
        hideReference={isSecretPicture(printProject.data.puzzle) && !isFinished(printProject.meta)}
        onClose={() => setPrintProject(null)}
      />
    );
  }

  if (activeProject) {
    return (
      <PlayScreen
        key={activeProject.meta.id}
        project={activeProject}
        rewardFor={(outcome) =>
          wallet && upcomingReward(wallet, activeProject.meta.id, activeProject.data.puzzle, outcome)
        }
        onExit={returnToGallery}
        onHang={(id) => void hangFinished(id)}
      />
    );
  }

  if (draft?.mystery && source) {
    return (
      <MysteryDesignScreen
        engine={engine}
        source={source}
        name={draft.name}
        settings={settings}
        onSettingsChange={setSettings}
        credit={draft.credit}
        onCancel={returnToGallery}
        onStart={handleStart}
      />
    );
  }

  if (draft && source) {
    return (
      <DesignScreen
        engine={engine}
        thumbnailEngine={thumbnailEngine}
        source={source}
        thumbnailSource={thumbnailSource}
        settings={settings}
        onSettingsChange={setSettings}
        resolution={resolution}
        onResolutionChange={setResolution}
        credit={draft.credit}
        onNewPhoto={returnToGallery}
        onStart={handleStart}
      />
    );
  }

  const saveDialog = saveProject && (
    <SaveImageDialog
      name={saveProject.meta.name}
      puzzle={asPainted(saveProject.data.puzzle, saveProject.progress.realistic)}
      filled={saveProject.progress.filled}
      onClose={() => setSaveProject(null)}
    />
  );

  const showArtGrid = (enabled: boolean) => {
    preferences.setArtGrid(enabled);
    setArtGrid(enabled);
  };

  const closeMyArt = () => {
    setShowcaseOpen(false);
    setArrivingId(null);
  };

  if (showcaseOpen && wallet && artGrid && !arrivingId) {
    return (
      <ArtGridScreen
        finished={(projects ?? []).filter(isFinished)}
        finishedAt={wallet.finishedAt}
        onOpen={(id) => void handleOpen(id)}
        onShowRoom={() => showArtGrid(false)}
        onClose={closeMyArt}
      />
    );
  }

  if (showcaseOpen && wallet) {
    return (
      <>
        <ShowcaseScreen
          finished={(projects ?? []).filter(isFinished)}
          wallet={wallet}
          onWalletChange={setWallet}
          onClose={closeMyArt}
          onShowGrid={() => {
            setArrivingId(null);
            showArtGrid(true);
          }}
          onRename={(id, name) => void handleRename(id, name)}
          arrivingId={arrivingId}
          onSaveImage={handleSaveImage}
          onPrint={handlePrint}
          onRemake={(id, mode) => {
            setShowcaseOpen(false);
            void handleRemake(id, mode);
          }}
          onDelete={handleDelete}
        />
        {saveDialog}
      </>
    );
  }

  return (
    <>
      <GalleryScreen
        projects={projects}
        error={error}
        loadingPhoto={draft !== null || fetchingDaily}
        onChoosePhoto={handleChoosePhoto}
        engine={thumbnailEngine}
        onDailyPhoto={handleDailyPhoto}
        onOpen={handleOpen}
        onRemake={handleRemake}
        onPrint={handlePrint}
        onDelete={handleDelete}
        lastBackupAt={lastBackupAt}
        backupBusy={backupBusy}
        backupMessage={backupMessage}
        onBackup={handleBackup}
        onRestore={handleRestore}
        onSaveImage={handleSaveImage}
        coins={wallet?.coins ?? 0}
        nextRoom={wallet && nextRoomProgress(wallet)}
        onOpenShowcase={() => setShowcaseOpen(true)}
      />
      {wallet && !wallet.artistName && !nameAsked && (
        <ArtistNameDialog onSave={(name) => void saveArtistName(name)} onSkip={() => setNameAsked(true)} />
      )}
      {saveDialog}
    </>
  );
}
