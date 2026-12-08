import { Check, Circle, Radio } from 'lucide-react';

import type { AtlasExecutionStreamProjection } from '../../model/execution-stream';
import type { PlanWorkstreamNode } from '../../model/snapshot';

const recentDateFormatter = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

export const formatRelativeTime = (value: string, now = Date.now()) => {
  const timestamp = Date.parse(value);

  if (!Number.isFinite(timestamp)) {
    return value;
  }

  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  return days < 7 ? `${days}d ago` : recentDateFormatter.format(new Date(value));
};

export const githubRepositoryUrl = (repositoryFullName: string) =>
  `https://github.com/${repositoryFullName
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/')}`;

export const SessionLastActivity = ({
  stream,
}: {
  stream: AtlasExecutionStreamProjection;
}) =>
  stream.lastActivityAt ? (
    <>
      Last PR{' '}
      <time dateTime={stream.lastActivityAt} title={stream.lastActivityAt}>
        {formatRelativeTime(stream.lastActivityAt)}
      </time>
    </>
  ) : (
    <>No PRs yet</>
  );

export const ExecutionNodeState = ({
  focused,
  node,
}: {
  focused: boolean;
  node: PlanWorkstreamNode;
}) => {
  if (node.statusGroup === 'done') {
    return <Check aria-hidden='true' className='size-3.5 text-emerald-500' />;
  }

  if (focused) {
    return <Radio aria-hidden='true' className='size-3.5 text-sky-500' />;
  }

  return <Circle aria-hidden='true' className='size-3 text-muted-foreground/70' />;
};
