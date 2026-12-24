import {
  challengeSizes,
  isChallengeSize,
  isLanguage,
  matchingDecisionCount,
} from './types'

describe('challenge sizes', () => {
  it('only allows the agreed total-card tiers', () => {
    expect(challengeSizes).toEqual([10, 20, 50])
    expect(isChallengeSize(10)).toBe(true)
    expect(isChallengeSize(20)).toBe(true)
    expect(isChallengeSize(50)).toBe(true)
    expect(isChallengeSize(9)).toBe(false)
    expect(isChallengeSize(57)).toBe(false)
  })

  it('derives matching decisions from total cards', () => {
    expect(matchingDecisionCount(10)).toBe(9)
    expect(matchingDecisionCount(20)).toBe(19)
    expect(matchingDecisionCount(50)).toBe(49)
  })
})

describe('languages', () => {
  it.each(['en', 'hr', 'de'])('supports %s', (language) => {
    expect(isLanguage(language)).toBe(true)
  })

  it.each(['fr', 'EN', '', undefined, null, 1])('rejects %j', (value) => {
    expect(isLanguage(value)).toBe(false)
  })
})
