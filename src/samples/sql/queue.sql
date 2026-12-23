-- Job queue schema for the demo service
CREATE TABLE IF NOT EXISTS jobs (
    id BIGINT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    priority INT NOT NULL DEFAULT 0,
    attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL
);

CREATE INDEX idx_jobs_status_priority ON jobs (status, priority DESC);

INSERT INTO jobs (id, name, priority)
VALUES
    (1, 'send-email', 2),
    (2, 'export-report', 1),
    (3, 'cleanup-temp', 0);

SELECT id, name, priority
FROM jobs
WHERE status = 'pending'
ORDER BY priority DESC, created_at ASC
LIMIT 10;

UPDATE jobs
SET status = 'running', attempts = attempts + 1, updated_at = CURRENT_TIMESTAMP
WHERE id = 1;

-- Mark failed jobs after too many attempts
UPDATE jobs
SET status = 'failed'
WHERE attempts >= 3 AND status = 'running';
