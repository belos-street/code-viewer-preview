// Priority task queue with typed handlers and bounded concurrency.
// TODO: add retry backoff; FIXME: guard concurrent pump exit
type Priority = 'critical' | 'normal' | 'background'
type QueueTask = { id: number; label: string; priority: Priority; run: () => Promise<unknown> }

const ORDER: Record<Priority, number> = { critical: 0, normal: 1, background: 2 }

export class TaskQueue {
  private queue: QueueTask[] = []
  private active = 0
  private nextId = 1

  constructor(private readonly maxConcurrency: number = 3) {}

  add(label: string, run: () => Promise<unknown>, priority: Priority = 'normal'): number {
    if (this.maxConcurrency < 1) throw new Error('maxConcurrency must be >= 1')
    const id = this.nextId++
    this.queue.push({ id, label, priority, run })
    this.queue.sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || a.id - b.id)
    void this.pump()
    return id
  }

  private async pump(): Promise<void> {
    while (this.active < this.maxConcurrency && this.queue.length > 0) {
      const task = this.queue.shift()
      if (!task) return
      this.active++
      try {
        await task.run()
      } catch (err) {
        console.error(`task ${task.label} failed`, err)
      } finally {
        this.active--
        void this.pump()
      }
    }
  }

  summary(): string { return `active=${this.active}/${this.maxConcurrency} queued=${this.queue.length} next=${this.nextId} labels=${this.queue.map((t) => t.label).join(',')}` }
}

const queue = new TaskQueue(2)
queue.add('compact-storage', async () => ({ ok: true }), 'critical')
queue.add('sync-replicas', async () => ({ synced: 3 }), 'normal')
