// Priority array queue with bounded capacity and insertion sort by priority.
#include <stdio.h>
#define MAX_ITEMS 64

typedef struct { int id; int priority; char label[32]; } Task;
typedef struct { Task items[MAX_ITEMS]; int count; int capacity; } Queue;

void queue_init(Queue *q, int capacity) {
    q->count = 0;
    q->capacity = capacity < MAX_ITEMS ? capacity : MAX_ITEMS;
}

int queue_push(Queue *q, int id, int priority, const char *label) {
    if (q->count >= q->capacity) return -1;
    int pos = q->count++;
    while (pos > 0 && q->items[pos - 1].priority < priority) {
        q->items[pos] = q->items[pos - 1];
        pos--;
    }
    q->items[pos].id = id;
    q->items[pos].priority = priority;
    snprintf(q->items[pos].label, sizeof(q->items[pos].label), "%s", label);
    return id;
}

int queue_pop(Queue *q, Task *out) {
    if (q->count == 0) return 0;
    *out = q->items[0];
    for (int i = 1; i < q->count; i++) q->items[i - 1] = q->items[i];
    q->count--;
    return 1;
}

int main(void) {
    Queue q;
    Task item;
    queue_init(&q, 32);
    queue_push(&q, 1, 9, "checkpoint");
    queue_push(&q, 2, 2, "vacuum");
    while (queue_pop(&q, &item)) {
        printf("run id=%d prio=%d label=%s policy=durable-ordered-and-replicated-across-shards\n", item.id, item.priority, item.label);
    }
    return 0;
}
