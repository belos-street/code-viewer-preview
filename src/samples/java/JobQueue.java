// Priority job queue with bounded worker pool and job metadata.
package queue;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class JobQueue {
    public record Job(int id, String name, int priority) {}

    private final List<Job> jobs = new ArrayList<>();
    private final int maxWorkers;
    private int nextId = 1;

    public JobQueue(int maxWorkers) {
        if (maxWorkers <= 0) throw new IllegalArgumentException("maxWorkers must be positive");
        this.maxWorkers = maxWorkers;
    }

    public int submit(String name, int priority) {
        Job job = new Job(nextId++, name, priority);
        jobs.add(job);
        jobs.sort(Comparator.comparingInt(Job::priority).reversed().thenComparingInt(Job::id));
        return job.id();
    }

    public List<Job> takeBatch() {
        int size = Math.min(maxWorkers, jobs.size());
        List<Job> batch = new ArrayList<>(jobs.subList(0, size));
        jobs.subList(0, size).clear();
        for (Job job : batch) {
            System.out.println("dispatch id=" + job.id() + " name=" + job.name());
        }
        return batch;
    }

    public String status() { return "queued=" + jobs.size() + " workers=" + maxWorkers + " nextId=" + nextId + " batchLimit=" + Math.min(maxWorkers, Math.max(1, jobs.size())); }

    public static void main(String[] args) {
        JobQueue queue = new JobQueue(4);
        queue.submit("reindex", 10);
        queue.submit("cleanup", 1);
        queue.takeBatch();
    }
}
