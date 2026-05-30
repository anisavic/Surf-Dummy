# Surf Dummy

Funny, beginner-friendly surf reports powered by Open-Meteo forecast data and an LLM.

## What this includes

- Spike script (`scripts/spike_report.py`) for fetch -> summarize -> LLM output.
- Next.js API endpoint (`GET /api/report?spotId=...`) with in-memory TTL caching.
- Single-page React UI for spot selection and report rendering.
- Preset surf spots with lat/lon + simple local notes.
- Basic legal and product guardrails in docs.

## Tech stack

- Next.js + React + TypeScript
- Tailwind CSS
- Zod validation
- Open-Meteo Marine + Weather APIs
- OpenAI Chat Completions API

## Environment

Copy `.env.example` to `.env.local` in the **project root** (`surf-dummy/.env.local`, next to `package.json`) and set:

- `OPENAI_API_KEY`
- `OPENAI_MODEL` (optional; defaults to `gpt-4.1-mini`)

Use the exact filename `.env.local` (a typo like `.evn.local` will not load).

After editing env vars, restart `npm run dev` so Next.js picks up changes.

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Spike script

The spike script reads `.env` / `.env.local` from the project root (same folder as `package.json`). You do **not** need to `source` the file manually.

```bash
python3 scripts/spike_report.py
```

Or:

```bash
npm run spike
```

This prints:
1) trimmed forecast JSON
2) generated comical report JSON

### Troubleshooting “Missing API key”

- Confirm the file path is `surf-dummy/.env.local` (not only `.env.example`).
- Confirm the line looks like `OPENAI_API_KEY=sk-...` with **no spaces** around `=`.
- Run `npm run dev` from inside `surf-dummy` so Next.js finds `.env.local`.

## Notes

- Forecast units: wave height in feet, wind in knots, wave period in seconds (via Open-Meteo API parameters).
- Forecast values are model-based and not spot-perfect.
- Keep provider/API keys server-side only.
- Re-check weather provider terms before commercial launch.
