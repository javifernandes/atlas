import { randomUUID } from 'node:crypto';

import { field } from '@ontahi/core';
import { entity, relation } from '@ontahi/core/runtime/server';

import { Effect } from 'effect';

import { AtlasUser } from '../../workspace/workspace-entities';

import { AtlasPlan } from './atlas-plan';

import {
  AtlasExecutionStreamCloseInputSchema,
  AtlasExecutionStreamCloseOutputSchema,
  AtlasExecutionStreamForkInputSchema,
  AtlasExecutionStreamForkOutputSchema,
  AtlasExecutionStreamSetArchivedInputSchema,
  AtlasExecutionStreamSetArchivedOutputSchema,
  resolveExecutionStreamForkPlans,
} from '../../model/execution-stream';

import { AtlasExecutionStreamActivityRef, AtlasExecutionStreamRootRef } from './execution-entity-refs';

const atlasExecutionStreamFields = {
  id: field.id(),
  userId: field.id(),
  mode: field.enum(['implicit', 'explicit']),
  status: field.enum(['open', 'closed']),
  title: field.nonEmptyString({ trim: true }),
  currentFocusPlanId: field.nullable(field.id()),
  forkedFromStreamId: field.nullable(field.id()),
  openedAt: field.nonEmptyString({ trim: true }),
  closedAt: field.nullable(field.string()),
  archivedAt: field.nullable(field.string()),
  lastActivityAt: field.nullable(field.string()),
  createdAt: field.nonEmptyString({ trim: true }),
  updatedAt: field.nonEmptyString({ trim: true }),
};

const AtlasExecutionStreamRef = entity.ref('AtlasExecutionStream', {
  fields: atlasExecutionStreamFields,
});

const serializeAtlasTimestamp = (value: unknown) =>
  value instanceof Date ? value.toISOString() : String(value);

export const AtlasExecutionStream = entity({
  name: 'AtlasExecutionStream',
  fields: atlasExecutionStreamFields,
  domainOperationDefaults: {
    authority: 'server',
    exposure: 'server-only',
    layer: 'atlas.execution',
  },
  relations: {
    user: relation.belongsTo(AtlasUser, { via: 'userId' }),
    currentFocusPlan: relation.belongsTo(AtlasPlan, { via: 'currentFocusPlanId' }),
    forkedFrom: relation.belongsTo(AtlasExecutionStreamRef, {
      via: 'forkedFromStreamId',
    }),
    forks: relation.hasMany(AtlasExecutionStreamRef, { via: 'forkedFromStreamId' }),
    activities: relation.hasMany(AtlasExecutionStreamActivityRef, { via: 'streamId' }),
    roots: relation.hasMany(AtlasExecutionStreamRootRef, { via: 'streamId' }),
  },
  uses: {
    entities: {
      AtlasPlan,
      AtlasExecutionStreamActivity: AtlasExecutionStreamActivityRef,
      AtlasExecutionStreamRoot: AtlasExecutionStreamRootRef,
    },
  },
  operations: ({ operation, commands, entities, app }) => ({
    close: operation({
      description: 'Close one User-owned Atlas execution stream',
      exposure: 'bridge',
      bridge: {},
      input: AtlasExecutionStreamCloseInputSchema,
      output: AtlasExecutionStreamCloseOutputSchema,
      requires: [
        {
          run: () =>
            app.auth.requirePrincipal().pipe(
              Effect.flatMap(principal =>
                principal.kind === 'user' && principal.issuer === 'atlas'
                  ? Effect.void
                  : app.operation.fail(
                      'not_authorized',
                      'Only an authenticated Atlas User can close an execution stream.',
                    ),
              ),
            ),
        },
      ],
      *run({ id }) {
        const principal = yield* app.auth.requirePrincipal();

        if (principal.kind !== 'user' || principal.issuer !== 'atlas') {
          return yield* app.operation.fail(
            'not_authorized',
            'Only an authenticated Atlas User can close an execution stream.',
          );
        }

        const matches = yield* commands
          .where(stream => stream.id.eq(id))
          .limit(1)
          .run();
        const stream = matches[0];

        if (!stream || stream.userId !== principal.subject) {
          return yield* app.operation.fail(
            'not_found',
            'Execution stream not found.',
          );
        }

        if (stream.status === 'closed') {
          return { id: stream.id, closed: true, closedAt: stream.closedAt };
        }

        const closedAt = new Date().toISOString();
        yield* commands
          .where(candidate => candidate.id.eq(stream.id))
          .updateOne({
            status: 'closed',
            closedAt,
            updatedAt: closedAt,
          })
          .run();

        return { id: stream.id, closed: true, closedAt };
      },
    }),
    fork: operation({
      description: 'Fork selected Plans into a new explicit User-owned Atlas Session',
      exposure: 'bridge',
      bridge: {},
      input: AtlasExecutionStreamForkInputSchema,
      output: AtlasExecutionStreamForkOutputSchema,
      requires: [
        {
          run: () =>
            app.auth.requirePrincipal().pipe(
              Effect.flatMap(principal =>
                principal.kind === 'user' && principal.issuer === 'atlas'
                  ? Effect.void
                  : app.operation.fail(
                      'not_authorized',
                      'Only an authenticated Atlas User can fork an execution stream.',
                    ),
              ),
            ),
        },
      ],
      *run({ sourceStreamId, title, planIds }) {
        const principal = yield* app.auth.requirePrincipal();

        if (principal.kind !== 'user' || principal.issuer !== 'atlas') {
          return yield* app.operation.fail(
            'not_authorized',
            'Only an authenticated Atlas User can fork an execution stream.',
          );
        }

        const matches = yield* commands
          .where(stream => stream.id.eq(sourceStreamId))
          .limit(1)
          .run();
        const sourceStream = matches[0];

        if (!sourceStream || sourceStream.userId !== principal.subject) {
          return yield* app.operation.fail('not_found', 'Execution stream not found.');
        }

        if (sourceStream.status !== 'open') {
          return yield* app.operation.fail(
            'invalid_state',
            'Only an open execution stream can be forked.',
          );
        }

        const [sourceRoots, sourceActivities, plans] = yield* Effect.all([
          entities.AtlasExecutionStreamRoot.where(root =>
            root.streamId.eq(sourceStream.id),
          ).run(),
          entities.AtlasExecutionStreamActivity.where(activity =>
            activity.streamId.eq(sourceStream.id),
          ).run(),
          entities.AtlasPlan.all().run(),
        ]);
        const forkPlans = resolveExecutionStreamForkPlans({
          plans,
          selectedPlanIds: planIds,
          sourcePlanIds: [
            ...sourceRoots.map(root => root.planId),
            ...sourceActivities.flatMap(activity =>
              activity.planId ? [activity.planId] : [],
            ),
            ...(sourceStream.currentFocusPlanId ? [sourceStream.currentFocusPlanId] : []),
          ],
        });

        if (!forkPlans) {
          return yield* app.operation.fail(
            'invalid_input',
            'Select at least one Plan from the source execution stream.',
          );
        }

        const timestamp = new Date().toISOString();
        const id = randomUUID();
        yield* app.graph.transaction(
          Effect.gen(function* () {
            yield* commands
              .insert({
                id,
                userId: principal.subject,
                mode: 'explicit',
                status: 'open',
                title,
                currentFocusPlanId: forkPlans[0].id,
                forkedFromStreamId: sourceStream.id,
                openedAt: timestamp,
                closedAt: null,
                archivedAt: null,
                lastActivityAt: null,
                createdAt: timestamp,
                updatedAt: timestamp,
              })
              .run();
            yield* entities.AtlasExecutionStreamRoot.insertMany(
              forkPlans.map(plan => ({
                id: `execution-stream-root:${id}:${plan.id}`,
                streamId: id,
                planId: plan.id,
                addedAt: timestamp,
              })),
            ).run();
          }),
        );

        return {
          forkedFromStreamId: sourceStream.id,
          id,
          rootPlanIds: forkPlans.map(plan => plan.id),
          title,
        };
      },
    }),
    setArchived: operation({
      description: 'Archive or unarchive one User-owned Atlas Session',
      exposure: 'bridge',
      bridge: {},
      input: AtlasExecutionStreamSetArchivedInputSchema,
      output: AtlasExecutionStreamSetArchivedOutputSchema,
      requires: [
        {
          run: () =>
            app.auth.requirePrincipal().pipe(
              Effect.flatMap(principal =>
                principal.kind === 'user' && principal.issuer === 'atlas'
                  ? Effect.void
                  : app.operation.fail(
                      'not_authorized',
                      'Only an authenticated Atlas User can archive an execution stream.',
                    ),
              ),
            ),
        },
      ],
      *run({ id, archived }) {
        const principal = yield* app.auth.requirePrincipal();

        if (principal.kind !== 'user' || principal.issuer !== 'atlas') {
          return yield* app.operation.fail(
            'not_authorized',
            'Only an authenticated Atlas User can archive an execution stream.',
          );
        }

        const matches = yield* commands
          .where(stream => stream.id.eq(id))
          .limit(1)
          .run();
        const stream = matches[0];

        if (!stream || stream.userId !== principal.subject) {
          return yield* app.operation.fail('not_found', 'Execution stream not found.');
        }

        if ((stream.archivedAt !== null) === archived) {
          return {
            id: stream.id,
            archived,
            archivedAt: stream.archivedAt
              ? serializeAtlasTimestamp(stream.archivedAt)
              : null,
          };
        }

        const updatedAt = new Date().toISOString();
        const archivedAt = archived ? updatedAt : null;
        yield* commands
          .where(candidate => candidate.id.eq(stream.id))
          .updateOne({ archivedAt, updatedAt })
          .run();

        return { id: stream.id, archived, archivedAt };
      },
    }),
  }),
});
