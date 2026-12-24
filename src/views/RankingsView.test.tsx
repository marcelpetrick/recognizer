import { render, screen } from '@testing-library/react'
import { languages, type RankingEntry } from '../domain/types'
import { translations } from '../i18n'
import { RankingsView } from './RankingsView'

function entry(id: string, playerName: string, elapsedMs: number) {
  const result: RankingEntry = {
    id,
    playerName,
    elapsedMs,
    challengeSize: 20,
    completedAt: 1,
    insertionOrder: 0,
  }
  return result
}

describe('RankingsView', () => {
  it.each(languages)('lists ten places with names and times in %s', (code) => {
    // React reports list rows without a unique key through console.error.
    const reported = vi.spyOn(console, 'error')
    const t = translations[code]
    render(
      <RankingsView
        t={t}
        challengeSize={20}
        entries={[entry('a', 'Mia', 63_456), entry('b', '', 70_050)]}
        onBack={vi.fn()}
      />,
    )

    expect(screen.getByText(t.localRankings)).toBeInTheDocument()
    expect(screen.getByRole('heading')).toHaveTextContent(/20/)
    const rows = screen
      .getAllByRole('listitem')
      .map((row) => Array.from(row.children, (cell) => cell.textContent))
    expect(rows).toEqual([
      ['1', 'Mia', '01:03.45'],
      ['2', t.defaultPlayerName, '01:10.05'],
      ...[3, 4, 5, 6, 7, 8, 9, 10].map((place) => [String(place), '—', '—']),
    ])
    expect(reported).not.toHaveBeenCalled()
  })
})
