import { memo, useSyncExternalStore } from 'react'
import { registry } from '../registry/ComponentRegistry'
import type { PluginItem } from '../registry/ComponentRegistry'

type PluginListProps = {
  onUnmount?: (id: string) => void
}

// An unchanged entry keeps its identity in every new registry snapshot.
const PluginRow = memo(function PluginRow({
  item,
  onUnmount,
}: {
  item: PluginItem
  onUnmount?: (id: string) => void
}) {
  return (
    <li className="plugin-row">
      <div className="plugin-info">
        <strong>{item.name}</strong>
        <small>{item.id}</small>
      </div>
      {onUnmount && (
        <button
          type="button"
          className="remove-button"
          aria-label={`Unmount ${item.name}`}
          onClick={() => onUnmount(item.id)}
        >
          Unmount
        </button>
      )}
    </li>
  )
})

export default memo(function PluginList({ onUnmount }: PluginListProps) {
  // This is an external store, not an independent copy held in React state.
  // React subscribes/unsubscribes automatically and reads the cached snapshot.
  const items = useSyncExternalStore(
    registry.subscribe,
    registry.getSnapshot,
  )

  return (
    <section className="plugin-list" aria-label="Registered plugins">
      <div className="list-heading">
        <h2>Registered plugins</h2>
        <span className="count" role="status">{items.length} active</span>
      </div>

      {items.length === 0
        ? <p className="empty">No plugins are mounted.</p>
        : <ul>
            {items.map(item => (
              <PluginRow key={item.id} item={item} onUnmount={onUnmount} />
            ))}
          </ul>}
    </section>
  )
})
