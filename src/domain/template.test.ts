import { describe, expect, it } from 'vitest'
import {
  draftToTemplate,
  hasAnyTarget,
  targetsText,
  templateDraft,
  validateTemplate,
  type TemplateDraft,
} from './template'

const draft = (patch: Partial<TemplateDraft> = {}): TemplateDraft => ({
  ...templateDraft(null),
  title: 'Easy 45',
  ...patch,
})

describe('session templates', () => {
  it('needs a name and keeps the note short', () => {
    expect(validateTemplate(draft({ title: '  ' })).title).toBeTruthy()
    expect(validateTemplate(draft({ title: 'x'.repeat(81) })).title).toBeTruthy()
    expect(validateTemplate(draft({ detail: 'x'.repeat(1001) })).detail).toBeTruthy()
    expect(validateTemplate(draft())).toEqual({})
  })

  it('checks every target the coach fills in, and accepts empty ones', () => {
    expect(
      validateTemplate(draft({ km: '8,5', min: '45', hrMin: '120', hrMax: '140', upM: '300' })),
    ).toEqual({})
    expect(validateTemplate(draft({ km: 'far' })).km).toBeTruthy()
    expect(validateTemplate(draft({ min: '0' })).min).toBeTruthy()
    expect(validateTemplate(draft({ hrMin: '20' })).hrMin).toBeTruthy()
    expect(validateTemplate(draft({ hrMax: '251' })).hrMax).toBeTruthy()
    expect(validateTemplate(draft({ upM: '-5' })).upM).toBeTruthy()
  })

  it('wants the heart-rate range low to high', () => {
    expect(validateTemplate(draft({ hrMin: '150', hrMax: '140' })).hrMax).toMatch(/at least/)
    expect(validateTemplate(draft({ hrMin: '140', hrMax: '140' }))).toEqual({})
  })

  it('turns the form into numbers, and drops them for rest and strength', () => {
    expect(
      draftToTemplate(draft({ km: '8,5', min: '45', hrMin: '120', hrMax: '140', upM: '300' })),
    ).toEqual({
      tag: 'zone2',
      title: 'Easy 45',
      detail: '',
      targetKm: 8.5,
      targetMin: 45,
      hrMin: 120,
      hrMax: 140,
      upM: 300,
    })
    const rest = draft({ tag: 'rest', title: 'Rest', km: 'nonsense', hrMin: '10' })
    expect(validateTemplate(rest)).toEqual({})
    expect(draftToTemplate(rest)).toEqual({ tag: 'rest', title: 'Rest', detail: '' })
  })

  it('opens the targets when the template has any', () => {
    expect(hasAnyTarget(draft())).toBe(false)
    expect(
      hasAnyTarget(templateDraft({ id: 't', tag: 'hills', title: 'Hills', detail: '', upM: 300 })),
    ).toBe(true)
  })

  it('says the targets in one short line', () => {
    expect(
      targetsText({ tag: 'zone2', title: 'x', detail: '', targetKm: 8, hrMin: 120, hrMax: 140 }),
    ).toBe('8 km · 120–140 bpm')
    expect(targetsText({ tag: 'hills', title: 'x', detail: '', hrMax: 160, upM: 300 })).toBe(
      'up to 160 bpm · 300 m up',
    )
    expect(targetsText({ tag: 'rest', title: 'x', detail: '' })).toBe('')
  })
})
