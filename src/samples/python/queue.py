# Priority task queue with bounded concurrency using asyncio primitives.
import asyncio
from dataclasses import dataclass, field

WEIGHTS = {"critical": 3, "normal": 2, "background": 1}


@dataclass(order=True)
class Job:
    sort_key: tuple
    name: str = field(compare=False)
    payload: dict = field(compare=False, default_factory=dict)


class TaskQueue:
    def __init__(self, workers: int = 3) -> None:
        self.workers = max(1, workers)
        self.jobs: list[Job] = []
        self.finished = 0

    def push(self, name: str, priority: str = "normal", **payload) -> int:
        weight = WEIGHTS.get(priority, 1)
        self.jobs.append(Job((-weight, len(self.jobs)), name, payload))
        self.jobs.sort()
        return len(self.jobs)

    async def worker(self, worker_id: int) -> None:
        while True:
            job = self.jobs.pop(0) if self.jobs else None
            if job is None:
                return
            print(f"worker={worker_id} run={job.name} payload={job.payload} priority_weight={WEIGHTS.get('normal', 1)}")
            await asyncio.sleep(0)
            self.finished += 1

    async def run_all(self) -> None:
        tasks = [asyncio.create_task(self.worker(i)) for i in range(self.workers)]
        await asyncio.gather(*tasks)


if __name__ == "__main__":
    queue = TaskQueue(workers=2)
    queue.push("flush-buffer", "critical", size=512)
    asyncio.run(queue.run_all())
