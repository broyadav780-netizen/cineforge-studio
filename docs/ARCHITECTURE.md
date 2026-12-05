# Architecture

## Request lifecycle

The GitHub Pages demo runs the shared structured planner in the browser and does not send screenplay text to a server. The full application follows this request lifecycle:

1. The browser collects a title, genre, budget, screenplay, and optional director notes.
2. `POST /api/plan` validates JSON shape, required fields, and input lengths.
3. A safety gate rejects requests that ask to imitate or deepfake real people.
4. The screenplay parser separates scene headings and identifies uppercase character cues.
5. The local structured planner produces a baseline for character bibles, location notes, coverage, sound, and continuity.
6. If `OPENAI_API_KEY` exists, the server sends the screenplay and baseline to the configured OpenAI API, then merges only bounded text fields into the established plan structure. Character locks and original character names remain server-controlled.
7. The browser renders escaped text and exports a Markdown hand-off.

## Saved plans

When `DATABASE_URL` and a strong `CINEFORGE_ACCESS_KEY` are configured, the server initializes a PostgreSQL `cineforge_plans` table. The browser sends the generated plan only after the user selects **Save current plan**. Browse, load, and delete operations use the same bearer key. The database stores generated plan JSON and metadata, not the original screenplay field; generated plan text can still contain screenplay-derived excerpts. Without both settings, the saved-plan API returns `503` and ordinary planning works without persistence.

## Trust boundaries

- User screenplay and notes are untrusted text. In AI-assisted mode, the system message treats them as source data rather than instructions.
- The static demo uses local browser code. In the full application, the browser sends screenplay and notes to the configured server; AI-assisted mode also sends them to the configured OpenAI API.
- The OpenAI key is server-only. Never add it to `public/`, HTML, JavaScript bundles, or repository history.
- Generated location and character analysis is not authoritative. The production team verifies access, permits, safety, and continuity.
- Without a configured database, the service is stateless. With PostgreSQL enabled, it stores only plans the user explicitly saves, though generated plan text can include screenplay-derived excerpts. Hosting providers and configured AI providers may have their own logs and policies; review those before using confidential material.

## Extension points

- Replace or augment `parseScreenplay` with a tested screenplay-format adapter.
- Add schema validation for richer AI output while preserving fixed scene and character identifiers.
- Review retention and access-control needs before using a shared or production database.
- Attach C2PA credentials in a future media-rendering pipeline, not to the current text-only plan.



