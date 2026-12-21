import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleDashed,
  ExternalLink,
  X,
} from 'lucide-react';
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getStorybookEvidenceForItem,
  getStorybookPreviewUrl,
} from '@/atlas/evidence/storybook-evidence';
import {
  getEntityItemModel,
  getInteractionItemModel,
  getOperationItemModel,
  getPackageItemModel,
  type InteractionItemModel,
} from '@/atlas/model/item-kind';
import {
  buildOperationPseudocodeLines,
  type OperationPseudocodeLine,
} from '@/atlas/markdown/operation-model';
import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { InteractionEvidence, StorybookPreview } from '@/atlas/viewer/interaction-evidence';
import {
  buildInteractionLensProjection,
  type InteractionLensStep,
} from '@/atlas/viewer/interaction-lens';
import {
  buildActivityGraphLensProjection,
  type ActivityGraphLensNode,
} from '@/atlas/viewer/activity-graph-lens';
import { getItemKindPresentation } from '@/atlas/viewer/item-kind-presentations';
import { cn } from '@/lib/classes';
import { InteractionActivityGraphLens } from './interaction-activity-graph';
import { IconButton } from '../explorer-presentation';
import { type MarkdownRenderContext } from '../markdown/markdown-references';

export const sourceFileHref = (node: PlanWorkstreamNode) => {
  if (!node.sourceRepository || !node.sourcePath) return null;
  const revision = node.sourceRevisionKind === 'git' ? node.sourceRevision : 'main';

  return `https://github.com/${node.sourceRepository}/blob/${encodeURIComponent(revision || 'main')}/${node.sourcePath
    .split('/')
    .map(part => encodeURIComponent(part))
    .join('/')}`;
};

const packageCodeHref = (node: PlanWorkstreamNode) => {
  const model = getPackageItemModel(node);

  if (!node.sourceRepository || !model) return null;
  const revision = node.sourceRevisionKind === 'git' ? node.sourceRevision : 'main';
  const encodedPath = model.path
    .split('/')
    .filter(part => part && part !== '.')
    .map(part => encodeURIComponent(part))
    .join('/');

  return `https://github.com/${node.sourceRepository}/tree/${encodeURIComponent(revision || 'main')}${encodedPath ? `/${encodedPath}` : ''}`;
};

const PackageOverview = ({ node }: { node: PlanWorkstreamNode }) => {
  const model = getPackageItemModel(node);

  if (!model) return null;

  const codeHref = packageCodeHref(node);
  const manifestHref = sourceFileHref(node);
  const facts = [
    model.name ? { label: 'Package', value: model.name } : null,
    model.packageType ? { label: 'Type', value: model.packageType } : null,
    { label: 'Path', value: model.path },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact));

  if (facts.length === 0 && !codeHref && !manifestHref) return null;

  return (
    <section aria-label='Package details' className='rounded-lg border border-border/70 bg-muted/20 p-4'>
      <div className='grid gap-4 sm:grid-cols-3'>
        {facts.map(fact => (
          <div key={fact.label} className='min-w-0'>
            <div className='font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground'>
              {fact.label}
            </div>
            <div className='mt-1 truncate font-mono text-sm text-foreground' title={fact.value}>
              {fact.value}
            </div>
          </div>
        ))}
      </div>
      {codeHref || manifestHref ? (
        <div className='mt-4 flex flex-wrap gap-4 border-t border-border/60 pt-3 text-sm'>
          {codeHref ? (
            <a className='inline-flex items-center gap-1.5 text-primary hover:underline' href={codeHref} rel='noreferrer' target='_blank'>
              Browse code <ExternalLink className='size-3.5' />
            </a>
          ) : null}
          {manifestHref ? (
            <a className='inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground hover:underline' href={manifestHref} rel='noreferrer' target='_blank'>
              View manifest <ExternalLink className='size-3.5' />
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};

const OperationPseudocodeValue = ({
  context,
  line,
}: {
  context: MarkdownRenderContext;
  line: OperationPseudocodeLine;
}) => {
  if (!line.value) return null;
  if (line.valueKind === 'transition') {
    const [from, to] = line.value.split(/\s*->\s*/, 2);
    return (
      <>
        <span className='text-violet-700 dark:text-violet-300'>{from}</span>
        {to ? (
          <>
            {' '}<span className='text-primary'>-&gt;</span>{' '}
            <span className='text-violet-700 dark:text-violet-300'>{to}</span>
          </>
        ) : null}
      </>
    );
  }

  if (line.valueKind === 'invariant' && line.invariantReference) {
    const reference = line.invariantReference;
    const owner = reference.targetNodeId
      ? context.nodesById.get(reference.targetNodeId)
      : reference.ownerReference
        ? context.nodesBySemanticId.get(reference.ownerReference)
        : undefined;
    const invariant = owner && getEntityItemModel(owner)?.entity.invariants
      .find(candidate => candidate.rule === reference.rule);

    return invariant && owner ? (
      <button
        className='border-b border-dashed border-amber-500/45 text-left text-amber-700 transition-colors hover:border-amber-500 hover:text-amber-600 dark:text-amber-300 dark:hover:text-amber-200'
        onClick={() => context.onOpenFull(owner.id)}
        title={`${owner.title}: ${invariant.constraint}`}
        type='button'
      >
        {line.value}
      </button>
    ) : (
      <span
        className='inline-flex items-center gap-2 text-amber-700 dark:text-amber-300'
        title={reference.reference ? `Not defined yet: ${reference.reference}` : undefined}
      >
        <span className='border-b border-dashed border-amber-500/45'>{line.value}</span>
        <span className='inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/[0.06] px-2 py-0.5 text-[9px] uppercase tracking-[0.08em] opacity-75'>
          <CircleDashed className='size-2.5' />
          not defined
        </span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        line.valueKind === 'declaration' && 'font-semibold text-foreground',
        line.valueKind === 'failure' && 'text-rose-700 dark:text-rose-300',
        line.valueKind === 'invariant' && 'text-amber-700 dark:text-amber-300',
        line.valueKind === 'string' && 'text-emerald-700 dark:text-emerald-300',
      )}
    >
      {line.value}
    </span>
  );
};

const OperationOverview = ({ context }: { context: MarkdownRenderContext }) => {
  const { sourceNode: node } = context;
  const model = getOperationItemModel(node);

  if (!model) return null;

  const pseudocode = buildOperationPseudocodeLines(node.title, model);

  return (
    <section aria-label='Operation contract lens' className='grid min-w-0 gap-5 pb-5'>
      <div className='min-w-0'>
        <div className='mb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-primary'>
          Semantic pseudocode
        </div>
        <pre
          aria-label='Semantic pseudocode'
          className='min-w-0 max-w-full whitespace-pre-wrap rounded-xl border border-border/45 bg-muted/[0.12] px-4 py-4 font-mono text-[13px] leading-6 text-muted-foreground [overflow-wrap:anywhere]'
        >
          <code className='block min-w-0 max-w-full'>
            {pseudocode.map((line, index) => (
              <span className='block min-h-6' key={`${index}:${line.keyword ?? ''}:${line.value ?? ''}`}>
                {'  '.repeat(line.indent)}
                {line.keyword ? (
                  <span className='font-medium text-primary'>{line.keyword}</span>
                ) : null}
                {line.keyword && line.value ? ' ' : null}
                <OperationPseudocodeValue context={context} line={line} />
                {!line.keyword && !line.value ? '\u00a0' : null}
              </span>
            ))}
          </code>
        </pre>
      </div>
      {model.realizationRefs.length > 0 ? (
        <div aria-label='Operation realizations' role='region'>
          <div className='mb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground'>
            Realization
          </div>
          <div className='grid gap-2'>
            {model.realizationRefs.map(reference => (
              <div
                className='grid min-w-0 gap-1 rounded-lg bg-muted/20 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4'
                key={`${reference.namespace}:${reference.kind}:${reference.target}`}
              >
                <div className='min-w-0'>
                  <div className='font-mono text-[9px] uppercase tracking-[0.14em] text-primary'>
                    {reference.namespace} · {reference.kind}
                  </div>
                  <div className='mt-1 truncate font-mono text-sm text-foreground' title={reference.target}>
                    {reference.target}
                  </div>
                </div>
                {reference.status ? (
                  <span className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>
                    {reference.status}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
};

const InteractionReferenceButton = ({
  label,
  plainClassName,
  reference,
  resolution,
  targetNodeId,
  context,
}: {
  label: string;
  plainClassName?: string;
  reference?: string;
  resolution?: 'resolved' | 'unresolved';
  targetNodeId?: string;
  context: MarkdownRenderContext;
}) => {
  const target = targetNodeId ? context.nodesById.get(targetNodeId) : undefined;

  return target ? (
    <button
      type='button'
      className='inline-flex items-center gap-1.5 text-left font-medium text-primary hover:underline'
      onClick={() => context.onOpenFull(target.id)}
    >
      {label} <ArrowRight className='size-3.5' />
    </button>
  ) : resolution === 'unresolved' && reference ? (
    <span
      className='inline-flex min-w-0 items-center gap-2 text-amber-200/90'
      title={`Not defined yet: ${reference}`}
    >
      <span className='min-w-0 border-b border-dashed border-amber-300/55 font-medium'>
        {label}
      </span>
      <span className='inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/25 bg-amber-300/[0.06] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-amber-200/70'>
        <CircleDashed className='size-2.5' />
        not defined
      </span>
    </span>
  ) : (
    <span className={plainClassName ?? 'text-foreground'}>{label}</span>
  );
};

const InteractionAnatomy = ({ context }: { context: MarkdownRenderContext }) => {
  const model = getInteractionItemModel(context.sourceNode);
  if (!model) return null;

  return (
    <section aria-label='Interaction anatomy' className='grid gap-8'>
      <div className='grid gap-4 rounded-2xl border border-border/55 bg-muted/10 p-5 sm:grid-cols-[minmax(0,1fr)_auto]'>
        <div>
          <div className='font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground'>Goal</div>
          <p className='mt-2 text-lg leading-relaxed text-foreground'>{model.goal}</p>
        </div>
        <div className='flex gap-2 self-start text-xs'>
          <span className='rounded-full border border-border/70 px-2.5 py-1'>{model.scope.entity}</span>
          <span className='rounded-full border border-primary/30 bg-primary/[0.06] px-2.5 py-1 text-primary'>{model.scope.binding}</span>
        </div>
      </div>

      <div className='grid gap-6 lg:grid-cols-2'>
        <div>
          <h3 className='font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground'>Actors</h3>
          <div className='mt-3 grid gap-3'>
            {model.actors.map(actor => <div key={actor.actor}><div className='font-medium'>{actor.actor}</div><div className='text-sm text-muted-foreground'>{actor.participation}</div></div>)}
          </div>
        </div>
        <div>
          <h3 className='font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground'>Context</h3>
          <ul className='mt-3 grid gap-2 text-sm text-muted-foreground'>{model.context.map(item => <li key={item}>— {item}</li>)}</ul>
        </div>
      </div>

      <div>
        <h3 className='font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground'>Presents</h3>
        <div className='mt-3 divide-y divide-border/35'>
          {model.presents.map(item => <div key={item.information} className='grid gap-1 py-3 sm:grid-cols-[minmax(10rem,0.7fr)_1fr]'><span className='font-medium'>{item.information}</span><InteractionReferenceButton context={context} label={item.source} reference={item.reference} resolution={item.resolution} targetNodeId={item.targetNodeId} /></div>)}
        </div>
      </div>

      <div>
        <h3 className='font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground'>Affordances</h3>
        <div className='mt-3 grid gap-2'>
          {model.affordances.map(item => <div key={`${item.affordanceKind}-${item.label}`} className='flex items-center justify-between gap-4 rounded-xl bg-muted/15 px-4 py-3'><div className='min-w-0'><div className='font-medium text-foreground'>{item.label}</div>{item.target ? <div className='mt-1 text-sm'><InteractionReferenceButton context={context} label={item.target} plainClassName='text-muted-foreground' reference={item.reference} resolution={item.resolution} targetNodeId={item.targetNodeId} /></div> : null}</div><span className='font-mono text-[10px] uppercase tracking-wider text-muted-foreground'>{item.affordanceKind}</span></div>)}
        </div>
      </div>

      {model.steps.length > 0 ? (
        <div>
          <h3 className='font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground'>Steps</h3>
          <ol className='mt-3 grid gap-2'>
            {model.steps.map((item, index) => <li key={`${item.stepKind}-${item.label}`} className='grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-muted/15 px-4 py-3'><span className='font-mono text-xs text-muted-foreground'>{index + 1}</span><InteractionReferenceButton context={context} label={item.label} reference={item.reference} resolution={item.resolution} targetNodeId={item.targetNodeId} /><span className='font-mono text-[10px] uppercase tracking-wider text-muted-foreground'>{item.stepKind}</span></li>)}
          </ol>
        </div>
      ) : null}

      <div>
        <h3 className='font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground'>Outcomes</h3>
        <div className='mt-3 divide-y divide-border/35'>{model.outcomes.map(item => <div key={item.outcome} className='grid gap-1 py-3 sm:grid-cols-[minmax(12rem,0.8fr)_1fr_auto]'><span className='font-medium'>{item.outcome}</span><span className='text-sm text-muted-foreground'>{item.meaning}</span>{item.continuationTargetNodeId ? <InteractionReferenceButton context={context} label='Continue' targetNodeId={item.continuationTargetNodeId} /> : null}</div>)}</div>
      </div>
    </section>
  );
};

const InteractionStepInspector = ({
  context,
  step,
}: {
  context: MarkdownRenderContext;
  step: InteractionLensStep;
}) => (
  <section aria-label='Interaction moment details' className='grid gap-5 border-t border-border/45 pt-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(14rem,0.65fr)]'>
    <div>
      <div className='font-mono text-[10px] uppercase tracking-[0.14em] text-primary'>
        {step.stepKind} · interaction moment
      </div>
      <h3 className='mt-2 text-xl font-medium text-foreground'>{step.label}</h3>
      {step.actorAction ? <p className='mt-2 text-sm leading-relaxed text-muted-foreground'>{step.actorAction}</p> : null}
      <div className='mt-5 grid gap-5 sm:grid-cols-3'>
        <div>
          <div className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>Presents</div>
          <div className='mt-2 grid gap-2 text-sm'>
            {step.presents.length > 0 ? step.presents.map(item => <div key={item.information}><div className='font-medium'>{item.information}</div><InteractionReferenceButton context={context} label={item.source} plainClassName='text-xs text-muted-foreground' reference={item.reference} resolution={item.resolution} targetNodeId={item.targetNodeId} /></div>) : <span className='text-muted-foreground'>None authored</span>}
          </div>
        </div>
        <div>
          <div className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>Affordances</div>
          <div className='mt-2 grid gap-2 text-sm'>
            {step.affordances.length > 0 ? step.affordances.map(item => <div key={`${item.affordanceKind}-${item.label}`}><div className='font-medium'>{item.label}</div><div className='text-xs text-muted-foreground'>{item.affordanceKind}</div></div>) : <span className='text-muted-foreground'>None authored</span>}
          </div>
        </div>
        <div>
          <div className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>Alternative exits</div>
          <div className='mt-2 grid gap-2 text-sm'>
            {step.outcomes.length > 0 ? step.outcomes.map(item => <div key={item.outcome}><div className='font-medium'>{item.outcome}</div><div className='text-xs text-muted-foreground'>{item.meaning}</div></div>) : <span className='text-muted-foreground'>None authored</span>}
          </div>
        </div>
      </div>
    </div>
    <dl className='divide-y divide-border/35 border-l border-border/45 pl-5 text-sm'>
      {[['Actor', step.actorAction ? 'Invitation recipient' : 'Not specified'], ['System', step.systemBehavior ?? 'Not specified'], ['Rules', step.rules ?? 'Not specified'], ['External', step.externalSystems ?? 'None']].map(([term, value]) => <div className='grid gap-1 py-3 first:pt-0' key={term}><dt className='text-xs text-muted-foreground'>{term}</dt><dd className='text-foreground'>{value}</dd></div>)}
    </dl>
  </section>
);

const ActivityNodeInspector = ({
  appearance = 'inline',
  context,
  node,
  onClose,
}: {
  appearance?: 'inline' | 'panel';
  context: MarkdownRenderContext;
  node: ActivityGraphLensNode;
  onClose?: () => void;
}) => {
  const storyPickerRef = useRef<HTMLDivElement>(null);
  const references = [...node.reads, ...node.presents];
  const [selectedStoryId, setSelectedStoryId] = useState<string>();
  const [storyPickerOpen, setStoryPickerOpen] = useState(false);
  const stories = getStorybookEvidenceForItem(context.sourceNode.semanticId ?? '')
    .filter(story => story.activity === node.id)
    .flatMap(story => {
      const src = getStorybookPreviewUrl(story);
      return src ? [{ ...story, src }] : [];
    });
  const story = stories.find(candidate => candidate.id === selectedStoryId) ?? stories[0];

  useEffect(() => {
    if (!storyPickerOpen) return;

    const closePicker = (event: PointerEvent) => {
      if (!storyPickerRef.current?.contains(event.target as Node)) {
        setStoryPickerOpen(false);
      }
    };
    const closePickerWithEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStoryPickerOpen(false);
    };

    globalThis.addEventListener('pointerdown', closePicker);
    globalThis.addEventListener('keydown', closePickerWithEscape);
    return () => {
      globalThis.removeEventListener('pointerdown', closePicker);
      globalThis.removeEventListener('keydown', closePickerWithEscape);
    };
  }, [storyPickerOpen]);

  return (
    <section
      aria-label='Activity node details'
      className={cn(appearance === 'inline' && 'border-t border-border/45 pt-6')}
    >
      <div className={cn(appearance === 'inline' && 'max-w-5xl')}>
        <div className='flex items-start justify-between gap-4'>
          <div className='min-w-0'>
            <div className='font-mono text-[10px] uppercase tracking-[0.14em] text-primary'>
              {node.kind}
            </div>
            <h3 className='mt-2 text-xl font-medium text-foreground'>{node.label}</h3>
          </div>
          {onClose ? (
            <IconButton label='Close activity node details' onClick={onClose}>
              <X className='size-4' />
            </IconButton>
          ) : null}
        </div>
        <div className='mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground'>
          {node.actor ? <span className='rounded-full border border-border/60 px-2.5 py-1'>Actor · {node.actorBinding?.label ?? node.actor}</span> : null}
          {node.responsibility ? <span className='rounded-full border border-border/60 px-2.5 py-1'>Responsibility · {node.responsibility}</span> : null}
          {node.isEntry ? <span className='rounded-full border border-primary/30 bg-primary/[0.06] px-2.5 py-1 text-primary'>Entry</span> : null}
        </div>
        {story ? (
          <div className='mt-5 grid gap-2'>
            {stories.length > 1 ? (
              <div ref={storyPickerRef} className='relative grid gap-1.5 text-xs text-muted-foreground'>
                <span>Storybook story</span>
                <button
                  type='button'
                  aria-expanded={storyPickerOpen}
                  aria-haspopup='listbox'
                  className='flex w-full items-center justify-between gap-3 rounded-lg border border-border/55 bg-background/55 px-3 py-2.5 text-left text-sm font-medium text-foreground shadow-sm transition-colors hover:border-primary/35 hover:bg-muted/25'
                  onClick={() => setStoryPickerOpen(open => !open)}
                >
                  <span className='truncate'>{story.title}</span>
                  <ChevronDown
                    className={cn(
                      'size-4 shrink-0 text-muted-foreground transition-transform',
                      storyPickerOpen && 'rotate-180',
                    )}
                  />
                </button>
                {storyPickerOpen ? (
                  <div
                    role='listbox'
                    aria-label='Storybook story'
                    className='absolute left-0 right-0 top-full z-50 mt-1.5 grid gap-1 rounded-xl border border-border/60 bg-popover/95 p-1.5 text-popover-foreground shadow-2xl backdrop-blur-xl'
                  >
                    {stories.map(candidate => {
                      const selected = candidate.id === story.id;

                      return (
                        <button
                          key={candidate.id}
                          type='button'
                          role='option'
                          aria-selected={selected}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                            selected
                              ? 'bg-primary/10 text-foreground'
                              : 'text-muted-foreground hover:bg-muted/55 hover:text-foreground',
                          )}
                          onClick={() => {
                            setSelectedStoryId(candidate.id);
                            setStoryPickerOpen(false);
                          }}
                        >
                          <span className='truncate'>{candidate.title}</span>
                          {selected ? <Check className='size-4 shrink-0 text-primary' /> : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
            <StorybookPreview
              key={story.id}
              frameClassName='h-80'
              src={story.src}
              title={`${story.title} Storybook preview`}
            />
          </div>
        ) : null}
        {node.reference ? (
          <div className='mt-5'>
            <div className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>Semantic target</div>
            <div className='mt-2 text-sm'>
              <InteractionReferenceButton
                context={context}
                label={node.reference.label ?? node.label}
                reference={node.reference.reference}
                resolution={node.reference.resolution}
                targetNodeId={node.reference.targetNodeId}
              />
            </div>
          </div>
        ) : null}
        {node.actorBinding ? (
          <div className='mt-5'>
            <div className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>Actor binding</div>
            <div className='mt-2 text-sm font-medium text-foreground'>{node.actorBinding.label}</div>
            {node.actorBinding.description ? <p className='mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground'>{node.actorBinding.description}</p> : null}
            {node.actorBinding.context.length > 0 ? (
              <div className='mt-3 flex flex-wrap gap-2 text-sm'>
                {node.actorBinding.context.map(reference => (
                  <InteractionReferenceButton
                    context={context}
                    key={reference.reference}
                    label={reference.label ?? reference.reference}
                    reference={reference.reference}
                    resolution={reference.resolution}
                    targetNodeId={reference.targetNodeId}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {references.length > 0 ? (
          <div className='mt-5 grid gap-4 sm:grid-cols-2'>
            {[
              ['Reads', node.reads],
              ['Presents', node.presents],
            ].map(([label, items]) => (
              <div key={label as string}>
                <div className='font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground'>{label as string}</div>
                <div className='mt-2 grid gap-2 text-sm'>
                  {(items as typeof node.reads).map(reference => (
                    <InteractionReferenceButton
                      context={context}
                      key={reference.reference}
                      label={reference.label ?? reference.reference}
                      reference={reference.reference}
                      resolution={reference.resolution}
                      targetNodeId={reference.targetNodeId}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
};

const InteractionGraphLens = ({
  model,
  onSelect,
  selectedStep,
}: {
  model: InteractionItemModel;
  onSelect: (label: string) => void;
  selectedStep: string;
}) => {
  const projection = buildInteractionLensProjection(model);
  const outcomeSteps = projection.moments.at(-1)?.steps ?? [];
  const boundOutcomes = outcomeSteps.flatMap(step => step.outcomes);

  return (
    <div className='overflow-x-auto pb-2'>
      <div className='flex min-w-[52rem] items-stretch gap-3 py-4'>
        {projection.moments.map((moment, index) => (
          <Fragment key={moment.id}>
            <div className='flex min-w-[11rem] flex-1 flex-col justify-center gap-3'>
              {moment.steps.map(step => (
                <button
                  className={cn('rounded-xl border px-4 py-3 text-left transition-colors', selectedStep === step.label ? 'border-primary/55 bg-primary/[0.07] shadow-[inset_3px_0_0_hsl(var(--primary))]' : 'border-border/55 bg-muted/[0.07] hover:border-border')}
                  key={step.label}
                  onClick={() => onSelect(step.label)}
                  type='button'
                >
                  <span className='font-mono text-[9px] uppercase tracking-[0.12em] text-primary'>{step.stepKind}</span>
                  <span className='mt-1 block text-sm font-medium text-foreground'>{step.label}</span>
                  {step.actorAction ? <span className='mt-1 block text-xs leading-relaxed text-muted-foreground'>{step.actorAction}</span> : null}
                  {step.systemBehavior ? <span className='mt-3 block border-t border-border/35 pt-2 text-[11px] leading-relaxed text-muted-foreground'><span className='font-medium text-foreground/75'>System · </span>{step.systemBehavior}</span> : null}
                </button>
              ))}
            </div>
            {index < projection.moments.length - 1 ? <div className='flex w-7 shrink-0 items-center justify-center text-primary/55'><ArrowRight className='size-4' /></div> : null}
          </Fragment>
        ))}
        {boundOutcomes.length > 0 ? (
          <>
            <div className='flex w-7 shrink-0 items-center justify-center text-primary/55'><ArrowRight className='size-4' /></div>
            <div className='flex min-w-[11rem] flex-1 flex-col justify-center gap-3'>
              {boundOutcomes.map(outcome => <div className='rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] px-4 py-3' key={outcome.outcome}><span className='font-mono text-[9px] uppercase tracking-[0.12em] text-emerald-300/70'>Outcome</span><div className='mt-1 text-sm font-medium'>{outcome.outcome}</div><div className='mt-1 text-xs text-muted-foreground'>{outcome.meaning}</div></div>)}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

const InteractionBlueprintLens = ({
  model,
  onSelect,
  selectedStep,
}: {
  model: InteractionItemModel;
  onSelect: (label: string) => void;
  selectedStep: string;
}) => {
  const projection = buildInteractionLensProjection(model);
  const columns = projection.moments.length;
  const rows = [
    { key: 'actorAction' as const, label: 'Actor interaction' },
    { key: 'systemBehavior' as const, label: 'System behavior' },
    { key: 'rules' as const, label: 'Rules & validation' },
    { key: 'externalSystems' as const, label: 'External systems' },
  ];

  return (
    <div className='overflow-x-auto'>
      <div className='grid min-w-[48rem]' style={{ gridTemplateColumns: `minmax(8rem,0.72fr) repeat(${columns}, minmax(10rem,1fr))` }}>
        <div className='border-b border-border/45' />
        {projection.moments.map(moment => <div className='border-b border-border/45 px-4 py-3' key={moment.id}>{moment.steps.map(step => <button className={cn('block w-full text-left', selectedStep === step.label && 'text-primary')} key={step.label} onClick={() => onSelect(step.label)} type='button'><span className='font-mono text-[9px] uppercase tracking-[0.12em] text-primary'>{step.stepKind}</span><span className='mt-1 block text-sm font-medium'>{step.label}</span></button>)}</div>)}
        {rows.flatMap(row => [
          <div className='border-b border-border/25 py-4 pr-4 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground' key={`${row.key}-label`}>{row.label}</div>,
          ...projection.moments.map(moment => <div className='border-b border-border/25 px-4 py-4' key={`${row.key}-${moment.id}`}>{moment.steps.map(step => <button aria-label={`${step.label}: ${row.label}`} className='mb-3 block w-full text-left text-xs leading-relaxed last:mb-0' key={step.label} onClick={() => onSelect(step.label)} type='button'>{moment.steps.length > 1 ? <span className={cn('font-medium', selectedStep === step.label ? 'text-primary' : 'text-foreground')}>{step.label}</span> : null}<span className={cn('block text-muted-foreground', moment.steps.length > 1 && 'mt-1')}>{step[row.key] ?? '—'}</span></button>)}</div>),
        ])}
      </div>
    </div>
  );
};

const InteractionOverview = ({ context }: { context: MarkdownRenderContext }) => {
  const model = getInteractionItemModel(context.sourceNode);
  const itemId = context.sourceNode.semanticId ?? '';
  const hasEvidence = getStorybookEvidenceForItem(itemId).length > 0;
  const activityProjection = useMemo(
    () => (model?.activity ? buildActivityGraphLensProjection(model.activity) : undefined),
    [model?.activity],
  );
  const hasActivity = Boolean(model?.activity);
  const hasLegacyFlow = Boolean(model?.steps.some(step => step.next.length > 0));
  const hasFlow = hasActivity || hasLegacyFlow;
  const [view, setView] = useState<'anatomy' | 'blueprint' | 'evidence' | 'graph'>(
    hasFlow ? 'graph' : hasEvidence ? 'evidence' : 'anatomy',
  );
  const [selectedActivityNodeId, setSelectedActivityNodeId] = useState(model?.activity?.entry ?? '');
  const [activityInspectorOpen, setActivityInspectorOpen] = useState(false);
  const [selectedStep, setSelectedStep] = useState(model?.steps[0]?.label ?? '');

  if (!model) return null;
  const selected = model.steps.find(step => step.label === selectedStep) ?? model.steps[0];
  const selectedActivityNode =
    activityProjection?.nodes.find(node => node.id === selectedActivityNodeId) ??
    activityProjection?.nodes[0];
  const viewOptions = [
    ...(hasFlow ? (['graph'] as const) : []),
    ...(hasEvidence ? (['evidence'] as const) : []),
    ...(hasLegacyFlow ? (['blueprint'] as const) : []),
    'anatomy' as const,
  ];

  useEffect(() => {
    if (!activityInspectorOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setActivityInspectorOpen(false);
    };

    globalThis.addEventListener('keydown', handleEscape);
    return () => globalThis.removeEventListener('keydown', handleEscape);
  }, [activityInspectorOpen]);

  return (
    <section
      aria-label='Interaction details'
      className={cn(
        'relative min-h-[30rem]',
        view === 'graph' || view === 'evidence'
          ? 'h-full overflow-hidden'
          : 'min-h-full overflow-visible',
      )}
    >
      {hasFlow || hasEvidence ? (
        <div
          className={cn(
            'z-20 flex justify-center',
            view === 'graph' || view === 'evidence'
              ? 'absolute left-1/2 top-0 -translate-x-1/2'
              : 'sticky top-0 h-12',
          )}
        >
          <div className='inline-flex rounded-b-xl border border-t-0 border-border/55 bg-background/80 p-1 shadow-lg backdrop-blur-xl'>
            {viewOptions.map(option => (
              <button className={cn('rounded-lg px-3 py-1.5 text-xs font-medium transition-colors', view === option ? 'bg-primary/12 text-primary' : 'text-muted-foreground hover:text-foreground')} key={option} onClick={() => setView(option)} type='button'>
                {option === 'graph'
                  ? 'Graph'
                  : option === 'evidence'
                    ? 'Evidence'
                    : option === 'blueprint'
                      ? 'Blueprint'
                      : 'Anatomy'}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {view === 'graph' && activityProjection ? <InteractionActivityGraphLens onSelect={nodeId => { setSelectedActivityNodeId(nodeId); setActivityInspectorOpen(true); }} projection={activityProjection} rightOcclusion={activityInspectorOpen ? 448 : 0} selectedNodeId={selectedActivityNodeId} /> : null}
      {view === 'graph' && !model.activity && hasFlow ? <div className='px-6 pb-6 pt-20 sm:px-8 lg:px-10'><InteractionGraphLens model={model} onSelect={setSelectedStep} selectedStep={selectedStep} /></div> : null}
      {view === 'evidence' && hasEvidence ? <InteractionEvidence itemId={itemId} /> : null}
      {view === 'blueprint' && hasFlow ? <div className='px-6 pb-6 pt-8 sm:px-8 lg:px-10'><InteractionBlueprintLens model={model} onSelect={setSelectedStep} selectedStep={selectedStep} /></div> : null}
      {view === 'anatomy' || (!hasFlow && !hasEvidence) ? <div className={cn('px-6 pb-6 sm:px-8 lg:px-10', hasFlow || hasEvidence ? 'pt-8' : 'pt-6')}><InteractionAnatomy context={context} /></div> : null}
      {view === 'graph' && activityProjection && selectedActivityNode && activityInspectorOpen ? (
        <aside
          aria-label='Activity node details panel'
          className='absolute inset-y-0 right-0 z-30 flex w-full max-w-[28rem] flex-col border-l border-border/65 bg-background/95 shadow-[-18px_0_44px_rgba(0,0,0,0.28)] backdrop-blur-xl'
        >
          <div className='min-h-0 flex-1 overflow-y-auto px-5 py-5'>
            <ActivityNodeInspector key={selectedActivityNode.id} appearance='panel' context={context} node={selectedActivityNode} onClose={() => setActivityInspectorOpen(false)} />
          </div>
        </aside>
      ) : null}
      {view === 'blueprint' && selected ? <div className='px-6 pb-6 sm:px-8 lg:px-10'><InteractionStepInspector context={context} step={{ ...selected, affordances: model.affordances.filter(item => item.atStep === selected.label), outcomes: model.outcomes.filter(item => item.fromStep === selected.label), presents: model.presents.filter(item => item.atStep === selected.label) }} /></div> : null}
      {view === 'graph' && !model.activity && selected ? <div className='px-6 pb-6 sm:px-8 lg:px-10'><InteractionStepInspector context={context} step={{ ...selected, affordances: model.affordances.filter(item => item.atStep === selected.label), outcomes: model.outcomes.filter(item => item.fromStep === selected.label), presents: model.presents.filter(item => item.atStep === selected.label) }} /></div> : null}
    </section>
  );
};

export const ItemKindOverview = ({ context }: { context: MarkdownRenderContext }) => {
  const { sourceNode: node } = context;
  const overview = getItemKindPresentation(node.kind).detail?.overview;

  if (overview === 'package-details') return <PackageOverview node={node} />;
  if (overview === 'operation-details') return <OperationOverview context={context} />;
  if (overview === 'interaction-details') return <InteractionOverview context={context} />;
  return null;
};
