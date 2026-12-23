#!/usr/bin/env bash
# Simple background job queue runner

QUEUE_DIR="${TMPDIR:-/tmp}/job-queue"
MAX_RETRIES=3

mkdir -p "$QUEUE_DIR"

log() {
  local level="$1"
  local message="$2"
  printf '[%s] %s %s\n' "$(date +%H:%M:%S)" "$level" "$message"
}

enqueue() {
  local task="$1"
  local id
  id="job-$(date +%s)-$RANDOM"
  echo "$task" > "$QUEUE_DIR/$id"
  log INFO "queued $id: $task"
}

process_job() {
  local file="$1"
  local attempts=0
  while [ "$attempts" -lt "$MAX_RETRIES" ]; do
    attempts=$((attempts + 1))
    log DEBUG "run $(basename "$file") attempt $attempts"
    return 0
  done
}

for n in $(seq 1 5); do
  enqueue "process-batch-$n"
done

for job in "$QUEUE_DIR"/*; do
  process_job "$job"
done

log INFO "pending jobs: $(ls -1 "$QUEUE_DIR" | wc -l | tr -d ' ')"
