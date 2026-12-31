import { useEffect, useId } from 'react'
import { registry } from '../registry/ComponentRegistry'

type PluginProps = {
  id?: string
  name?: string
}

export default function Plugin({
  id,
  name = 'Mounted Plugin',
}: PluginProps) {
  // Explicit domain IDs are preferred; useId is a stable mounted-instance
  // fallback within this React root, not a persisted business ID.
  const generatedId = useId()
  const pluginId = id ?? generatedId

  useEffect(() => {
    // register returns a cleanup that owns exactly its registration.
    const unregister = registry.register({ id: pluginId, name })
    return unregister
  }, [pluginId, name])

  // A plugin registers metadata; it does not need its own visual DOM.
  return null
}
