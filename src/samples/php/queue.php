<?php

// Simple task queue backed by an array
declare(strict_types=1);

final class JobQueue
{
    /** @var array<int, array<string, mixed>> */
    private array $items = [];

    public function enqueue(string $name, int $priority = 0): void
    {
        $this->items[] = [
            'name' => $name,
            'priority' => $priority,
            'createdAt' => time(),
        ];
    }

    public function dequeue(): ?array
    {
        if ($this->items === []) {
            return null;
        }

        usort($this->items, fn (array $a, array $b): int => $b['priority'] <=> $a['priority']);
        return array_shift($this->items);
    }

    public function count(): int
    {
        return count($this->items);
    }
}

$queue = new JobQueue();
$queue->enqueue('send-email', 2);
$queue->enqueue('export-report', 1);
$job = $queue->dequeue();
echo $job === null ? "empty\n" : "running {$job['name']} (pending: {$queue->count()})\n";
