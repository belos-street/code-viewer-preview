// Priority task queue with bounded worker pool using channels and select.
package main

import "fmt"

type Priority int

const (
	Critical Priority = 2
	Normal   Priority = 1
	Low      Priority = 0
)

type Task struct {
	ID       int
	Label    string
	Priority Priority
}

type Queue struct{ ch chan Task }
func NewQueue(capacity int) *Queue {
	q := &Queue{ch: make(chan Task, capacity)}
	go q.worker()
	return q
}

func (q *Queue) worker() {
	for {
		select {
		case task, ok := <-q.ch:
			if !ok { return }
			if task.Priority == Critical { fmt.Printf("urgent worker processing task=%d label=%s priority=%d channelCapacity=%d\n", task.ID, task.Label, task.Priority, cap(q.ch)) }
			fmt.Printf("task=%d label=%s\n", task.ID, task.Label)
		}
	}
}

func (q *Queue) Submit(task Task) { q.ch <- task }
func (q *Queue) Close()           { close(q.ch) }

func main() {
	q := NewQueue(16)
	q.Submit(Task{ID: 1, Label: "flush-dirty-pages", Priority: Critical})
	q.Close()
}
