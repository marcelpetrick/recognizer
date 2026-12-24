import { fireEvent, render, screen } from '@testing-library/react'
import { act } from 'react'
import { App } from './App'
import { playFeedbackTone } from './feedback'
import { storageKey } from './domain/storage'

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

function playToEnd() {
  for (let decision = 0; decision < 9; decision += 1) {
    fireEvent.click(picks().match)
    act(() => vi.advanceTimersByTime(240))
  }
}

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

  it('plays tones with sound on, warns on a wrong pick, and offers the result actions', () => {
    vi.useFakeTimers()
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByLabelText('Enable feedback sounds'))
    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }))
    fireEvent.click(
      screen.getByRole('button', { name: /start timed challenge/i }),
    )

    fireEvent.click(picks().wrong)
    expect(playFeedbackTone).toHaveBeenCalledWith('incorrect')
    expect(screen.getByText(/not the shared symbol/i)).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(300))

    playToEnd()
    expect(playFeedbackTone).toHaveBeenCalledWith('correct')
    expect(screen.getByText(/challenge complete/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'View rankings' }))
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('1')
    fireEvent.click(screen.getByRole('button', { name: /back to menu/i }))

    fireEvent.click(
      screen.getByRole('button', { name: /start timed challenge/i }),
    )
    playToEnd()
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByLabelText('Your current card')).toBeInTheDocument()
    playToEnd()
    fireEvent.click(screen.getByRole('button', { name: 'Main menu' }))
    expect(
      screen.getByRole('heading', { name: 'Recognizer' }),
    ).toBeInTheDocument()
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

  it('clears a pending card change when the app unmounts', () => {
    vi.useFakeTimers()
    const clear = vi.spyOn(window, 'clearTimeout')
    const { unmount } = render(<App />)
    fireEvent.click(
      screen.getByRole('button', { name: /start timed challenge/i }),
    )
    fireEvent.click(picks().match)
    unmount()
    expect(clear).toHaveBeenCalled()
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
