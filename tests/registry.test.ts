import test from 'node:test'
import assert from 'node:assert/strict'
import { ComponentRegistry } from '../src/registry/ComponentRegistry'

test('register creates a new immutable snapshot; reads reuse it until mutation', () => {
  const store = new ComponentRegistry()
  const empty = store.getSnapshot()

  assert.equal(store.getSnapshot(), empty)
  store.register({ id: 'a', name: 'A' })
  const snapshot = store.getSnapshot()

  assert.notEqual(snapshot, empty)
  assert.equal(store.getSnapshot(), snapshot)
  assert.equal(store.getAll(), snapshot)
  assert.deepEqual(snapshot, [{ id: 'a', name: 'A' }])
  assert.ok(Object.isFrozen(snapshot))
  assert.ok(Object.isFrozen(snapshot[0]))
  assert.deepEqual(empty, [])
})

test('register copies caller data; old snapshots remain unchanged', () => {
  const store = new ComponentRegistry()
  const original = { id: 'a', name: 'A' }
  store.register(original)
  const first = store.getSnapshot()
  original.name = 'silently mutated'

  store.register({ id: 'b', name: 'B' })
  const second = store.getSnapshot()

  assert.equal(first[0].name, 'A')
  assert.equal(first.length, 1)
  assert.equal(second[0], first[0])
  assert.equal(second.length, 2)

  store.unregister('a')
  assert.deepEqual(store.getSnapshot(), [{ id: 'b', name: 'B' }])
  assert.equal(second.length, 2)
})

test('duplicate registration and missing removal are no-ops', () => {
  const store = new ComponentRegistry()
  let notifications = 0
  const unsubscribe = store.subscribe(() => { notifications++ })
  store.register({ id: 'a', name: 'Original' })
  const snapshot = store.getSnapshot()
  const duplicateCleanup = store.register({ id: 'a', name: 'Duplicate' })
  duplicateCleanup()
  store.unregister('missing')

  assert.equal(notifications, 1)
  assert.equal(store.getSnapshot(), snapshot)
  assert.equal(snapshot[0].name, 'Original')
  unsubscribe()
})

test('owned cleanup is idempotent and cannot delete a later registration', () => {
  const store = new ComponentRegistry()
  const oldCleanup = store.register({ id: 'a', name: 'Old' })
  oldCleanup()
  const newCleanup = store.register({ id: 'a', name: 'New' })
  oldCleanup()

  assert.deepEqual(store.getSnapshot(), [{ id: 'a', name: 'New' }])
  newCleanup()
  newCleanup()
  assert.deepEqual(store.getSnapshot(), [])
})

test('subscribe and unsubscribe deliver only actual changes', () => {
  const store = new ComponentRegistry()
  let a = 0
  let b = 0
  const unsubA = store.subscribe(() => { a++ })
  const unsubB = store.subscribe(() => { b++ })
  store.register({ id: 'x', name: 'X' })
  unsubA()
  unsubA()
  store.unregister('x')
  unsubB()
  store.register({ id: 'y', name: 'Y' })

  assert.equal(a, 1)
  assert.equal(b, 2)
})

test('each notification exposes the latest snapshot', () => {
  const store = new ComponentRegistry()
  const notifications: string[][] = []
  const unsubscribe = store.subscribe(() => {
    notifications.push(store.getSnapshot().map(item => item.id))
  })

  store.register({ id: 'one', name: 'One' })
  store.register({ id: 'two', name: 'Two' })
  store.unregister('one')

  assert.deepEqual(notifications, [['one'], ['one', 'two'], ['two']])
  unsubscribe()
})

test('subscriber can unsubscribe during notification', () => {
  const store = new ComponentRegistry()
  let count = 0
  const unsub = store.subscribe(() => { count++; unsub() })
  store.register({ id: 'x', name: 'X' })
  store.unregister('x')

  assert.equal(count, 1)
})

test('batch registers 10,000 plugins with one notification', () => {
  const store = new ComponentRegistry()
  let count = 0
  let observed = 0
  const unsubscribe = store.subscribe(() => {
    count++
    observed = store.getSnapshot().length
  })

  store.batch(() => {
    for (let i = 0; i < 10_000; i++) {
      store.register({ id: String(i), name: `Plugin ${i}` })
    }
  })

  assert.equal(count, 1)
  assert.equal(observed, 10_000)
  const snapshot = store.getSnapshot()
  assert.equal(store.getSnapshot(), snapshot)

  // Remove a batch; previous snapshot is still safe to read.
  store.batch(() => {
    for (let i = 0; i < 10_000; i++) store.unregister(String(i))
  })

  assert.equal(count, 2)
  assert.equal(observed, 0)
  assert.equal(snapshot.length, 10_000)
  unsubscribe()
})

test('nested batches notify once; no-op batches do not notify', () => {
  const store = new ComponentRegistry()
  let count = 0
  const unsubscribe = store.subscribe(() => { count++ })
  store.batch(() => {
    store.register({ id: 'a', name: 'A' })
    store.batch(() => store.register({ id: 'b', name: 'B' }))
    assert.equal(count, 0)
    assert.equal(store.getSnapshot().length, 2)
  })
  assert.equal(count, 1)
  store.batch(() => store.unregister('missing'))
  assert.equal(count, 1)
  unsubscribe()
})

test('a thrown batch flushes already committed changes and resets batching', () => {
  const store = new ComponentRegistry()
  let count = 0
  const unsubscribe = store.subscribe(() => { count++ })
  assert.throws(() => {
    store.batch(() => {
      store.register({ id: 'a', name: 'A' })
      throw new Error('failure')
    })
  }, /failure/)
  assert.equal(count, 1)
  store.register({ id: 'b', name: 'B' })
  assert.equal(count, 2)
  unsubscribe()
})
