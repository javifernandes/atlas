import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/classes';

type CodeRenderState = {
  highlighted: boolean;
  html: string;
};
const codeLanguageAliases: Record<string, string> = {
  cjs: 'javascript',
  js: 'javascript',
  jsx: 'jsx',
  md: 'markdown',
  mermaid: 'mermaid',
  mjs: 'javascript',
  sh: 'bash',
  shell: 'bash',
  ts: 'typescript',
  tsx: 'tsx',
  yml: 'yaml',
  zsh: 'bash',
};

const normalizeCodeLanguage = (language?: string) => {
  const normalizedLanguage = language?.trim().toLowerCase();

  if (!normalizedLanguage) {
    return 'text';
  }

  return codeLanguageAliases[normalizedLanguage] ?? normalizedLanguage;
};

const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

const plainCodeHtml = (code: string) => `<pre class="shiki"><code>${escapeHtml(code)}</code></pre>`;

export const HighlightedSource = ({ code, language }: { code: string; language?: string }) => {
  const mappedLanguage = useMemo(() => normalizeCodeLanguage(language), [language]);
  const languageLabel = (language || mappedLanguage).toUpperCase();
  const [renderState, setRenderState] = useState<CodeRenderState>(() => ({
    highlighted: false,
    html: plainCodeHtml(code),
  }));

  useEffect(() => {
    let cancelled = false;
    setRenderState({ highlighted: false, html: plainCodeHtml(code) });

    if (mappedLanguage === 'text') {
      return () => {
        cancelled = true;
      };
    }

    const renderHighlightedCode = async () => {
      try {
        const { codeToHtml, getSingletonHighlighter } = await import('shiki/bundle/web');
        const options = {
          defaultColor: false as const,
          lang: mappedLanguage as Parameters<typeof codeToHtml>[1]['lang'],
          themes: {
            dark: 'github-dark',
            light: 'github-light',
          },
        } as const;
        const html = mappedLanguage === 'mermaid'
          ? (await getSingletonHighlighter({
              langs: [(await import('shiki/langs/mermaid.mjs')).default],
              themes: Object.values(options.themes),
            })).codeToHtml(code, { ...options, lang: 'mermaid' })
          : await codeToHtml(code, options);

        if (!cancelled) {
          setRenderState({ highlighted: true, html });
        }
      } catch {
        if (!cancelled) {
          setRenderState({ highlighted: false, html: plainCodeHtml(code) });
        }
      }
    };

    void renderHighlightedCode();

    return () => {
      cancelled = true;
    };
  }, [code, mappedLanguage]);

  return (
    <figure className='my-7'>
      <div className='relative overflow-hidden rounded-lg border border-border/80 bg-background/80 shadow-inner'>
        <div className='pointer-events-none absolute right-3 top-3 z-10 rounded border border-border/70 bg-card/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-normal text-muted-foreground backdrop-blur'>
          {languageLabel}
        </div>
        <div
          className={cn(
            'overflow-x-auto text-[13px] leading-6',
            '[&_.shiki]:!m-0 [&_.shiki]:!bg-transparent [&_.shiki]:p-4 [&_.shiki]:pr-20',
            '[&_.shiki_code]:font-mono [&_.line]:min-h-[1.45rem]',
            !renderState.highlighted && 'text-muted-foreground',
          )}
          dangerouslySetInnerHTML={{ __html: renderState.html }}
        />
      </div>
    </figure>
  );
};
