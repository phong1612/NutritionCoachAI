import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GUEST_AI_LIMITS } from '../../shared/guestAiLimits.js'
import { reserveGuestAiRequest } from './guestAiRateLimit'

describe('guest AI rate limits', () => {
    const dayStart = Date.UTC(2026, 11, 16)

    beforeEach(() => {
        localStorage.clear()
        vi.useFakeTimers()
        vi.setSystemTime(dayStart)
    })

    it('allows five requests per minute and resets at the next minute', () => {
        for (let request = 0; request < GUEST_AI_LIMITS.perMinute; request += 1) {
            reserveGuestAiRequest()
        }

        expect(() => reserveGuestAiRequest()).toThrow(/5 requests per minute/)

        vi.setSystemTime(dayStart + 60_000)
        expect(() => reserveGuestAiRequest()).not.toThrow()
    })

    it('caps at fifteen requests per UTC day across minutes', () => {
        for (let request = 0; request < GUEST_AI_LIMITS.perDay; request += 1) {
            vi.setSystemTime(dayStart + Math.floor(request / GUEST_AI_LIMITS.perMinute) * 60_000)
            reserveGuestAiRequest()
        }

        vi.setSystemTime(dayStart + 3 * 60_000)
        expect(() => reserveGuestAiRequest()).toThrow(/15 AI requests/)

        vi.setSystemTime(dayStart + 24 * 60 * 60_000)
        expect(() => reserveGuestAiRequest()).not.toThrow()
    })
})
