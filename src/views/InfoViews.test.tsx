import { render, screen } from '@testing-library/react'
import { languages } from '../domain/types'
import { translations } from '../i18n'
import { AboutView } from './AboutView'
import { HelpView } from './HelpView'

describe('HelpView', () => {
  it.each(languages)('lists all steps and the clock note in %s', (code) => {
    const t = translations[code]
    render(<HelpView t={t} onBack={vi.fn()} />)

    expect(screen.getByRole('heading')).toHaveTextContent(t.helpTitle)
    expect(
      screen.getAllByRole('listitem').map((step) => step.textContent),
    ).toEqual(t.helpSteps)
    expect(screen.getByText(t.helpNote)).toBeInTheDocument()
  })
})

describe('AboutView', () => {
  it.each(languages)('names author, license and version in %s', (code) => {
    const t = translations[code]
    render(<AboutView t={t} onBack={vi.fn()} />)

    expect(
      screen.getAllByRole('term').map((label) => label.textContent),
    ).toEqual([t.aboutAuthorLabel, t.aboutLicenseLabel, t.aboutVersionLabel])
    const [author, license, version] = screen.getAllByRole('definition')
    expect(author.textContent).toBe('Marcel Petrick mail@marcelpetrick.it')
    expect(license).toHaveTextContent('GPL-3.0-or-later')
    expect(version).toHaveTextContent(/^v\d+\.\d+\.\d+$/)
    expect(screen.getByText(t.aboutLicenseNote)).toBeInTheDocument()
  })
})
