import { render, screen, within } from '@testing-library/react'
import { createChallenge, createSeededRandom } from '../domain/challenge'
import { createGameRun, type GameRun } from '../domain/game'
import { languages } from '../domain/types'
import { translations, type Translations } from '../i18n'
import { GameView } from './GameView'

const active = createGameRun(createChallenge(10, createSeededRandom(1)), 1)

function renderGame(run: GameRun, t: Translations = translations.en) {
  render(
    <GameView
      t={t}
      run={run}
      completed={4}
      decisionCount={9}
      elapsedMs={63_456}
      warning={t.warningNotShared}
      onSelect={vi.fn()}
      onLeaveGame={vi.fn()}
    />,
  )
  return [t.currentCard, t.nextCard].map((label) =>
    within(screen.getByLabelText(label)).getAllByRole<HTMLButtonElement>(
      'button',
    ),
  )
}

describe('GameView', () => {
  it.each(languages)('shows progress, time, hints and cards in %s', (code) => {
    const t = translations[code]
    renderGame(active, t)

    expect(screen.getByText(t.matchesProgress(4, 9))).toBeInTheDocument()
    expect(screen.getByLabelText(t.elapsedTime)).toHaveTextContent(/^01:03$/)
    expect(screen.getByText(t.gameInstruction)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(t.warningNotShared)
    expect(screen.getByLabelText(t.matchingCards)).toBeInTheDocument()
  })

  it.each([
    ['accepts picks on both cards while a pair is open', 'active', false],
    ['blocks both cards while they change', 'transitioning', true],
  ] as const)('%s', (_name, phase, blocked) => {
    const cards = renderGame({ ...active, phase })

    for (const buttons of cards) {
      expect(buttons.map((button) => button.disabled)).toEqual(
        Array(8).fill(blocked),
      )
    }
  })
})
