-- Discovery indexes added by @ontahi/postgres 1.0.0-alpha.29.
CREATE INDEX IF NOT EXISTS "ontahi_task_runs_timer_wait_discovery_idx"
  ON "ontahi_task_runs" ((runtime ->> 'name'), task_id, updated_at, run_id)
  WHERE ((status = 'waiting' AND (
      checkpoint ? 'timer' OR checkpoint -> 'eventWait' ->> 'onTimeout' = 'continue'
    )) OR (status = 'running' AND checkpoint @> '{"timerResume":true}'::jsonb));

CREATE INDEX IF NOT EXISTS "ontahi_task_runs_event_wait_discovery_idx"
  ON "ontahi_task_runs" ((runtime ->> 'name'), task_id, updated_at, run_id)
  WHERE ((status = 'waiting'
    AND checkpoint ? 'eventWait' AND checkpoint -> 'eventWait' ->> 'onTimeout' IS DISTINCT FROM 'continue')
    OR (status = 'running' AND checkpoint ? 'eventResume'));

CREATE INDEX IF NOT EXISTS "ontahi_task_runs_submission_discovery_idx"
  ON "ontahi_task_runs" ((runtime ->> 'name'), task_id, updated_at, run_id)
  WHERE runtime ->> 'submissionProtocol' = 'journal-v1'
    AND runtime ->> 'runId' IS NULL
    AND (status = 'queued' OR runtime ? 'submissionJournal');
