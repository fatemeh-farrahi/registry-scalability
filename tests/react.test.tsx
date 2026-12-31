import React, { act, StrictMode } from 'react'
import type { ReactNode } from 'react'
import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import Plugin from '../src/components/Plugin'
import PluginList from '../src/components/PluginList'
import App from '../src/App'
import { registry } from '../src/registry/ComponentRegistry'

// Real React DOM in a simulated DOM environment (no deprecated test renderer).
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
})
Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true })
Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true })
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true })

// Load react-dom after the DOM globals exist.
const { createRoot } = await import('react-dom/client')

function harness() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  let unmounted = false

  return {
    container,
    render(node: ReactNode) { act(() => { root.render(node) }) },
    unmount() {
      if (!unmounted) {
        act(() => { root.unmount() })
        unmounted = true
        container.remove()
      }
    },
    text: () => container.textContent ?? '',
  }
}

test('StrictMode registers two plugins once and unregisters both on unmount', t => {
  const ui = harness()
  t.after(ui.unmount)
  ui.render(
    <StrictMode>
      <Plugin id="one" name="Plugin One" />
      <Plugin id="two" name="Plugin Two" />
      <PluginList />
    </StrictMode>,
  )

  assert.equal(registry.getSnapshot().length, 2)
  assert.equal(ui.container.querySelectorAll('li').length, 2)
  assert.match(ui.text(), /Plugin One/)
  assert.match(ui.text(), /Plugin Two/)
  ui.unmount()
  assert.equal(registry.getSnapshot().length, 0)
})

test('multiple Plugins without an explicit ID receive distinct stable IDs', t => {
  const ui = harness()
  t.after(ui.unmount)
  const tree = () => (
    <StrictMode>
      <Plugin name="One" />
      <Plugin name="Two" />
      <PluginList />
    </StrictMode>
  )
  ui.render(tree())
  const ids = registry.getSnapshot().map(item => item.id)
  assert.equal(ids.length, 2)
  assert.equal(new Set(ids).size, 2)
  ui.render(tree())
  assert.deepEqual(registry.getSnapshot().map(item => item.id), ids)
})

test('unmounting a plugin updates the list; changing props re-registers it', t => {
  const ui = harness()
  t.after(ui.unmount)
  const tree = (show: boolean, name: string) => (
    <StrictMode>
      <Plugin id="one" name={name} />
      {show && <Plugin id="two" name="Plugin Two" />}
      <PluginList />
    </StrictMode>
  )
  ui.render(tree(true, 'Original'))
  assert.equal(ui.container.querySelectorAll('li').length, 2)
  ui.render(tree(false, 'Renamed'))
  assert.deepEqual(registry.getSnapshot(), [{ id: 'one', name: 'Renamed' }])
  assert.equal(ui.container.querySelectorAll('li').length, 1)
  assert.match(ui.text(), /Renamed/)
  assert.doesNotMatch(ui.text(), /Plugin Two/)
})

test('useSyncExternalStore subscribes and cleans up in StrictMode', t => {
  const original = registry.subscribe
  let active = 0
  let total = 0
  registry.subscribe = listener => {
    active++
    total++
    const unsubscribe = original(listener)
    let cleaned = false
    return () => {
      if (!cleaned) {
        cleaned = true
        active--
      }
      unsubscribe()
    }
  }

  const ui = harness()
  t.after(() => { ui.unmount(); registry.subscribe = original })

  ui.render(<StrictMode><PluginList /></StrictMode>)
  assert.equal(active, 1)
  assert.ok(total >= 2, 'StrictMode should exercise setup and cleanup')

  act(() => { registry.register({ id: 'external', name: 'External' }) })
  assert.match(ui.text(), /External/)
  act(() => { registry.unregister('external') })

  ui.unmount()
  assert.equal(active, 0)
})

test('App mounts and unmounts plugins using actual DOM buttons', t => {
  const ui = harness()
  t.after(ui.unmount)
  ui.render(<StrictMode><App /></StrictMode>)

  const button = (label: string) => {
    const { container } = ui
    const result = [...container.querySelectorAll('button')]
      .find(el => el.textContent?.trim() === label || el.getAttribute('aria-label') === label)
    assert.ok(result, label)
    return result
  }

  assert.match(ui.text(), /2 active/)
  act(() => { button('Mount plugin').click() })
  assert.match(ui.text(), /3 active/)
  act(() => { button('Unmount Plugin 2').click() })
  assert.match(ui.text(), /2 active/)
  assert.equal(registry.getSnapshot().some(item => item.id === 'plugin-2'), false)

  act(() => { button('Unmount all').click() })
  assert.match(ui.text(), /0 active/)
  assert.match(ui.text(), /No plugins are mounted/)
  assert.equal(registry.getSnapshot().length, 0)
})

test.after(() => {
  dom.window.close()
})
