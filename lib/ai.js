import process from 'node:process'
import OpenAI from 'openai'

const providers = [
    process.env.GROQ_API_KEY && {
        client: new OpenAI({
            apiKey: process.env.GROQ_API_KEY,
            baseURL: 'https://api.groq.com/openai/v1',
            maxRetries: 0,
        }),
        model: 'openai/gpt-oss-20b',
        extra: { reasoning_effort: 'low' },
    },
    process.env.GEMINI_API_KEY && {
        client: new OpenAI({
            apiKey: process.env.GEMINI_API_KEY,
            baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
            maxRetries: 0,
        }),
        model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        extra: {},
    },
].filter(Boolean)

export async function chat(messages) {
    if (providers.length === 0) {
        throw new Error('No AI provider configured. Set GROQ_API_KEY or GEMINI_API_KEY.')
    }

    let lastError
    for (const provider of providers) {
        try {
            const result = await provider.client.chat.completions.create({
                model: provider.model,
                messages,
                max_tokens: 1024,
                ...provider.extra,
            })
            return result.choices[0].message.content
        } catch (error) {
            lastError = error
            const status = error?.status
            if (status !== undefined && ![402, 429].includes(status) && status < 500) {
                throw error
            }
        }
    }

    throw lastError
}
