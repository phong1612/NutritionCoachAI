# React + Vite

## AI API

The chat and recipe endpoints use Groq (`openai/gpt-oss-20b`) as the primary
provider and fall back to Gemini Flash-Lite when Groq is rate-limited,
out of quota, or unavailable. Configure `GROQ_API_KEY` and `GEMINI_API_KEY`
in the Vercel project environment variables. `GEMINI_MODEL` can optionally
override the fallback model.

For local development, pull the Vercel environment variables into the ignored
`.env.local` file with `npx vercel env pull .env.local`, then start the app with
`npx vercel dev`. Never expose provider keys in client-side code.

Requests may be sent to either provider. Gemini's free tier may retain prompts
for service improvement, so don't submit sensitive personal or health information.

Guest access is limited to 5 AI requests per minute and 15 per UTC day across
chat and recipe generation. The browser provides an early limit notice, and
the API enforces the limits by visitor IP. Apply
[`supabase/migrations/20261216_guest_ai_rate_limits.sql`](./supabase/migrations/20261216_guest_ai_rate_limits.sql)
in the Supabase SQL Editor. Add `SUPABASE_SERVICE_ROLE_KEY` to Vercel as a
server-only environment variable (never prefix it with `VITE_`); the server
also uses `SUPABASE_URL`, or the existing `VITE_SUPABASE_URL`, to connect.
Rate-limit identifiers are HMAC-hashed and stale records are deleted after 30 days.

## React + Vite template notes

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
