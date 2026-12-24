import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { languages } from '../domain/types'
import { translations } from '../i18n'
import { ResultsView } from './ResultsView'

const t = translations.en

function renderResults(
  changes: Partial<ComponentProps<typeof ResultsView>> = {},
) {
  const actions = {
    onPlayAgain: vi.fn(),
    onMainMenu: vi.fn(),
    onViewRankings: vi.fn(),
  }
  render(
    <ResultsView
      t={t}
      playerName="Mia"
      challengeSize={20}
      elapsedMs={63_456}
      incorrectSelections={3}
      personalBest={false}
      retained={false}
      {...actions}
      {...changes}
    />,
  )
  return actions
}

describe('ResultsView', () => {
  it.each(languages)('summarizes the finished run in %s', (language) => {
    const table = translations[language]
    renderResults({ t: table, personalBest: true, retained: true, rank: 2 })

    expect(screen.getByText(table.challengeComplete)).toBeInTheDocument()
    expect(screen.getByRole('heading')).toHaveTextContent(/Mia/)
    expect(screen.getByLabelText(table.finalTime)).toHaveTextContent(
      /^01:03\.45$/,
    )
    expect(screen.getByText(table.resultSummary(20, 3))).toBeInTheDocument()
    expect(screen.getByText(table.newPersonalBest)).toBeInTheDocument()
    expect(screen.getByText(/#2/)).toBeInTheDocument()
  })

  it.each(['', '   '])(
    'greets a player named %j by the default name',
    (name) => {
      renderResults({ playerName: name })
      expect(screen.getByRole('heading')).toHaveTextContent(
        'Nice work, Player!',
      )
    },
  )

  it('mentions a personal best only when there is one', () => {
    renderResults({ personalBest: false, retained: true, rank: 4 })
    expect(screen.queryByText(t.newPersonalBest)).not.toBeInTheDocument()
    expect(screen.getByText('Rank #4 in this tier')).toBeInTheDocument()
  })

  it.each([
    ['did not make the list', false, undefined],
    ['is no longer on the list', false, 4],
    ['has no known rank', true, undefined],
  ])('shows no rank when the result %s', (_name, retained, rank) => {
    renderResults({ personalBest: true, retained, rank })
    expect(screen.getByText(t.newPersonalBest)).toBeInTheDocument()
    expect(screen.queryByText(/^rank/i)).not.toBeInTheDocument()
  })

  it('offers each follow-up action on its own button', () => {
    const actions = renderResults()

    fireEvent.click(screen.getByRole('button', { name: t.playAgain }))
    expect(actions.onPlayAgain).toHaveBeenCalledTimes(1)
    expect(actions.onMainMenu).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: t.mainMenu }))
    expect(actions.onMainMenu).toHaveBeenCalledTimes(1)
    expect(actions.onViewRankings).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: t.viewRankings }))
    expect(actions.onViewRankings).toHaveBeenCalledTimes(1)
  })
})
