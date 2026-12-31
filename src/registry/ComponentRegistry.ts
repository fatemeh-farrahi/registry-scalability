export type PluginItem = Readonly<{
  id: string
  name: string
}>

type Listener = () => void
type Unsubscribe = () => void

const EMPTY: readonly PluginItem[] = Object.freeze([])

export class ComponentRegistry {
  // Efficient lookup/deletion by ID; insertion order is preserved.
  private items = new Map<string, PluginItem>()
  private subscribers = new Set<Listener>()

  // Immutable cached snapshot; only invalidated on actual registry changes.
  private snapshot: readonly PluginItem[] | null = EMPTY
  private batchDepth = 0
  private needsNotification = false

  register(item: PluginItem): Unsubscribe {
    // Same policy as the original: ignore duplicate IDs.
    // A duplicate's cleanup must not delete the existing registration.
    if (this.items.has(item.id)) return () => {}

    // Copy/freeze so caller-side mutations cannot change the store silently.
    const entry = Object.freeze({ ...item })
    this.items.set(entry.id, entry)
    this.changed()

    // Ownership check: stale cleanup cannot remove a newer registration
    // that reused this ID after the original was removed.
    return () => {
      if (this.items.get(entry.id) === entry) {
        this.unregister(entry.id)
      }
    }
  }

  unregister(id: string): void {
    if (this.items.delete(id)) this.changed()
  }

  // Arrow methods preserve `this` and stable function identity when passed
  // directly to React's useSyncExternalStore.
  subscribe = (fn: Listener): Unsubscribe => {
    this.subscribers.add(fn)
    return () => {
      this.subscribers.delete(fn)
    }
  }

  getSnapshot = (): readonly PluginItem[] => {
    // A cached snapshot must be identical between changes. Creating a new
    // array on every getSnapshot call would break useSyncExternalStore.
    if (this.snapshot === null) {
      this.snapshot = Object.freeze(Array.from(this.items.values()))
    }
    return this.snapshot
  }

  // Preserve the original read method, without exposing our mutable Map.
  getAll = (): readonly PluginItem[] => this.getSnapshot()

  // Optional synchronous bulk operation: one notification for many writes.
  // Do not pass async callbacks: the batch ends when the callback returns.
  batch<T>(operation: () => T): T {
    this.batchDepth++
    try {
      return operation()
    } finally {
      this.batchDepth--
      if (this.batchDepth === 0 && this.needsNotification) {
        this.needsNotification = false
        this.notify()
      }
    }
  }

  private changed(): void {
    // Lazy rebuilding avoids O(n) copies when no consumer reads the store.
    this.snapshot = null
    if (this.batchDepth > 0) {
      this.needsNotification = true
      return
    }
    this.notify()
  }

  private notify(): void {
    // Snapshot listeners so that subscriptions can safely change in callbacks.
    for (const listener of [...this.subscribers]) {
      if (this.subscribers.has(listener)) listener()
    }
  }
}

// One shared registry for this client-side application.
export const registry = new ComponentRegistry()
