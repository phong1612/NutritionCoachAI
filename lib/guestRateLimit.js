import { createHmac } from 'node:crypto'
import process from 'node:process'
import { createClient } from '@supabase/supabase-js'
import { GUEST_AI_LIMITS } from '../shared/guestAiLimits.js'

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
let supabase

function getSupabaseClient() {
    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Guest rate limiting is not configured on the server.')
    }

    if (!supabase) {
        supabase = createClient(supabaseUrl, serviceRoleKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false,
                detectSessionInUrl: false,
            },
        })
    }

    return supabase
}

function getHeader(value) {
    return Array.isArray(value) ? value[0] : value
}

function getClientIp(req) {
    const realIp = getHeader(req.headers['x-real-ip'])
    const forwardedFor = getHeader(req.headers['x-forwarded-for'])
    const ip = realIp?.trim() || forwardedFor?.split(',')[0]?.trim() || req.socket?.remoteAddress

    if (!ip) {
        throw new Error('Unable to identify guest for rate limiting.')
    }

    return ip
}

export async function enforceGuestRateLimit(req, res) {
    const client = getSupabaseClient()
    const authorization = getHeader(req.headers.authorization)
    const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]

    if (accessToken) {
        const { data, error } = await client.auth.getUser(accessToken)
        if (!error && data.user) {
            return false
        }
    }

    const visitorHash = createHmac('sha256', serviceRoleKey)
        .update(getClientIp(req))
        .digest('hex')

    const { data, error } = await client.rpc('consume_guest_ai_request', {
        p_visitor_hash: visitorHash,
        p_minute_limit: GUEST_AI_LIMITS.perMinute,
        p_daily_limit: GUEST_AI_LIMITS.perDay,
    })

    if (error) {
        console.error('Guest rate-limit check failed:', error)
        throw new Error('Guest rate limiting is currently unavailable.')
    }

    const result = Array.isArray(data) ? data[0] : null
    if (!result || typeof result.allowed !== 'boolean') {
        throw new Error('Guest rate limiting returned an invalid response.')
    }

    if (result.allowed) {
        return false
    }

    const retryAfterSeconds = Math.max(1, Number(result.retry_after_seconds) || 1)
    res.setHeader('Retry-After', String(retryAfterSeconds))
    res.status(429).json({
        code: 'GUEST_RATE_LIMITED',
        error: result.reason === 'day'
            ? `Guest daily limit reached (${GUEST_AI_LIMITS.perDay} AI requests). Sign in or try again after the daily reset.`
            : `Guest limit reached (${GUEST_AI_LIMITS.perMinute} requests per minute). Try again shortly.`,
        retryAfterSeconds,
    })
    return true
}
