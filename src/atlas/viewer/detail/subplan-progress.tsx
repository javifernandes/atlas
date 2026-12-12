import type { PlanWorkstreamEdge, PlanWorkstreamNode } from '../../model/snapshot';
import { resolveMarkdownLinkNode, type MarkdownRenderContext } from '../markdown/markdown-references';

const getResearchRoots = (body: string, context: MarkdownRenderContext) => {
  const section = body.split(/^#{1,6}[ \t]+Research tree[ \t]*$/im)[1];
  if (!section) return [];

  return section.split(/^#{1,6}[ \t]+/m)[0].split('\n').flatMap(line => {
    const link = line.match(/^[-*+]\s+.*?\[[^\]]+\]\(([^\s)]+)\)/);
    if (!link) return [];
    const plan = resolveMarkdownLinkNode(
      context.sourceNode, link[1], context.nodesByPath, context.nodesBySemanticId,
    );
    return plan?.kind === 'plan' ? [plan] : [];
  });
};

export function SubplanProgress({ body, context, edges }: {
  body: string;
  context: MarkdownRenderContext;
  edges: PlanWorkstreamEdge[];
}) {
  const rootId = context.sourceNode.id;
  const childrenByParent = new Map<string, PlanWorkstreamNode[]>();
  for (const edge of edges) {
    const child = context.nodesById.get(edge.to);
    if (edge.kind !== 'contains' || child?.kind !== 'plan') continue;
    const siblings = childrenByParent.get(edge.from) ?? [];
    siblings.push(child);
    childrenByParent.set(edge.from, siblings);
  }

  const researchRoots = getResearchRoots(body, context);
  const roots = researchRoots.length ? researchRoots : (childrenByParent.get(rootId) ?? []);
  const rootIds = new Set(roots.map(plan => plan.id));
  const visited = new Set([rootId]);
  const countBranch = (plan: PlanWorkstreamNode): { done: number; current: number; total: number } | null => {
    if (visited.has(plan.id)) return null;
    visited.add(plan.id);
    const children = (childrenByParent.get(plan.id) ?? [])
      .filter(child => !rootIds.has(child.id))
      .map(countBranch);
    const done = Number(plan.statusGroup === 'done') +
      children.reduce((sum, child) => sum + (child?.done ?? 0), 0);
    const current = Number(plan.statusGroup === 'current') +
      children.reduce((sum, child) => sum + (child?.current ?? 0), 0);
    const total = 1 + children.reduce((sum, child) => sum + (child?.total ?? 0), 0);
    return { done, current, total };
  };

  const branches = roots.flatMap(plan => {
    const branch = countBranch(plan);
    return branch ? [{ plan, ...branch }] : [];
  });
  if (!branches.length) return null;
  const done = branches.reduce((sum, branch) => sum + branch.done, 0);
  const current = branches.reduce((sum, branch) => sum + branch.current, 0);
  const total = branches.reduce((sum, branch) => sum + branch.total, 0);
  const summary = `${done} of ${total} subplans done · ${current} in progress`;

  return (
    <div role='progressbar' aria-label='Subplan progress' aria-valuemin={0}
      aria-valuemax={total} aria-valuenow={done} aria-valuetext={summary}
      title={summary}
      className='flex h-3.5 w-24 shrink-0 gap-1 sm:w-40'>
      {branches.map(({ plan, done, current, total }) => (
        <span key={plan.id} style={{ flexGrow: total, flexBasis: 0 }}
          className='flex min-w-1 overflow-hidden rounded-sm bg-foreground/20 ring-1 ring-inset ring-foreground/25'>
          <span className='block h-full bg-emerald-500' style={{ width: `${done / total * 100}%` }} />
          <span className='block h-full bg-sky-500' style={{ width: `${current / total * 100}%` }} />
        </span>
      ))}
    </div>
  );
}
