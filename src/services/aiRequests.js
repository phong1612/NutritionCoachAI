import { reserveGuestAiRequest } from './guestAiRateLimit'

export async function requestAi(endpoint, body, { isGuest = false, accessToken } = {}) {
    if (isGuest) {
        reserveGuestAiRequest()
    }

    const headers = { 'Content-Type': 'application/json' }
    if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`
    }

    const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
    })
    const data = await response.json()

    if (!response.ok) {
        throw new Error(data.error || `AI request failed (${response.status}).`)
    }

    return data
}
