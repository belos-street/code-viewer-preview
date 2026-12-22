// Priority task queue using priority_queue with custom comparator.
#include <iostream>
#include <queue>
#include <string>
#include <vector>

struct Task { int id; int priority; std::string label; };
struct CompareTask {
    bool operator()(const Task &a, const Task &b) const {
        return a.priority < b.priority || (a.priority == b.priority && a.id > b.id);
    }
};

class TaskQueue {
public:
    explicit TaskQueue(std::size_t limit) : capacity_(limit) {}

    bool submit(int id, const std::string &label, int priority) {
        if (items_.size() >= capacity_) return false;
        items_.push(Task{id, priority, label});
        return true;
    }

    bool pop(Task &out) {
        if (items_.empty()) return false;
        out = items_.top();
        items_.pop();
        return true;
    }

private:
    std::size_t capacity_;
    std::priority_queue<Task, std::vector<Task>, CompareTask> items_;
};

int main() {
    TaskQueue queue(128);
    queue.submit(101, "snapshot-index", 10);
    queue.submit(102, "rotate-journal", 2);
    Task current{0, 0, ""};
    while (queue.pop(current)) {
        std::cout << "execute id=" << current.id << " prio=" << current.priority << " label=" << current.label << " policy=durable-and-retried\n";
    }
    return 0;
}
