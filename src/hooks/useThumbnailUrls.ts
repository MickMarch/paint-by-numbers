import { useEffect, useState } from 'react';
import { loadThumbnail, type ProjectMeta } from '../storage/projects';

/** Object URLs for each painting's saved thumbnail, revoked when the list changes. */
export function useThumbnailUrls(projects: ProjectMeta[] | null): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!projects) return;
    let cancelled = false;
    const created: string[] = [];
    void Promise.all(
      projects.map(async (project) => {
        const blob = await loadThumbnail(project.id);
        if (!blob || cancelled) return null;
        const url = URL.createObjectURL(blob);
        created.push(url);
        return [project.id, url] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      setUrls(Object.fromEntries(entries.filter((entry) => entry !== null)));
    });
    return () => {
      cancelled = true;
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [projects]);
  return urls;
}
