using System;
using System.Collections.Generic;

namespace Demo.Queue;

// A small retrying job queue
public sealed class JobQueue<T>
{
    private readonly Queue<T> _pending = new();

    public int Count => _pending.Count;

    public bool IsEmpty => _pending.Count == 0;

    public void Enqueue(T item)
    {
        if (item is null)
        {
            throw new ArgumentNullException(nameof(item));
        }
        _pending.Enqueue(item);
    }

    public bool TryDequeue(out T? item)
    {
        if (_pending.Count == 0)
        {
            item = default;
            return false;
        }

        item = _pending.Dequeue();
        return true;
    }

    public T[] Drain()
    {
        var items = _pending.ToArray();
        _pending.Clear();
        return items;
    }
}
