import { GUEST_AI_LIMITS } from '../../shared/guestAiLimits.js'

const STORAGE_KEY = 'nutrition-coach.guest-ai-usage.v1'
let volatileUsage
let useVolatileStorage = false

function isStorageException(error) {
    return typeof DOMException !== 'undefined' && error instanceof DOMException
}

function readUsage() {
    if (useVolatileStorage) return volatileUsage || {}

    let serialized
    try {
        serialized = window.localStorage.getItem(STORAGE_KEY)
    } catch (error) {
        if (isStorageException(error)) {
            useVolatileStorage = true
            return volatileUsage || {}
        }
        throw error
    }

    if (!serialized) return {}

    let usage
    try {
        usage = JSON.parse(serialized)
    } catch (error) {
        if (error instanceof SyntaxError) {
            throw new Error("Saved guest usage data is invalid. Clear this site's storage to continue.")
        }
        throw error
    }

    if (!usage || typeof usage !== 'object' || Array.isArray(usage)) {
        throw new Error("Saved guest usage data is invalid. Clear this site's storage to continue.")
    }

    return usage
}

function writeUsage(usage) {
    volatileUsage = usage
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(usage))
    } catch (error) {
        if (!isStorageException(error)) throw error
        useVolatileStorage = true
    }
}

export function reserveGuestAiRequest(now = Date.now()) {
    const minuteBucket = Math.floor(now / 60_000)
    const dayBucket = new Date(now).toISOString().slice(0, 10)
    const usage = readUsage()
    const minuteCount = usage.minuteBucket === minuteBucket ? usage.minuteCount : 0
    const dayCount = usage.dayBucket === dayBucket ? usage.dayCount : 0

    if (!Number.isInteger(minuteCount) || !Number.isInteger(dayCount)) {
        throw new Error("Saved guest usage data is invalid. Clear this site's storage to continue.")
    }
    if (minuteCount >= GUEST_AI_LIMITS.perMinute) {
        throw new Error(`Guest limit reached (${GUEST_AI_LIMITS.perMinute} requests per minute). Try again shortly.`)
    }
    if (dayCount >= GUEST_AI_LIMITS.perDay) {
        throw new Error(`Guest daily limit reached (${GUEST_AI_LIMITS.perDay} AI requests). Sign in or try again after the daily reset.`)
    }

    writeUsage({
        minuteBucket,
        minuteCount: minuteCount + 1,
        dayBucket,
        dayCount: dayCount + 1,
    })
}
