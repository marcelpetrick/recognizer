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
  private listeners: { name: string; listener: () => void }[] = []
  addEventListener(name: string, listener: () => void) {
    this.listeners.push({ name, listener })
  }
  end() {
    for (const { name, listener } of this.listeners) {
      if (name === 'ended') listener()
    }
  }
}

class FakeGain extends FakeNode {
  gain = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }
}

const created: FakeAudioContext[] = []
const oscillators: FakeOscillator[] = []
const gains: FakeGain[] = []

class FakeAudioContext {
  state = 'suspended'
  currentTime = 5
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
    const gain = new FakeGain()
    gains.push(gain)
    return gain
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  created.length = 0
  oscillators.length = 0
  gains.length = 0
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
    expect(gains[0].disconnect).not.toHaveBeenCalled()
    oscillators[0].end()
    expect(oscillators[0].disconnect).toHaveBeenCalled()
    expect(gains[0].disconnect).toHaveBeenCalled()
    expect(gains[1].disconnect).not.toHaveBeenCalled()
  })

  it('sends a quiet tone that fades out within 120 ms to the speakers', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const { playFeedbackTone } = await import('./feedback')
    playFeedbackTone('correct')

    const [oscillator] = oscillators
    const [{ gain, connect }] = gains
    expect(oscillator.connect).toHaveBeenCalledWith(gains[0])
    expect(connect).toHaveBeenCalledWith(created[0].destination)
    expect(gain.setValueAtTime).toHaveBeenCalledWith(0.035, 5)
    expect(gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(0.001, 5.12)
    expect(oscillator.start).toHaveBeenCalledTimes(1)
    expect(oscillator.stop).toHaveBeenCalledWith(5.12)
  })

  it('stays silent when audio is not available', async () => {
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
