use std::collections::VecDeque;

/// A small FIFO job queue with retry metadata.
#[derive(Debug, Clone)]
pub struct Job {
    pub id: u32,
    pub name: String,
    pub attempts: u8,
}

pub struct JobQueue {
    items: VecDeque<Job>,
    max_retries: u8,
}

impl JobQueue {
    pub fn new(max_retries: u8) -> Self {
        Self {
            items: VecDeque::new(),
            max_retries,
        }
    }

    pub fn push(&mut self, name: &str) {
        let id = self.items.len() as u32 + 1;
        self.items.push_back(Job {
            id,
            name: name.to_string(),
            attempts: 0,
        });
    }

    pub fn pop(&mut self) -> Option<Job> {
        self.items.pop_front()
    }

    pub fn retry(&mut self, mut job: Job) -> bool {
        job.attempts += 1;
        if job.attempts > self.max_retries {
            return false;
        }
        self.items.push_back(job);
        true
    }
}
