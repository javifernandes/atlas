import { useEffect, useMemo, useState } from 'react';
import { MermaidDiagram } from '@/components/mermaid-diagram';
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

export const HighlightedCodeBlock = ({ code, language }: { code: string; language?: string }) => {
  const mappedLanguage = useMemo(() => normalizeCodeLanguage(language), [language]);
  const languageLabel = (language || mappedLanguage).toUpperCase();
  const [renderState, setRenderState] = useState<CodeRenderState>(() => ({
    highlighted: false,
    html: plainCodeHtml(code),
  }));

  useEffect(() => {
    let cancelled = false;
    setRenderState({ highlighted: false, html: plainCodeHtml(code) });

    if (mappedLanguage === 'text' || mappedLanguage === 'mermaid') {
      return () => {
        cancelled = true;
      };
    }

    const renderHighlightedCode = async () => {
      try {
        const { codeToHtml } = await import('shiki/bundle/web');
        const html = await codeToHtml(code, {
          defaultColor: false,
          lang: mappedLanguage as Parameters<typeof codeToHtml>[1]['lang'],
          themes: {
            dark: 'github-dark',
            light: 'github-light',
          },
        });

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

  if (mappedLanguage === 'mermaid') {
    return (
      <div className='my-7 rounded-lg border border-border/70 bg-background/50 p-4 [&_figure]:my-0'>
        <MermaidDiagram code={code} />
      </div>
    );
  }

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
