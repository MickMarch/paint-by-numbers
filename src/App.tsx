import { useEffect, useState } from 'react';
import { DesignScreen } from './components/DesignScreen';
import { GalleryScreen } from './components/GalleryScreen';
import { PlayScreen } from './components/PlayScreen';
import { PuzzleEngine } from './engine/client';
import {
  DEFAULT_BLUR_RADIUS,
  DEFAULT_DIFFICULTY,
  DEFAULT_LOOK_PRESET,
  DEFAULT_WORKING_RESOLUTION,
  type TuningSettings,
} from './engine/config';
import { loadSourceImage, type SourceImage } from './engine/image';
import type { Puzzle } from './engine/pipeline';
import {
  createProject,
  deleteProject,
  listProjects,
  loadProject,
  projectNameFromFile,
  type LoadedProject,
  type ProjectMeta,
} from './storage/projects';

/** Long side of the photo copy used for Look thumbnails. */
const THUMBNAIL_MAX_SIDE = 180;
const IMAGE_MIME_PREFIX = 'image/';

const DEFAULT_SETTINGS: TuningSettings = {
  colorCount: DEFAULT_DIFFICULTY.colorCount,
  detailLevel: DEFAULT_DIFFICULTY.detailLevel,
  blurRadius: DEFAULT_BLUR_RADIUS,
  ...DEFAULT_LOOK_PRESET.look,
};

interface Draft {
  photo: Blob;
  name: string;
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
  const [error, setError] = useState<string | null>(null);

  const source = useLoadedImage(draft?.photo ?? null, resolution, setError);
  const thumbnailSource = useLoadedImage(draft?.photo ?? null, THUMBNAIL_MAX_SIDE, setError);

  const refreshProjects = () =>
    listProjects()
      .then(setProjects)
      .catch((err: unknown) => {
        setProjects([]);
        setError(`Saved paintings are unavailable: ${String(err)}`);
      });

  useEffect(() => {
    void refreshProjects();
  }, []);

  const startDraft = (photo: Blob, name: string, draftSettings: TuningSettings, draftResolution: number) => {
    setError(null);
    setSettings(draftSettings);
    setResolution(draftResolution);
    setDraft({ photo, name });
  };

  const handleChoosePhoto = (file: File) => {
    if (!file.type.startsWith(IMAGE_MIME_PREFIX)) return;
    startDraft(file, projectNameFromFile(file), DEFAULT_SETTINGS, DEFAULT_WORKING_RESOLUTION);
  };

  const handleOpen = async (id: string) => {
    const project = await loadProject(id);
    if (project) setActiveProject(project);
    else setError('That painting could not be opened.');
  };

  const handleRemake = async (id: string) => {
    const project = await loadProject(id);
    if (!project) return;
    startDraft(project.data.photo, project.meta.name, project.data.settings, project.data.resolution);
  };

  const handleDelete = async (id: string) => {
    await deleteProject(id);
    await refreshProjects();
  };

  const handleStart = async (puzzle: Puzzle) => {
    if (!draft) return;
    try {
      const project = await createProject(draft.name, draft.photo, puzzle, settings, resolution);
      setDraft(null);
      setActiveProject(project);
    } catch (err) {
      setError(`Could not save this painting: ${String(err)}`);
    }
  };

  const returnToGallery = () => {
    setActiveProject(null);
    setDraft(null);
    void refreshProjects();
  };

  if (activeProject) {
    return <PlayScreen key={activeProject.meta.id} project={activeProject} onExit={returnToGallery} />;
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
        onNewPhoto={returnToGallery}
        onStart={handleStart}
      />
    );
  }

  return (
    <GalleryScreen
      projects={projects}
      error={error}
      loadingPhoto={draft !== null}
      onChoosePhoto={handleChoosePhoto}
      onOpen={handleOpen}
      onRemake={handleRemake}
      onDelete={handleDelete}
    />
  );
}
