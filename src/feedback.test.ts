import { afterEach, describe, expect, it, vi } from 'vitest'

class FakeNode {
  connect = vi.fn()
  disconnect = vi.fn()
}

class FakeOscillator extends FakeNode {
  type = ''
  frequency = { value: 0 }
  start = vi.fn()
  stop = vi.fn()
  private listeners: (() => void)[] = []
  addEventListener(_name: string, listener: () => void) {
    this.listeners.push(listener)
  }
  end() {
    for (const listener of this.listeners) listener()
  }
}

class FakeGain extends FakeNode {
  gain = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
}

const created: FakeAudioContext[] = []
const oscillators: FakeOscillator[] = []

class FakeAudioContext {
  state = 'suspended'
  currentTime = 0
  destination = {}
  resume = vi.fn(async () => {
    this.state = 'running'
  })
  constructor() {
    created.push(this)
  }
  createOscillator() {
    const oscillator = new FakeOscillator()
    oscillators.push(oscillator)
    return oscillator
  }
  createGain() {
    return new FakeGain()
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('feedback tone', () => {
  it('shares one audio context, resumes it once and releases nodes after each tone', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const { playFeedbackTone } = await import('./feedback')
    playFeedbackTone('correct')
    playFeedbackTone('incorrect')
    expect(created).toHaveLength(1)
    expect(created[0].resume).toHaveBeenCalledTimes(1)
    expect(oscillators.map((o) => [o.type, o.frequency.value])).toEqual([
      ['triangle', 660],
      ['square', 170],
    ])
    oscillators[0].end()
    expect(oscillators[0].disconnect).toHaveBeenCalled()
  })

  it('stays silent when audio is not available', async () => {
    vi.resetModules()
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no audio')
        }
      },
    )
    const { playFeedbackTone } = await import('./feedback')
    expect(() => playFeedbackTone('correct')).not.toThrow()
  })
})
