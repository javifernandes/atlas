import { useEffect, useState } from 'react';

type PublishedItemTranslation = {
  locale: string;
  markdown: string;
  stale: boolean;
};

export const usePublishedItemTranslations = (
  nodeId: string | undefined,
  workspaceSlug: string | undefined,
  projectionRevision: string,
) => {
  const [selection, setSelection] = useState<{ url: string; locale: string }>();
  const [result, setResult] = useState<{ key: string; translations: PublishedItemTranslation[] }>();
  const params = new URLSearchParams({ nodeId: nodeId ?? '', translations: 'published' });
  if (workspaceSlug) params.set('workspace', workspaceSlug);
  const url = `/api/node-content?${params}`;
  const key = JSON.stringify([url, projectionRevision]);

  useEffect(() => {
    if (!nodeId) return;
    const controller = new AbortController();
    const load = async () => {
      const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) return;
      const { translations }: { translations?: PublishedItemTranslation[] } = await response.json();
      if (!controller.signal.aborted && Array.isArray(translations)) {
        setResult({ key, translations });
      }
    };
    void load().catch(() => {
      // The original stays readable when published translations are unavailable.
    });
    return () => controller.abort();
  }, [key, nodeId, url]);

  const translations = nodeId && result?.key === key ? result.translations : [];
  const selected = selection?.url === url
    ? translations.find(translation => translation.locale === selection.locale)
    : undefined;
  return {
    selected,
    setLocale: (locale: string) => setSelection({ url, locale }),
    translations,
  };
};
