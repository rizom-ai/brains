-- New batches only. Existing jobs retain their state and leases; a root
-- may include descendants and cannot reconstruct pre-upgrade membership.
CREATE TABLE job_batches (
  id TEXT PRIMARY KEY NOT NULL,
  expected INTEGER NOT NULL CHECK (expected > 0),
  admitted INTEGER NOT NULL DEFAULT 0 CHECK (admitted BETWEEN 0 AND expected),
  source TEXT NOT NULL,
  metadata TEXT NOT NULL,
  startedAt INTEGER NOT NULL,
  admissionId TEXT NOT NULL,
  expiresAt INTEGER,
  admissionError TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  terminalAt INTEGER,
  terminalJobId TEXT,
  CHECK (completed + failed <= expected)
);
--> statement-breakpoint
CREATE INDEX job_batches_terminal ON job_batches(terminalAt);
--> statement-breakpoint
CREATE INDEX job_batches_expiring ON job_batches(expiresAt) WHERE expiresAt IS NOT NULL;
--> statement-breakpoint
CREATE TABLE job_batch_members (
  batchId TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  jobId TEXT NOT NULL,
  type TEXT NOT NULL,
  outcome TEXT CHECK (outcome IN ('completed','failed')),
  error TEXT,
  PRIMARY KEY (batchId, ordinal)
);
--> statement-breakpoint
CREATE INDEX job_batch_members_job ON job_batch_members(jobId, batchId);
--> statement-breakpoint
CREATE INDEX job_batch_members_active ON job_batch_members(batchId, ordinal) WHERE outcome IS NULL;
--> statement-breakpoint
CREATE INDEX job_batch_members_errors ON job_batch_members(batchId, ordinal) WHERE error IS NOT NULL;
--> statement-breakpoint
-- Sealing the last slot in the enqueue transaction prevents a fast worker
-- from finishing the batch before its producer seals it. A deduplicated job
-- can occupy multiple slots and can already be terminal at registration.
CREATE TRIGGER job_batch_admitted AFTER INSERT ON job_batch_members BEGIN
  UPDATE job_batches SET
    admitted = admitted + 1,
    expiresAt = CASE WHEN admitted + 1 < expected THEN expiresAt END,
    completed = completed + (NEW.outcome IS 'completed'),
    failed = failed + (NEW.outcome IS 'failed'),
    terminalJobId = CASE WHEN completed + failed + (NEW.outcome IS NOT NULL) = expected THEN NEW.jobId END,
    terminalAt = CASE WHEN completed + failed + (NEW.outcome IS NOT NULL) = expected
      THEN CAST(round((julianday('now') - 2440587.5)*86400000) AS INTEGER) END
  WHERE id = NEW.batchId;
END;
--> statement-breakpoint
-- Only the first terminal transition of a member contributes to its batch.
CREATE TRIGGER job_batch_settled AFTER UPDATE OF outcome ON job_batch_members
WHEN OLD.outcome IS NULL AND NEW.outcome IS NOT NULL BEGIN
  UPDATE job_batches SET
    completed = completed + (NEW.outcome = 'completed'),
    failed = failed + (NEW.outcome = 'failed'),
    terminalJobId = CASE WHEN completed + failed + 1 = expected THEN NEW.jobId END,
    terminalAt = CASE WHEN completed + failed + 1 = expected
      THEN CAST(round((julianday('now') - 2440587.5)*86400000) AS INTEGER) END
  WHERE id = NEW.batchId;
END;
--> statement-breakpoint
CREATE TRIGGER job_batch_outcome AFTER UPDATE OF status ON job_queue
WHEN NEW.status IN ('completed','failed') BEGIN
  UPDATE job_batch_members SET outcome = NEW.status,
    error = CASE WHEN NEW.status = 'failed' THEN NULLIF(NEW.lastError, '') END
  WHERE jobId = NEW.id AND outcome IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER job_batch_missing AFTER DELETE ON job_queue BEGIN
  UPDATE job_batch_members SET outcome = 'failed', error = 'Missing job ' || OLD.id || ' for ' || type
  WHERE jobId = OLD.id AND outcome IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER job_batch_cleanup AFTER DELETE ON job_batches BEGIN
  DELETE FROM job_batch_members WHERE batchId = OLD.id;
END;
