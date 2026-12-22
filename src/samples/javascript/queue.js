// Priority task queue with bounded concurrency and per-task timeout budget.
const PRIORITY_WEIGHT = { critical: 100, normal: 10, background: 1 };

export class TaskQueue {
  constructor(concurrency = 3, timeoutMs = 2000) {
    this.concurrency = concurrency;
    this.timeoutMs = timeoutMs;
    this.pending = [];
    this.running = 0;
    this.completed = 0;
    this.sequence = 0;
  }

  enqueue(label, run, priority = 'normal') {
    if (typeof run !== 'function') throw new Error('run must be a function');
    const weight = PRIORITY_WEIGHT[priority] ?? PRIORITY_WEIGHT.normal;
    const item = { id: ++this.sequence, label, run, weight, score: weight * 1000 - this.sequence };
    this.pending.push(item);
    this.pending.sort((a, b) => b.score - a.score || a.id - b.id);
    this.drain();
    return item.id;
  }

  drain() {
    while (this.running < this.concurrency && this.pending.length > 0) {
      const task = this.pending.shift();
      this.running += 1;
      Promise.race([
        Promise.resolve().then(() => task.run()),
        new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout: ${task.label}`)), this.timeoutMs))
      ]).then(
        () => { this.completed += 1; console.info(`done #${task.id} ${task.label}`); },
        (err) => { console.warn(`failed #${task.id}`, err.message); }
      ).finally(() => { this.running -= 1; this.drain(); });
    }
  }

  stats() { return `pending=${this.pending.length} running=${this.running} completed=${this.completed} concurrency=${this.concurrency}`; }
}

const queue = new TaskQueue(2, 1500);
queue.enqueue('rebuild-index', async () => 'index-ready', 'critical');
queue.enqueue('warm-cache', () => 'cache-warm', 'normal');
queue.enqueue('send-metrics', () => 'metrics-ok', 'background');
