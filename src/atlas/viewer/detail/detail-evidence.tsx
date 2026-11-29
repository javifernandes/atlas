import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type {
  PlanWorkstreamEvidence,
  PlanWorkstreamRelease,
} from '@/atlas/model/snapshot';
import { cn } from '@/lib/classes';

const evidenceDayFormatter = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export const PullRequestEvidenceSection = ({
  evidence,
  releases,
  viaPlanLabelByEvidenceId,
}: {
  evidence: PlanWorkstreamEvidence[];
  releases: PlanWorkstreamRelease[];
  viaPlanLabelByEvidenceId: Map<string, string>;
}) => {
  const [focusedDayKey, setFocusedDayKey] = useState<string | null>(null);

  if (evidence.length === 0 && releases.length === 0) return null;

  const ordered = [...evidence].sort(
    (left, right) =>
      new Date(left.pullRequest.mergedAt).getTime() -
      new Date(right.pullRequest.mergedAt).getTime(),
  );
  const repositories = new Set(ordered.map(binding => binding.pullRequest.repositoryFullName));
  const days = ordered.reduce<Array<{ evidence: PlanWorkstreamEvidence[]; key: string }>>(
    (groups, binding) => {
      const merged = new Date(binding.pullRequest.mergedAt);
      const key = merged.toISOString().slice(0, 10);
      const existing = groups.find(group => group.key === key);

      if (existing) existing.evidence.push(binding);
      else groups.push({ evidence: [binding], key });

      return groups;
    },
    [],
  );
  const positionForDay = (dayKey: string) => {
    if (days.length <= 1) return 50;

    const exactIndex = days.findIndex(day => day.key === dayKey);
    if (exactIndex >= 0) return (exactIndex / (days.length - 1)) * 92;

    const timestamp = new Date(`${dayKey}T00:00:00Z`).getTime();
    const nextIndex = days.findIndex(
      day => new Date(`${day.key}T00:00:00Z`).getTime() > timestamp,
    );
    if (nextIndex < 0) return 92;
    if (nextIndex === 0) return 0;

    const previousTime = new Date(`${days[nextIndex - 1]!.key}T00:00:00Z`).getTime();
    const nextTime = new Date(`${days[nextIndex]!.key}T00:00:00Z`).getTime();
    const fraction = (timestamp - previousTime) / Math.max(1, nextTime - previousTime);

    return ((nextIndex - 1 + fraction) / (days.length - 1)) * 92;
  };
  return (
    <section
      aria-label='Observed delivery timeline'
      className='relative z-10 flex shrink-0 items-center gap-5 py-5'
    >
      <div className='relative h-14 min-w-0 flex-1 overflow-visible'>
        <div className='absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-emerald-500/35 via-emerald-500/70 to-foreground/45' />
        <span className='absolute right-0 top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-background bg-foreground ring-1 ring-foreground/35' />
        <span className='absolute right-0 top-full mt-2 font-mono text-[9px] uppercase text-foreground'>
          Now
        </span>
        <ol className='absolute inset-0'>
          {days.map((day, dayIndex) => {
            const position = days.length === 1 ? 50 : (dayIndex / (days.length - 1)) * 92;
            const size = Math.min(26, 10 + (day.evidence.length - 1) * 4);

            return (
              <li
                key={day.key}
                className='group absolute top-1/2 -translate-y-1/2'
                onBlurCapture={event => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setFocusedDayKey(null);
                  }
                }}
                onFocusCapture={() => setFocusedDayKey(day.key)}
                style={{ left: `${Math.max(0, Math.min(98, position))}%` }}
              >
                <button
                  type='button'
                  aria-label={`${day.evidence.length} ${day.evidence.length === 1 ? 'pull request' : 'pull requests'} on ${day.key}`}
                  className='block -translate-x-1/2 rounded-full border border-emerald-400 bg-emerald-100 outline-none ring-2 ring-background transition-transform hover:scale-110 focus:scale-110 dark:bg-emerald-950'
                  onKeyDown={event => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;

                    const buttons = Array.from(
                      event.currentTarget
                        .closest('ol')
                        ?.querySelectorAll<HTMLButtonElement>('li > button') ?? [],
                    );
                    const currentIndex = buttons.indexOf(event.currentTarget);
                    const targetIndex =
                      event.key === 'Home'
                        ? 0
                        : event.key === 'End'
                          ? buttons.length - 1
                          : event.key === 'ArrowLeft'
                            ? Math.max(0, currentIndex - 1)
                            : Math.min(buttons.length - 1, currentIndex + 1);

                    event.preventDefault();
                    buttons[targetIndex]?.focus();
                  }}
                  style={{ height: size, width: size }}
                />
                <time
                  className={cn(
                    'pointer-events-none absolute top-full mt-2 whitespace-nowrap font-mono text-[9px] uppercase text-muted-foreground transition-opacity',
                    dayIndex === 0 && !focusedDayKey
                      ? 'opacity-100'
                      : focusedDayKey === day.key
                        ? 'opacity-100'
                        : focusedDayKey
                          ? 'opacity-0'
                          : 'opacity-0 group-hover:opacity-100',
                    position < 15
                      ? 'left-0'
                      : position > 80
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2',
                  )}
                  dateTime={day.key}
                >
                  {evidenceDayFormatter.format(new Date(`${day.key}T00:00:00Z`))}
                </time>
                <span
                  role='tooltip'
                  className={cn(
                    'pointer-events-auto absolute bottom-full z-50 mb-3 grid w-72 gap-1 rounded-md border border-border/80 bg-popover p-2.5 text-left shadow-xl transition-[opacity,transform]',
                    focusedDayKey === day.key
                      ? 'translate-y-0 opacity-100'
                      : focusedDayKey
                        ? 'translate-y-1 opacity-0'
                        : 'translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100',
                    position < 15
                      ? 'left-0'
                      : position > 80
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2',
                  )}
                >
                  {day.evidence.map(binding => {
                    const actor = binding.pullRequest.authorLogin;
                    const avatarUrl =
                      binding.pullRequest.authorAvatarUrl ??
                      (actor ? `https://github.com/${actor}.png?size=64` : null);

                    return (
                      <a
                        key={binding.id}
                        className='grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 rounded px-1.5 py-1.5 hover:bg-muted/70 focus:bg-muted/70 focus:outline-none'
                        href={binding.pullRequest.url}
                        rel='noreferrer'
                        target='_blank'
                      >
                        {avatarUrl ? (
                          <img
                            alt={actor ? `@${actor} avatar` : 'Pull request author avatar'}
                            className='size-5 rounded-full bg-muted object-cover'
                            height={20}
                            loading='lazy'
                            src={avatarUrl}
                            width={20}
                          />
                        ) : (
                          <span className='size-5 rounded-full bg-muted' />
                        )}
                        <span className='shrink-0 rounded-md border border-sky-400/30 bg-sky-400/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tracking-tight text-sky-300'>
                          #{binding.pullRequest.number}
                        </span>
                        <span className='grid min-w-0 gap-0.5 text-xs font-medium leading-4 text-popover-foreground'>
                          <span>{binding.pullRequest.title}</span>
                          {viaPlanLabelByEvidenceId.has(binding.id) ? (
                            <span className='font-mono text-[9px] font-normal uppercase text-violet-300/80'>
                              via {viaPlanLabelByEvidenceId.get(binding.id)}
                            </span>
                          ) : null}
                        </span>
                      </a>
                    );
                  })}
                </span>
              </li>
            );
          })}
        </ol>
        {releases.map(release => {
          const dayKey = new Date(release.publishedAt).toISOString().slice(0, 10);
          const position = positionForDay(dayKey);
          const shortTag = release.tagName.replace(/^v?\d+\.\d+\.\d+-?/, '');

          return (
            <a
              key={release.id}
              aria-label={`Published release ${release.tagName}`}
              className='group/release-marker absolute top-1/2 z-20 flex -translate-x-1/2 flex-col items-center outline-none'
              href={release.url}
              rel='noreferrer'
              style={{ left: `${Math.max(0, Math.min(98, position))}%` }}
              target='_blank'
              title={`${release.name} · ${evidenceDayFormatter.format(new Date(release.publishedAt))}`}
            >
              <span className='h-3 w-px bg-sky-400/60' />
              <span className='size-2.5 rotate-45 border border-sky-300 bg-background transition-transform group-hover/release-marker:scale-125 group-focus/release-marker:scale-125' />
              <span className='mt-1.5 whitespace-nowrap font-mono text-[8px] text-sky-300/80'>
                {shortTag || release.tagName}
              </span>
            </a>
          );
        })}
      </div>
      {evidence.length > 0 ? (
        <div className='flex shrink-0 items-baseline gap-3 font-mono text-[10px] text-muted-foreground'>
          <span className='text-xs font-medium text-foreground'>
            {evidence.length} {evidence.length === 1 ? 'PR' : 'PRs'}
          </span>
          {repositories.size > 1 ? <span>{repositories.size} repositories</span> : null}
        </div>
      ) : null}
    </section>
  );
};

const releaseNotesSummary = (notes: string) =>
  notes
    .split('\n')
    .map(line => line.trim())
    .filter(
      line =>
        line &&
        !line.startsWith('#') &&
        !/^(Implements|Shapes)\s+`/i.test(line) &&
        !line.startsWith('- Updated dependencies'),
    )
    .map(line => line.replace(/^[-*]\s+/, '').replace(/^\[[^\]]+\]:\s*/, ''))
    .join(' ');

const npmPackageVersionUrl = (packageName: string, version: string) =>
  `https://www.npmjs.com/package/${packageName}/v/${version}`;

export const ReleaseSourceSection = ({ releases }: { releases: PlanWorkstreamRelease[] }) => {
  if (releases.length === 0) return null;

  return (
    <section
      aria-label='Published component versions'
      className='grid gap-3 border-b border-border/55 pb-6'
    >
      <span className='font-mono text-[10px] uppercase text-muted-foreground/65'>
        Published versions
      </span>
      {releases.map(release => (
        <div
          key={release.id}
          className='grid gap-3 border-t border-border/40 pt-3 first:border-t-0 first:pt-0'
        >
          <div className='flex flex-wrap items-baseline justify-between gap-2'>
            <a
              className='inline-flex items-center gap-2 text-sm font-medium text-foreground transition-colors hover:text-sky-300'
              href={release.url}
              rel='noreferrer'
              target='_blank'
            >
              <span className='size-2 rotate-45 border border-sky-300 bg-background' />
              {release.name}
              <ExternalLink className='size-3.5 text-muted-foreground' />
            </a>
            <span className='flex items-center gap-3 font-mono text-[10px] text-muted-foreground'>
              <span>{release.tagName}</span>
              <time dateTime={release.publishedAt}>
                {evidenceDayFormatter.format(new Date(release.publishedAt))}
              </time>
            </span>
          </div>
          <div className='grid divide-y divide-border/35'>
            {release.componentVersions.map(componentVersion => {
              const summary = releaseNotesSummary(componentVersion.notes);
              const pullRequestNumbers = [
                ...new Set(
                  componentVersion.bindings.flatMap(binding =>
                    binding.pullRequest ? [binding.pullRequest.number] : [],
                  ),
                ),
              ];

              return (
                <div
                  key={componentVersion.id}
                  className='grid gap-1 py-2 first:pt-0 last:pb-0 sm:grid-cols-[minmax(13rem,auto)_minmax(0,1fr)] sm:gap-4'
                >
                  <span className='flex flex-wrap items-baseline gap-x-2 text-xs'>
                    <span className='font-mono text-muted-foreground'>
                      {componentVersion.packageName}
                    </span>
                    <span className='font-mono font-semibold text-sky-300'>
                      {componentVersion.version}
                    </span>
                    <a
                      aria-label={`View ${componentVersion.packageName}@${componentVersion.version} on npm`}
                      className='rounded border border-red-400/25 bg-red-400/8 px-1 py-0.5 font-mono text-[8px] font-semibold leading-none text-red-300 transition-colors hover:border-red-300/50 hover:text-red-200'
                      href={npmPackageVersionUrl(
                        componentVersion.packageName,
                        componentVersion.version,
                      )}
                      rel='noreferrer'
                      target='_blank'
                    >
                      npm
                    </a>
                    {pullRequestNumbers.length > 0 ? (
                      <span className='font-mono text-[9px] text-muted-foreground/70'>
                        via {pullRequestNumbers.map(number => `#${number}`).join(', ')}
                      </span>
                    ) : null}
                  </span>
                  {summary ? (
                    <span className='line-clamp-2 text-xs leading-5 text-muted-foreground'>
                      {summary}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
};

export const PlanPullRequestTimeline = ({ evidence }: { evidence: PlanWorkstreamEvidence[] }) => {
  const [expanded, setExpanded] = useState(false);
  const ordered = [...evidence].sort((left, right) =>
    Date.parse(right.pullRequest.mergedAt) - Date.parse(left.pullRequest.mergedAt),
  );

  return (
    <section aria-label='Merged PRs' className='mt-5 border-t border-border/65 pt-4'>
      <h3 className='font-mono text-[10px] uppercase tracking-wide text-muted-foreground'>
        Merged PRs
      </h3>
      <ol className='ml-1 mt-3 border-l border-border/65 pl-3'>
        {(expanded ? ordered : ordered.slice(0, 5)).map(({ id, pullRequest }, index) => {
          const day = pullRequest.mergedAt.slice(0, 10);
          const previousDay = ordered[index - 1]?.pullRequest.mergedAt.slice(0, 10);
          return (
            <li key={id} className='relative pb-3 before:absolute before:-left-4 before:top-1.5 before:size-1.5 before:rounded-full before:bg-emerald-400'>
              {day !== previousDay && (
                <time dateTime={day} className='mb-1 block font-mono text-[10px] text-muted-foreground'>
                  {new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day))}
                </time>
              )}
              <a href={pullRequest.url} target='_blank' rel='noreferrer' className='block rounded px-1 py-1 leading-4 hover:bg-muted/70 focus-visible:outline focus-visible:outline-sky-400'>
                <span className='mb-1 flex items-center gap-1.5'>
                  {pullRequest.authorAvatarUrl && (
                    <img src={pullRequest.authorAvatarUrl} alt={pullRequest.authorLogin ?? ''} width={16} height={16} loading='lazy' className='size-4 rounded-full' />
                  )}
                  <span className='rounded-md border border-sky-400/30 bg-sky-400/10 px-1.5 font-mono text-[10px] font-semibold text-sky-300'>
                    #{pullRequest.number}
                  </span>
                </span>
                <span className='break-words'>{pullRequest.title}</span>
              </a>
            </li>
          );
        })}
      </ol>
      {ordered.length > 5 && (
        <button type='button' aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className='rounded px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground'>
          {expanded ? 'Show less' : `${ordered.length - 5} more`}
        </button>
      )}
    </section>
  );
};
