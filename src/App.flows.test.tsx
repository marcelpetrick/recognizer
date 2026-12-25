import { fireEvent, render, screen } from '@testing-library/react'
import { act } from 'react'
import { App } from './App'
import { playFeedbackTone } from './feedback'
import {
  defaultGameData,
  defaultPreferences,
  storageKey,
  type StoredGameData,
} from './domain/storage'
import type { Preferences } from './domain/types'

vi.mock('./feedback', () => ({ playFeedbackTone: vi.fn() }))

function cardButtons(label: string) {
  return Array.from(
    screen.getByLabelText(label).querySelectorAll<HTMLButtonElement>('button'),
  )
}

/** The button on the current card that the next card shares, and one it does not. */
function picks() {
  const next = new Set(
    cardButtons('Next card').map((b) => b.getAttribute('aria-label')),
  )
  const current = cardButtons('Your current card')
  return {
    match: current.find((b) => next.has(b.getAttribute('aria-label')))!,
    wrong: current.find((b) => !next.has(b.getAttribute('aria-label')))!,
  }
}

// By text: a role query over the whole screen is many times slower.
const startButton = () => screen.getByText('Start timed challenge')

/** Only the menu can start a challenge; other screens share its heading. */
function expectMenu() {
  expect(startButton()).toBeInTheDocument()
}

function startGame() {
  const view = render(<App />)
  fireEvent.click(startButton())
  return view
}

const storedData = () => JSON.parse(window.localStorage.getItem(storageKey)!)

function storeData(changes: Partial<StoredGameData>) {
  window.localStorage.setItem(
    storageKey,
    JSON.stringify({ ...defaultGameData(), ...changes }),
  )
}

function storePreferences(changes: Partial<Preferences>) {
  storeData({ preferences: { ...defaultPreferences, ...changes } })
}

function playToEnd() {
  for (let decision = 0; decision < 9; decision += 1) {
    fireEvent.click(picks().match)
    act(() => vi.advanceTimersByTime(240))
  }
}

beforeEach(() => {
  vi.mocked(playFeedbackTone).mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('App flows', () => {
  it('changes settings, keeps them, and clears data only after confirmation', () => {
    const confirm = vi.spyOn(window, 'confirm')
    render(<App />)
    fireEvent.change(screen.getByPlaceholderText(/.+/), {
      target: { value: 'Mia' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByLabelText('Enable feedback sounds'))
    expect(document.documentElement.dataset.motion).toBe('full')
    fireEvent.click(screen.getByLabelText('Reduce animations'))
    expect(document.documentElement.dataset.motion).toBe('reduced')
    const stored = JSON.parse(window.localStorage.getItem(storageKey)!)
    expect(stored.preferences).toMatchObject({
      playerName: 'Mia',
      soundEnabled: true,
      reducedMotion: true,
    })

    confirm.mockReturnValueOnce(false)
    fireEvent.click(
      screen.getByRole('button', { name: 'Clear local game data' }),
    )
    expect(screen.getByLabelText('Reduce animations')).toBeChecked()

    confirm.mockReturnValueOnce(true)
    fireEvent.click(
      screen.getByRole('button', { name: 'Clear local game data' }),
    )
    expect(screen.getByLabelText('Reduce animations')).not.toBeChecked()
    expect(window.localStorage.getItem(storageKey)).toBeNull()

    // The next change is saved again, on top of the cleared defaults.
    fireEvent.click(screen.getByLabelText('Enable feedback sounds'))
    expect(storedData().preferences).toMatchObject({
      playerName: '',
      soundEnabled: true,
      reducedMotion: false,
    })

    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }))
    expect(
      screen.getByRole('heading', { name: 'Recognizer' }),
    ).toBeInTheDocument()
  })

  it('shows empty ranking slots and returns to the menu', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Rankings' }))
    expect(
      screen.getByRole('heading', { name: '10-card best times' }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }))
    expect(
      screen.getByRole('heading', { name: 'Recognizer' }),
    ).toBeInTheDocument()
  })

  it('plays a matching tone for each pick with sound on', () => {
    storePreferences({ soundEnabled: true })
    startGame()

    fireEvent.click(picks().wrong)
    expect(vi.mocked(playFeedbackTone).mock.calls).toEqual([['incorrect']])
    fireEvent.click(picks().match)
    expect(vi.mocked(playFeedbackTone).mock.calls).toEqual([
      ['incorrect'],
      ['correct'],
    ])
  })

  it('stays silent for every pick with sound off', () => {
    startGame()
    fireEvent.click(picks().wrong)
    fireEvent.click(picks().match)
    expect(playFeedbackTone).not.toHaveBeenCalled()
  })

  it('warns after a wrong pick until the right one is found', () => {
    startGame()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    fireEvent.click(picks().wrong)
    expect(screen.getByRole('status')).toHaveTextContent(
      /not the shared symbol/i,
    )
    fireEvent.click(picks().match)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('highlights the found symbol on both cards while they change', () => {
    vi.useFakeTimers()
    startGame()
    const { match } = picks()
    const name = match.getAttribute('aria-label')
    const highlighted = () =>
      ['Your current card', 'Next card'].map((label) =>
        cardButtons(label)
          .filter((button) => button.classList.contains('is-selected'))
          .map((button) => button.getAttribute('aria-label')),
      )

    expect(highlighted()).toEqual([[], []])
    fireEvent.click(match)
    expect(highlighted()).toEqual([[name], [name]])
    act(() => vi.advanceTimersByTime(240))
    expect(highlighted()).toEqual([[], []])
  })

  it('keeps the clock running through wrong picks and card changes', () => {
    vi.useFakeTimers()
    startGame()
    const clock = screen.getByLabelText('Elapsed time')
    expect(clock).toHaveTextContent('00:00')

    act(() => vi.advanceTimersByTime(3_000))
    expect(clock).toHaveTextContent('00:03')
    fireEvent.click(picks().wrong)
    act(() => vi.advanceTimersByTime(3_000))
    expect(clock).toHaveTextContent('00:06')
    fireEvent.click(picks().match)
    act(() => vi.advanceTimersByTime(60_000))
    expect(clock).toHaveTextContent('01:06')
  })

  it('shows and stores the exact time of the finished run', () => {
    vi.useFakeTimers()
    storePreferences({ playerName: ' Mia ' })
    startGame()
    act(() => vi.advanceTimersByTime(1_010))
    playToEnd()

    // 1010 ms of thinking plus the eight card changes of 240 ms between the
    // nine picks. The one after the final pick does not count.
    expect(screen.getByLabelText('Final time')).toHaveTextContent('00:02.93')
    expect(screen.getByText('New personal best!')).toBeInTheDocument()
    expect(screen.getByText('Rank #1 in this tier')).toBeInTheDocument()
    expect(storedData().rankings[10]).toMatchObject([
      { playerName: 'Mia', elapsedMs: 2_930, challengeSize: 10 },
    ])

    fireEvent.click(screen.getByRole('button', { name: 'View rankings' }))
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('00:02.93')
    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }))
    expectMenu()
  })

  it('returns from the results to the menu, ready for a new game', () => {
    vi.useFakeTimers()
    startGame()
    playToEnd()
    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }))
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(startButton())
    expect(screen.getByText('0 of 9 matches')).toBeInTheDocument()
  })

  it('ranks a slower run below an earlier one and plays again from the start', () => {
    vi.useFakeTimers()
    const earlier = {
      id: 'earlier',
      playerName: '',
      challengeSize: 10,
      elapsedMs: 1_000,
      completedAt: 1,
      insertionOrder: 0,
    } as const
    storeData({
      rankings: { 10: [earlier], 20: [], 50: [] },
      nextInsertionOrder: 1,
    })
    startGame()
    playToEnd()

    expect(vi.getTimerCount()).toBe(0)
    expect(screen.queryByText('New personal best!')).not.toBeInTheDocument()
    expect(screen.getByText('Rank #2 in this tier')).toBeInTheDocument()
    const { rankings, nextInsertionOrder } = storedData()
    expect(rankings[10]).toMatchObject([
      earlier,
      { elapsedMs: 1_920, insertionOrder: 1 },
    ])
    expect(nextInsertionOrder).toBe(2)

    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByText('0 of 9 matches')).toBeInTheDocument()
    expect(screen.getByLabelText('Elapsed time')).toHaveTextContent('00:00')
    fireEvent.click(picks().match)
    act(() => vi.advanceTimersByTime(1_000))
    expect(screen.getByText('1 of 9 matches')).toBeInTheDocument()
    expect(screen.getByLabelText('Elapsed time')).toHaveTextContent('00:01')
  })

  it('leaves no timer running outside a game', () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(startButton())
    expect(vi.getTimerCount()).toBe(1)
    fireEvent.click(picks().match)
    expect(vi.getTimerCount()).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: /leave game/i }))
    expectMenu()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('arranges the same cards differently in another game', () => {
    const random = vi.spyOn(Math, 'random')
    const arrangement = (value: number) => {
      random.mockReturnValue(value)
      const { unmount } = startGame()
      const buttons = cardButtons('Your current card')
      const names = buttons.map((b) => b.getAttribute('aria-label')).sort()
      const positions = buttons.map((b) => b.style.cssText)
      unmount()
      return { names, positions }
    }
    // Close enough to deal the same cards, but not the same layout seed.
    const first = arrangement(0.501)
    const second = arrangement(0.502)

    expect(second.names).toEqual(first.names)
    expect(second.positions).not.toEqual(first.positions)
  })

  it('ignores clicks while a card change is in progress', () => {
    vi.useFakeTimers()
    render(<App />)
    fireEvent.click(
      screen.getByRole('button', { name: /start timed challenge/i }),
    )
    const { match } = picks()
    fireEvent.click(match)
    fireEvent.click(match)
    act(() => vi.advanceTimersByTime(240))
    expect(screen.getByText('1 of 9 matches')).toBeInTheDocument()
  })

  it('a wrong pick without sound only warns; leaving can be cancelled', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    render(<App />)
    fireEvent.click(
      screen.getByRole('button', { name: /start timed challenge/i }),
    )
    fireEvent.click(picks().wrong)
    expect(playFeedbackTone).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /leave game/i }))
    expect(screen.getByLabelText('Your current card')).toBeInTheDocument()
    confirm.mockReturnValueOnce(true)
    fireEvent.click(screen.getByRole('button', { name: /leave game/i }))
    expect(
      screen.getByRole('heading', { name: 'Recognizer' }),
    ).toBeInTheDocument()
  })

  it('clears the clock and a pending card change when the app unmounts', () => {
    vi.useFakeTimers()
    const { unmount } = startGame()
    fireEvent.click(picks().match)
    expect(vi.getTimerCount()).toBe(2)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('starting with damaged stored data', () => {
  const entry = {
    id: 'a',
    playerName: 'Mia',
    challengeSize: 10,
    elapsedMs: 4200,
    completedAt: 1000,
    insertionOrder: 0,
  }

  it('keeps the rankings when one setting is invalid', () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        version: 2,
        preferences: { playerName: 'Mia', soundEnabled: 'yes' },
        rankings: { 10: [entry], 20: [], 50: [] },
        nextInsertionOrder: 1,
      }),
    )
    render(<App />)

    const stored = JSON.parse(window.localStorage.getItem(storageKey)!)
    expect(stored.rankings[10]).toEqual([entry])
    expect(stored.preferences).toMatchObject({
      playerName: 'Mia',
      soundEnabled: false,
    })
  })

  it('keeps a copy of data it cannot interpret', () => {
    const newer = JSON.stringify({ version: 3, rankings: { 10: [entry] } })
    window.localStorage.setItem(storageKey, newer)
    render(<App />)

    expect(Object.values({ ...window.localStorage })).toContain(newer)
  })
})

describe('when the browser blocks site data', () => {
  it('starts, changes settings and clears data without storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Access is denied', 'SecurityError')
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App />)
    expectMenu()

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByLabelText('Reduce animations'))
    expect(screen.getByLabelText('Reduce animations')).toBeChecked()

    fireEvent.click(
      screen.getByRole('button', { name: 'Clear local game data' }),
    )
    expect(screen.getByLabelText('Reduce animations')).not.toBeChecked()
  })
})
