import type { PlanWorkstreamNode } from '@/atlas/model/snapshot';
import { getPlanDisplayKey } from '../plan-title';

type ParsedMarkdownMetadata = Array<{
  key: string;
  label: string;
  value: string | string[];
}>;

type ParsedMarkdownDocument = {
  body: string;
  metadata: ParsedMarkdownMetadata;
};

type MarkdownSection = {
  id: string;
  label: string;
  level: number;
  lineIndex: number;
};

export type MarkdownSectionGroup = {
  children: MarkdownSection[];
  root: MarkdownSection;
};

const metadataLabel = (key: string) =>
  key
    .replaceAll(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replaceAll('-', ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
    .replaceAll(/\b[a-z]/g, match => match.toUpperCase());


const parseMarkdownMetadataLines = (lines: string[]) => {
  const metadata = new Map<string, string | string[]>();
  let currentListKey: string | null = null;

  for (const line of lines) {
    const listItem = line.match(/^\s+-\s+(.+)$/);

    if (listItem && currentListKey) {
      const currentValue = metadata.get(currentListKey);
      const currentList = Array.isArray(currentValue) ? currentValue : [];
      metadata.set(currentListKey, [...currentList, listItem[1]?.trim() ?? '']);
      continue;
    }

    const keyValue = line.match(/^([A-Za-z][A-Za-z0-9\s-]*):(?:\s*(.*))?$/);

    if (!keyValue) {
      currentListKey = null;
      continue;
    }

    const key = keyValue[1]?.trim() ?? '';
    const rawValue = keyValue[2]?.trim() ?? '';
    const value = rawValue === '[]' ? [] : rawValue;
    currentListKey = key;
    metadata.set(key, value);
  }

  return [...metadata.entries()].map(([key, value]) => ({
    key,
    label: metadataLabel(key),
    value,
  }));
};

const stripMatchingTitle = (body: string, title: string) => {
  const lines = body.replaceAll('\r\n', '\n').split('\n');
  const firstContentLineIndex = lines.findIndex(line => line.trim());
  const firstContentLine = firstContentLineIndex >= 0 ? lines[firstContentLineIndex]?.trim() : '';
  const heading = firstContentLine?.match(/^#\s+(.+)$/)?.[1]?.trim();

  if (!heading || heading !== title) {
    return body.trim();
  }

  return lines
    .slice(0, firstContentLineIndex)
    .concat(lines.slice(firstContentLineIndex + 1))
    .join('\n')
    .trim();
};

export const parseMarkdownDocument = (node: PlanWorkstreamNode): ParsedMarkdownDocument => {
  const markdown = node.markdown?.replaceAll('\r\n', '\n') ?? '';
  const frontmatter = markdown.match(/^---\n([\s\S]*?)\n---\n?/);

  if (frontmatter) {
    return {
      body: stripMatchingTitle(markdown.slice(frontmatter[0].length), node.title),
      metadata: parseMarkdownMetadataLines(frontmatter[1]?.split('\n') ?? []),
    };
  }

  const lines = markdown.split('\n');
  const titleLineIndex = lines.findIndex(line => /^#\s+/.test(line));
  let metadataStartIndex = titleLineIndex >= 0 ? titleLineIndex + 1 : 0;
  const metadataLines: string[] = [];
  let bodyStartIndex = metadataStartIndex;

  while (metadataStartIndex < lines.length && !(lines[metadataStartIndex] ?? '').trim()) {
    metadataStartIndex += 1;
  }

  for (let index = metadataStartIndex; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      bodyStartIndex = index + 1;
      break;
    }

    if (!/^([A-Za-z][A-Za-z0-9\s-]*):\s*(.+)$/.test(trimmed)) {
      bodyStartIndex = index;
      break;
    }

    metadataLines.push(line);
    bodyStartIndex = index + 1;
  }

  return {
    body: stripMatchingTitle(lines.slice(bodyStartIndex).join('\n'), node.title),
    metadata: parseMarkdownMetadataLines(metadataLines),
  };
};

export const getMarkdownHeadingLabel = (content: string) =>
  content
    .replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replaceAll(/[`*_~]/g, '')
    .replaceAll(/\s+/g, ' ')
    .trim();

export const getMarkdownHeadingId = (lineIndex: number, content: string) => {
  const slug = getMarkdownHeadingLabel(content)
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-|-$/g, '');

  return `section-${lineIndex}-${slug || 'heading'}`;
};

export const omitMarkdownSection = (body: string, sectionLabel: string) => {
  const lines = body.replaceAll('\r\n', '\n').split('\n');
  const retainedLines: string[] = [];
  const normalizedSectionLabel = getMarkdownHeadingLabel(sectionLabel).toLowerCase();
  let insideCodeFence = false;
  let omittedHeadingLevel: number | null = null;

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      insideCodeFence = !insideCodeFence;

      if (omittedHeadingLevel === null) {
        retainedLines.push(line);
      }

      continue;
    }

    if (!insideCodeFence) {
      const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);

      if (heading) {
        const headingLevel = heading[1]?.length ?? 0;
        const headingLabel = getMarkdownHeadingLabel(heading[2] ?? '').toLowerCase();

        if (omittedHeadingLevel !== null && headingLevel <= omittedHeadingLevel) {
          omittedHeadingLevel = null;
        }

        if (omittedHeadingLevel === null && headingLabel === normalizedSectionLabel) {
          omittedHeadingLevel = headingLevel;
          continue;
        }
      }
    }

    if (omittedHeadingLevel === null) {
      retainedLines.push(line);
    }
  }

  return retainedLines.join('\n').replaceAll(/\n{3,}/g, '\n\n').trim();
};

export const extractMarkdownSections = (body: string): MarkdownSection[] => {
  const sections: MarkdownSection[] = [];
  const lines = body.trim().split('\n');
  let insideCodeFence = false;

  lines.forEach((line, lineIndex) => {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      insideCodeFence = !insideCodeFence;
      return;
    }

    if (insideCodeFence) {
      return;
    }

    const heading = trimmed.match(/^(#{2,4})\s+(.+)$/);

    if (!heading) {
      return;
    }

    const content = heading[2] ?? '';
    const label = getMarkdownHeadingLabel(content);

    if (!label) {
      return;
    }

    sections.push({
      id: getMarkdownHeadingId(lineIndex, content),
      label,
      level: heading[1]?.length ?? 2,
      lineIndex,
    });
  });

  return sections;
};

export const getMarkdownSectionGroups = (
  sections: MarkdownSection[],
  node: PlanWorkstreamNode,
): MarkdownSectionGroup[] => {
  const groups: MarkdownSectionGroup[] = [];
  const planNumber = node.kind === 'plan' ? (getPlanDisplayKey(node)?.toLowerCase() ?? null) : null;
  const firstSection = sections[0];
  const skipFirstTitleSection =
    Boolean(planNumber) &&
    firstSection?.lineIndex === 0 &&
    firstSection.level <= 2 &&
    firstSection.label.toLowerCase().startsWith(planNumber ?? '');
  let activeGroup: MarkdownSectionGroup | null = null;
  let sawVisibleTopLevelSection = false;

  for (const section of sections) {
    if (skipFirstTitleSection && section.id === firstSection?.id) {
      continue;
    }

    const promoteOldPlanRoot =
      skipFirstTitleSection && !sawVisibleTopLevelSection && section.level === 3;
    const startsRootSection = section.level <= 2 || promoteOldPlanRoot || !activeGroup;

    if (startsRootSection) {
      activeGroup = { children: [], root: section };
      groups.push(activeGroup);

      if (section.level <= 2) {
        sawVisibleTopLevelSection = true;
      }

      continue;
    }

    activeGroup?.children.push(section);
  }

  return groups;
};
