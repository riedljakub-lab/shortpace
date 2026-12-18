import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { LEGAL } from '../../config/legal'
import { VOICE } from '../../config/voice'
import { PrivacyPage } from './PrivacyPage'
import { TermsPage } from './TermsPage'

const show = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('privacy notice', () => {
  it('names who is responsible and how to reach them', () => {
    show(<PrivacyPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy notice' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: LEGAL.contactEmail })[0]).toHaveAttribute(
      'href',
      `mailto:${LEGAL.contactEmail}`,
    )
  })

  it('has a real controller and contact, not a placeholder', () => {
    expect(LEGAL.controller).not.toMatch(/[[\]]/)
    expect(LEGAL.contactEmail).toMatch(/^[^\s@[\]]+@[^\s@]+\.[a-z]{2,}$/)
  })

  it('covers the points a person must be told', () => {
    show(<PrivacyPage />)
    for (const name of [
      'Who is responsible',
      'What we keep when you have an account',
      'Why, and the legal basis',
      'Who can see it',
      'Where it is kept',
      'How long',
      'Your rights',
      'Age',
      'Accessibility',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    }
  })

  it('promises no heart rate or health data in accounts, and does not lean on health-data consent', () => {
    show(<PrivacyPage />)
    expect(screen.getByText(/We do not collect health data/)).toBeInTheDocument()
    expect(screen.queryByText(/Article 9/)).not.toBeInTheDocument()
    expect(screen.getByText(/Article 6\(1\)\(b\)/)).toBeInTheDocument()
  })

  it('says the voice time from the same setting the app uses', () => {
    show(<PrivacyPage />)
    expect(screen.getAllByText(new RegExp(`${VOICE.keepDays} days`)).length).toBeGreaterThan(0)
  })
})

describe('terms', () => {
  it('says it is not medical advice and links to the privacy notice', () => {
    show(<TermsPage />)
    expect(screen.getByRole('heading', { name: /not medical advice/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', '/privacy')
  })
})
