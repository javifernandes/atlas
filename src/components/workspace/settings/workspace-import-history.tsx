import { useDurableOperation } from '@ontahi/react/graph';
import { ExternalLink, GitCommit, History } from 'lucide-react';
import { useEffect, useState } from 'react';

import { AtlasWorkspaceAdministrationClient } from '@/atlas/client/workspace-administration';
import { atlasWorkspaceRef } from '@/atlas/model/workspace-administration';

const importDuration = (startedAt: string, completedAt: string | null) => {
  if (!completedAt) return null;
  const milliseconds = Date.parse(completedAt) - Date.parse(startedAt);
  return milliseconds < 1_000
    ? `${milliseconds} ms`
    : `${(milliseconds / 1_000).toFixed(milliseconds < 10_000 ? 1 : 0)} s`;
};

export const WorkspaceImportHistory = ({
  canManage,
  imports,
  onChanged,
  workspaceId,
}: {
  canManage: boolean;
  imports: Array<{
    id: string;
    trigger: 'connection' | 'manual' | 'push' | 'pull-request' | 'source-removal';
    providerDeliveryId: string | null;
    triggerRevision: string | null;
    pullRequestNumber: number | null;
    pullRequestTitle: string | null;
    pullRequestAuthorAvatarUrl: string | null;
    repository: string | null;
    observedRevision: string | null;
    status: string;
    startedAt: string;
    completedAt: string | null;
    error: string | null;
  }>;
  onChanged: () => Promise<unknown>;
  workspaceId: string;
}) => {
  const reconcileSources = useDurableOperation(
    AtlasWorkspaceAdministrationClient.domain.reconcileSources,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [repository, setRepository] = useState('');
  const [page, setPage] = useState(0);
  const repositories = [...new Set(imports.flatMap(row => row.repository ?? []))].sort();
  const filtered = imports.filter(row => !repository || row.repository === repository);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleImports = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const counts = new Map<string, number>();
  for (const row of filtered) {
    const day = new Date(row.startedAt).toISOString().slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const today = new Date();
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - (13 - index));
    const day = date.toISOString().slice(0, 10);
    return { day, count: counts.get(day) ?? 0 };
  });
  const peak = Math.max(1, ...days.map(day => day.count));

  const retry = async () => {
    setMessage(null);
    const result = await reconcileSources.executeAsync({
      workspace: atlasWorkspaceRef(workspaceId),
      triggerSourceId: null,
      trigger: 'manual',
    });
    if (!result.ok) {
      setMessage(result.message);
    }
    await onChanged();
  };

  useEffect(() => {
    if (reconcileSources.runError?.message) {
      setMessage(reconcileSources.runError.message);
    }
  }, [reconcileSources.runError?.message]);

  return (
    <section className='grid gap-4'>
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <div className='grid gap-1'>
          <div className='flex items-center gap-2'>
            <History className='size-5 text-primary' />
            <h2 className='text-xl font-medium'>Import history</h2>
          </div>
          <p className='text-sm text-muted-foreground'>
            Recent imports and repository events for this Workspace.
          </p>
        </div>
        <button
          className='h-9 rounded-md border border-border px-3 text-sm font-medium hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50'
          disabled={
            !canManage ||
            reconcileSources.isExecuting ||
            reconcileSources.isQueued ||
            reconcileSources.isRunning
          }
          onClick={() => void retry()}
          type='button'
        >
          {reconcileSources.isExecuting || reconcileSources.isQueued || reconcileSources.isRunning
            ? 'Importing…'
            : 'Import now'}
        </button>
      </div>
      {imports.length > 0 ? (
        <div className='flex flex-wrap items-end justify-between gap-x-6 gap-y-3 rounded-lg border border-border px-3 py-2.5'>
          <div className='grid min-w-0 flex-1 gap-1'>
            <p className='text-xs text-muted-foreground'>Daily activity · Last 14 days (UTC) · Recent imports only</p>
            <ol aria-label='Daily import counts' className='flex h-7 max-w-xs items-end gap-1'>
              {days.map(({ day, count }) => (
                <li
                  className={`min-w-0 flex-1 rounded-t-sm ${count ? 'bg-primary/50' : 'bg-muted-foreground/25'}`}
                  key={day}
                  style={{ height: `${Math.max(8, (count / peak) * 100)}%` }}
                  title={`${day}: ${count} loaded imports`}
                >
                  <span className='sr-only'>{day}: {count} loaded imports</span>
                </li>
              ))}
            </ol>
          </div>
          {repositories.length > 1 ? (
            <select
              aria-label='Filter by repository'
              className='h-8 max-w-full rounded-md border border-border bg-background px-2 text-xs'
              onChange={event => {
                setRepository(event.target.value);
                setPage(0);
              }}
              value={repository}
            >
              <option value=''>All repositories</option>
              {repositories.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          ) : null}
        </div>
      ) : null}
      <div className='overflow-hidden rounded-xl border border-border'>
        {visibleImports.length === 0 ? (
          <p className='px-4 py-6 text-sm text-muted-foreground'>
            No imports have run for this Workspace yet.
          </p>
        ) : (
          visibleImports.map(sourceImport => {
            const duration = importDuration(sourceImport.startedAt, sourceImport.completedAt);
            return (
              <div
                className='grid gap-1 border-b border-border/70 px-3 py-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4'
                key={sourceImport.id}
              >
                <div className='min-w-0'>
                  <p className='truncate text-xs text-muted-foreground'>
                    <span className='font-medium text-foreground'>{sourceImport.repository ?? 'All active Sources'}</span>
                    {' · '}{sourceImport.trigger} · {new Date(sourceImport.startedAt).toLocaleString()}
                    {duration ? ` · ${duration}` : ''}
                  </p>
                  <div className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-1'>
                  {sourceImport.pullRequestNumber && sourceImport.repository ? (
                    <a
                      className='inline-flex min-w-0 items-center gap-1.5 text-xs text-primary hover:underline'
                      href={`https://github.com/${sourceImport.repository}/pull/${sourceImport.pullRequestNumber}`}
                      rel='noreferrer'
                      target='_blank'
                    >
                      {sourceImport.pullRequestAuthorAvatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt=''
                          className='size-5 shrink-0 rounded-full bg-muted object-cover'
                          height={20}
                          loading='lazy'
                          src={sourceImport.pullRequestAuthorAvatarUrl}
                          width={20}
                        />
                      ) : null}
                      <span className='truncate'>
                        {sourceImport.pullRequestTitle?.trim() || `PR #${sourceImport.pullRequestNumber}`}
                      </span>
                      <ExternalLink className='size-3 shrink-0' aria-hidden='true' />
                    </a>
                  ) : null}
                  {sourceImport.triggerRevision && sourceImport.repository ? (
                    <a
                      className='inline-flex items-center gap-1.5 font-mono text-[11px] text-primary hover:underline'
                      href={`https://github.com/${sourceImport.repository}/commit/${sourceImport.triggerRevision}`}
                      rel='noreferrer'
                      target='_blank'
                    >
                      <GitCommit className='size-3.5' />
                      {sourceImport.triggerRevision.slice(0, 12)}
                      <ExternalLink className='size-3' />
                    </a>
                  ) : null}
                  {!sourceImport.triggerRevision && sourceImport.observedRevision && sourceImport.repository ? (
                    <a
                      className='inline-flex items-center gap-1.5 font-mono text-[11px] text-primary hover:underline'
                      href={`https://github.com/${sourceImport.repository}/tree/${sourceImport.observedRevision}`}
                      rel='noreferrer'
                      target='_blank'
                    >
                      <GitCommit className='size-3.5' />
                      {sourceImport.observedRevision.slice(0, 12)}
                      <ExternalLink className='size-3' />
                    </a>
                  ) : null}
                  </div>
                  {sourceImport.error ? (
                    <p className='mt-1 text-xs text-destructive'>{sourceImport.error}</p>
                  ) : null}
                </div>
                <span className='font-mono text-[11px] uppercase text-muted-foreground'>
                  {sourceImport.status.replaceAll('-', ' ')}
                </span>
              </div>
            );
          })
        )}
      </div>
      {pageCount > 1 ? (
        <div aria-label='Import history pagination' className='flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground'>
          <span aria-live='polite'>{currentPage * pageSize + 1}–{currentPage * pageSize + visibleImports.length} of {filtered.length} recent imports</span>
          <div className='flex gap-2'>
            <button className='rounded-md border border-border px-3 py-1.5 disabled:opacity-40' disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} type='button'>Newer</button>
            <button className='rounded-md border border-border px-3 py-1.5 disabled:opacity-40' disabled={currentPage + 1 === pageCount} onClick={() => setPage(currentPage + 1)} type='button'>Older</button>
          </div>
        </div>
      ) : null}
      {message ? <p className='text-xs text-destructive' role='alert'>{message}</p> : null}
    </section>
  );
};
