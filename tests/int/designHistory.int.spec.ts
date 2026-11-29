import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useDesign } from '@/components/configurator/store/useDesign'
import { decode, defaultConfig, encode } from '@/lib/configurator/config'
import { addRoomObject } from '@/lib/configurator/workspace'
import { resizeRoomObject } from '@/lib/configurator/roomFit'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
})

describe('Room edits and shared design history', () => {
  it('undoes room growth and object resizing together, redoes and persists the same geometry', () => {
    vi.useFakeTimers()
    const initial = defaultConfig('ozel'),
      id = addRoomObject(initial, 'base')
    window.history.replaceState(null, '', '#c=' + encode(initial))
    const hook = renderHook(() => useDesign())
    expect(hook.result.current.config).toEqual(initial)
    act(() => {
      hook.result.current.edit((c) => resizeRoomObject(c, id, { h: 350, y: 350, w: 400, d: 300 }))
    })
    const enlarged = structuredClone(hook.result.current.config)
    expect(enlarged.studio?.height).toBe(704)
    expect(hook.result.current.message).toContain('704')
    act(() => {
      hook.result.current.undo()
    })
    expect(hook.result.current.config).toEqual(initial)
    expect(hook.result.current.message).toBe('')
    act(() => {
      hook.result.current.redo()
      vi.advanceTimersByTime(301)
    })
    expect(hook.result.current.config).toEqual(enlarged)
    act(() => {
      vi.advanceTimersByTime(301)
    })
    expect(decode(window.location.hash)).toEqual(enlarged)
  })

  it('never lets a queued save overwrite an incoming hash before its hashchange event runs', () => {
    vi.useFakeTimers()
    const old = defaultConfig('ozel'),
      incoming = defaultConfig('banyo')
    window.history.replaceState(null, '', '#c=' + encode(old))
    const hook = renderHook(() => useDesign())
    act(() => {
      hook.result.current.edit((c) => {
        c.o.renk = 'beyaz'
      })
    })
    // Model the event queue under load: the location has changed, but the browser
    // has not yet delivered hashchange when the old debounce callback becomes due.
    window.history.replaceState(null, '', '#c=' + encode(incoming))
    act(() => {
      vi.advanceTimersByTime(301)
    })
    expect(decode(window.location.hash)).toEqual(incoming)
    act(() => {
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(hook.result.current.config).toEqual(incoming)
    act(() => {
      vi.advanceTimersByTime(301)
    })
    expect(decode(window.location.hash)).toEqual(incoming)
    expect(hook.result.current.canUndo).toBe(false)
    expect(hook.result.current.message).toBe('')
  })

  it('rejects unsupported dimensions without modifying the room or adding a history step', () => {
    const initial = defaultConfig('ozel'),
      id = addRoomObject(initial, 'table')
    window.history.replaceState(null, '', '#c=' + encode(initial))
    const hook = renderHook(() => useDesign())
    let accepted: boolean | undefined
    act(() => {
      accepted = hook.result.current.edit((c) => resizeRoomObject(c, id, { h: 1000 }))
    })
    expect(accepted).toBe(false)
    expect(hook.result.current.config).toEqual(initial)
    expect(hook.result.current.canUndo).toBe(false)
    expect(hook.result.current.message).toContain('sığmıyor')
  })
})
