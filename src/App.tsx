import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import { DesignScreen } from './components/DesignScreen';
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

/** Long side of the photo copy used for Look thumbnails. */
const THUMBNAIL_MAX_SIDE = 180;
const IMAGE_MIME_PREFIX = 'image/';

const DEFAULT_SETTINGS: TuningSettings = {
  colorCount: DEFAULT_DIFFICULTY.colorCount,
  detailLevel: DEFAULT_DIFFICULTY.detailLevel,
  blurRadius: DEFAULT_BLUR_RADIUS,
  ...DEFAULT_LOOK_PRESET.look,
};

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

export default function App() {
  const engine = useEngine();
  const thumbnailEngine = useEngine();
  const [file, setFile] = useState<File | null>(null);
  const [resolution, setResolution] = useState(DEFAULT_WORKING_RESOLUTION);
  const [settings, setSettings] = useState<TuningSettings>(DEFAULT_SETTINGS);
  const [source, setSource] = useState<SourceImage | null>(null);
  const [thumbnailSource, setThumbnailSource] = useState<SourceImage | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setSource(null);
      return;
    }
    let cancelled = false;
    loadSourceImage(file, resolution)
      .then((loaded) => !cancelled && setSource(loaded))
      .catch((err: unknown) => !cancelled && setError(`Could not read image: ${String(err)}`));
    return () => {
      cancelled = true;
    };
  }, [file, resolution]);

  useEffect(() => {
    if (!file) {
      setThumbnailSource(null);
      return;
    }
    let cancelled = false;
    loadSourceImage(file, THUMBNAIL_MAX_SIDE)
      .then((loaded) => !cancelled && setThumbnailSource(loaded))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [file]);

  const chooseFile = (chosen: File | undefined) => {
    if (!chosen || !chosen.type.startsWith(IMAGE_MIME_PREFIX)) return;
    setError(null);
    setSettings(DEFAULT_SETTINGS);
    setFile(chosen);
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    chooseFile(event.target.files?.[0]);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    chooseFile(event.dataTransfer.files[0]);
  };

  const resetToWelcome = () => {
    setActivePuzzle(null);
    setFile(null);
  };

  if (activePuzzle) {
    return <PlayScreen puzzle={activePuzzle} onExit={resetToWelcome} />;
  }

  if (file && source) {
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
        onNewPhoto={resetToWelcome}
        onStart={setActivePuzzle}
      />
    );
  }

  return (
    <main className="welcome" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
      <h1>Paint by Numbers</h1>
      <p>Turn any photo into a paint by numbers you can color in.</p>
      <label className="button primary welcome-button">
        {file ? 'Loading photo...' : 'Choose a photo'}
        <input type="file" accept="image/*" onChange={handleFileInput} hidden />
      </label>
      <p className="hint">or drop one here</p>
      {error && <p className="error-text">{error}</p>}
    </main>
  );
}
