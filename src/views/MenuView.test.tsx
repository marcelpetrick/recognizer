import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { languages } from '../domain/types'
import { translations } from '../i18n'
import { MenuView } from './MenuView'

function renderMenu(changes: Partial<ComponentProps<typeof MenuView>> = {}) {
  const onUpdatePreferences = vi.fn()
  render(
    <MenuView
      t={translations.en}
      language="en"
      playerName=""
      challengeSize={10}
      onUpdatePreferences={onUpdatePreferences}
      onStartGame={vi.fn()}
      onShowHelp={vi.fn()}
      onShowRankings={vi.fn()}
      onShowSettings={vi.fn()}
      onShowAbout={vi.fn()}
      {...changes}
    />,
  )
  return onUpdatePreferences
}

/** Expects one button to be announced and styled as chosen, and no other. */
function expectChosen(buttons: HTMLElement[], text: string, style: string) {
  expect(buttons).toHaveLength(3)
  for (const button of buttons) {
    const chosen = button.textContent === text
    expect(button).toHaveAttribute('aria-pressed', String(chosen))
    expect(button).toHaveClass(chosen ? `${style} is-active` : style, {
      exact: true,
    })
  }
  expect(buttons.map((button) => button.textContent)).toContain(text)
}

describe('MenuView', () => {
  it.each(languages)('shows its texts and marks the language in %s', (code) => {
    const t = translations[code]
    renderMenu({ t, language: code })

    const picker = screen.getByRole('group', { name: t.languagePickerLabel })
    expectChosen(
      within(picker).getAllByRole('button'),
      code.toUpperCase(),
      'language-button',
    )
    expect(screen.getByText(t.tagline)).toBeInTheDocument()
    expect(screen.getByLabelText(new RegExp(t.yourNameLabel))).toHaveAttribute(
      'placeholder',
      t.namePlaceholder,
    )
    const actions = screen.getByRole('navigation', { name: t.menuActionsLabel })
    expect(
      within(actions)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([t.howToPlay, t.rankings, t.settings, t.about])
  })

  it.each([10, 20, 50] as const)('marks only the %i-card tier', (size) => {
    const t = translations.en
    renderMenu({ challengeSize: size })

    const tiers = screen.getByRole('group', { name: t.chooseChallenge })
    expectChosen(
      within(tiers).getAllByRole('button'),
      `${size} cards`,
      'tier-button',
    )
  })

  it('reports a changed language, name and tier', () => {
    const onUpdatePreferences = renderMenu()

    fireEvent.click(screen.getByRole('button', { name: 'HR' }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mia' } })
    fireEvent.click(screen.getByRole('button', { name: '50 cards' }))

    expect(onUpdatePreferences.mock.calls).toEqual([
      [{ language: 'hr' }],
      [{ playerName: 'Mia' }],
      [{ challengeSize: 50 }],
    ])
  })
})
