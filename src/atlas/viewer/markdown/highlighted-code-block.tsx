import { HighlightedSource } from '@/components/highlighted-source';
import { MermaidDiagram } from '@/components/mermaid-diagram';

export const HighlightedCodeBlock = ({ code, language }: { code: string; language?: string }) =>
  language?.trim().toLowerCase() === 'mermaid' ? (
    <div className='my-7 rounded-lg border border-border/70 bg-background/50 p-4 [&_figure]:my-0'>
      <MermaidDiagram code={code} />
    </div>
  ) : (
    <HighlightedSource code={code} language={language} />
  );
