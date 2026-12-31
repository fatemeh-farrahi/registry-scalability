import { useCallback, useRef, useState } from 'react'
import Plugin from './components/Plugin'
import PluginList from './components/PluginList'

type MountedPlugin = {
  id: string
  name: string
}

export default function App() {
  // The App in the screenshots was not visible. This minimal component
  // demonstrates the original mount/unmount and registry-list behavior.
  const [plugins, setPlugins] = useState<MountedPlugin[]>([
    { id: 'plugin-1', name: 'Plugin 1' },
    { id: 'plugin-2', name: 'Plugin 2' },
  ])
  const nextId = useRef(3)

  const addPlugin = () => {
    const n = nextId.current++
    const plugin = { id: `plugin-${n}`, name: `Plugin ${n}` }
    setPlugins(previous => [...previous, plugin])
  }

  const unmountPlugin = useCallback((id: string) => {
    setPlugins(previous => previous.filter(plugin => plugin.id !== id))
  }, [])

  return (
    <main className="shell">
      <header>
        <h1>Component Registry</h1>
        <p>Mount and unmount plugins using a shared external store.</p>
      </header>

      <div className="panel">
        <div className="controls">
          <button type="button" className="primary-button" onClick={addPlugin}>Mount plugin</button>
          <button
            type="button"
            className="secondary-button"
            disabled={plugins.length === 0}
            onClick={() => setPlugins([])}
          >
            Unmount all
          </button>
        </div>

        {/* React lifecycle controls registration, not direct button mutations. */}
        {plugins.map(plugin => (
          <Plugin key={plugin.id} id={plugin.id} name={plugin.name} />
        ))}

        <PluginList onUnmount={unmountPlugin} />
      </div>
    </main>
  )
}
