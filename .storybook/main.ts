import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { StorybookConfig } from '@storybook/nextjs-vite';

const atlasRoot = fileURLToPath(new URL('../', import.meta.url));
const todoRoot = fileURLToPath(new URL('../../ontahi/examples/todo-express/', import.meta.url));
const todoStories = `${todoRoot}client/src/todo-app/components`;
const hasTodoStories = existsSync(`${todoStories}/TodoListApproval.stories.tsx`);

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    ...(hasTodoStories ? [`${todoStories}/TodoListApproval.stories.tsx`] : []),
  ],
  addons: [],
  framework: '@storybook/nextjs-vite',
  staticDirs: ['../public'],
  viteFinal: config => {
    if (!hasTodoStories) return config;
    config.resolve ??= {};
    config.resolve.dedupe = [...new Set([...(config.resolve.dedupe ?? []), 'react', 'react-dom'])];
    config.server ??= {};
    config.server.fs ??= {};
    config.server.fs.allow = [...(config.server.fs.allow ?? [atlasRoot]), todoRoot];
    return config;
  },
};

export default config;
