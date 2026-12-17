<div align="center">

# CineForge Studio

### From screenplay pages to a production-ready plan.

An AI-assisted pre-production workspace for scene breakdowns, original fictional character bibles, location planning, shot lists, and continuity review.

[Open the repository](https://github.com/broyadav780-netizen/cineforge-studio) · [Run the browser demo](https://broyadav780-netizen.github.io/cineforge-studio/) · [Run locally](#quick-start) · [Deploy the full service](#deploy-a-live-instance) · [Architecture](docs/ARCHITECTURE.md)

**Test on a phone or laptop:** [Open the live browser demo](https://broyadav780-netizen.github.io/cineforge-studio/). The static demo needs no account and keeps screenplay text in the browser.

![CI](https://github.com/broyadav780-netizen/cineforge-studio/actions/workflows/ci.yml/badge.svg) ![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-43853d?logo=node.js&logoColor=white) ![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

</div>

---

## Product overview

**Live demo:** [broyadav780-netizen.github.io/cineforge-studio](https://broyadav780-netizen.github.io/cineforge-studio/). The GitHub Pages demo uses the structured planner entirely in your browser; screenplay text is not sent to a backend. The full Node service and optional server-configured AI mode are available when run locally or deployed separately.

CineForge transforms screenplay text into a clear, editable production-planning document. The responsive studio gives the creative team four focused views: scene coverage, cast bibles, location planning, and continuity review. The result can be exported as Markdown for a production hand-off.

### What it does

- Parses common screenplay headings and uppercase character cues into ordered scenes and roles.
- Labels the browser planner as heuristic and the provider-backed path as AI-assisted; provenance follows the mode actually used.
- Offers an opt-in, removable browser draft for the title, inputs, notes, and screenplay text.
- Creates original synthetic cast references with a fixed face, body, voice, and wardrobe lock per character.
- Builds a per-scene plan with action, mood, lens, angle, movement, performance direction, sound notes, and a visual-generation prompt.
- Suggests location matches and surfaces permit, sound, crowd, weather, and continuity checks for human verification.
- Refuses requests to imitate or deepfake real people.
- Runs in local structured mode without credentials; optionally enriches plans through a server-configured OpenAI API key.
- Marks plans as AI-generated and clearly states that text output is not a C2PA-signed media asset.

## Quick start

**Requirements:** Node.js 20 or newer. No package installation is needed.

```bash
git clone https://github.com/broyadav780-netizen/cineforge-studio.git
cd cineforge-studio
npm test
npm run check
npm start
```

Open <http://localhost:3000>, load the sample, and select **Build production plan**. Use the Scenes, Cast, Locations, and Continuity tabs, then export the plan.

## PostgreSQL saved plans

PostgreSQL support is optional. The app runs without a database; with `DATABASE_URL` configured, it creates the `cineforge_plans` table on startup. Users can save, browse, load, and delete plans from the studio. Only the generated plan is stored, not the original screenplay form field; generated plan content can still include excerpts derived from the screenplay. Treat the database accordingly and use a private database for sensitive projects.

Start a local PostgreSQL instance with Docker:

```bash
docker compose up -d db
npm ci
```

In PowerShell, set the local connection and generate a private access key (keep the key out of Git):

```powershell
$env:DATABASE_URL = "postgresql://cineforge:cineforge@localhost:5432/cineforge"
$env:CINEFORGE_ACCESS_KEY = (node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")
npm start
```

The access key protects all saved-plan endpoints. Enter it in the **Database access key** field in CineForge. For a hosted deployment, configure `DATABASE_URL` and a random `CINEFORGE_ACCESS_KEY` of at least 32 characters as server-side environment secrets. The Pages demo remains browser-only and does not connect to this database.

## AI-assisted mode

Without a key, CineForge uses its local structured planner. To enable richer scene-specific writing and location candidates, set `OPENAI_API_KEY` in the server environment. Optionally set `OPENAI_MODEL` (default: `gpt-4.1-mini`). The key is never included in browser code.

```powershell
$env:OPENAI_API_KEY = "your-server-side-key"
$env:OPENAI_MODEL = "gpt-4.1-mini"
npm start
```

The UI identifies AI-assisted mode and discloses that the screenplay is sent to the configured provider. Provider errors are shown instead of silently changing planner modes.

## Deploy a live instance

Use the Render Blueprint included in [`render.yaml`](render.yaml) for the full Node service:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/broyadav780-netizen/cineforge-studio)

The blueprint runs the Node service, checks `/api/health`, creates a PostgreSQL database, generates a private `CINEFORGE_ACCESS_KEY`, and connects `DATABASE_URL` to the app. The database is on Render's free plan for preview use; free Postgres expires after 30 days and is not suitable for long-term or production data. Choose a persistent paid database plan in Render if you need durable records. Add `OPENAI_API_KEY` as a server-side secret in the hosting dashboard only if you want AI-assisted generation. The hosted instance will be public; do not use it with confidential scripts unless you have reviewed access and privacy controls. GitHub Pages provides the browser-only demo and does not require this service.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Readiness, planner mode, and service version |
| `POST` | `/api/plan` | Validate input and build the production plan |

Example request:

```json
{
  "title": "The Return",
  "genre": "Drama",
  "budget": "Microbudget",
  "script": "INT. CAFE - NIGHT\\nRain taps against the window.\\n\\nMAYA\\nYou came back."
}
```

The plan response includes `scenes`, `characters`, `locations`, `consistency`, and `provenance`. Validation errors use a 4xx status; unsafe real-person imitation requests return `422`.

## Architecture

```mermaid
flowchart LR
  Browser[Responsive studio UI] -->|POST /api/plan| API[Node HTTP API]
  Browser -->|Key-protected save and load| API
  API --> Validate[Input validation and safety gate]
  Validate --> Parser[Screenplay parser]
  Parser --> Planner[Structured plan]
  Planner -->|Optional server key| LLM[OpenAI API]
  Planner --> Render[Scenes, cast, locations, continuity]
  LLM --> Render
  Render --> Browser
  API -->|Optional, generated plans only| DB[(PostgreSQL)]
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for trust boundaries, data flow, and extension points.

## Project layout

```text
public/          Responsive browser application
src/planner.mjs  Validation, parsing, structured planner, optional AI enrichment
src/plan-store.mjs PostgreSQL persistence adapter
server.mjs       HTTP API, static assets, headers, and request limits
tests/           Node built-in test suite
docs/            Architecture and operating notes
.github/         CI workflow
render.yaml      Render Blueprint
```

## Engineering notes

- No database is configured; submitted screenplay data is processed per request and is not saved by the app. Device drafts are saved only after the user opts in and can be removed by turning the option off.
- The API applies an in-memory per-IP request limit and security headers. For a high-traffic or sensitive deployment, add durable rate limiting, authentication, and a reviewed data-retention policy.
- The default planner uses transparent heuristic breakdowns. It does not claim that inferred personality, relationships, locations, or production logistics are verified facts.
- A valid C2PA credential can only be attached to rendered media by the media-generation pipeline; CineForge produces planning text and does not claim signed provenance.
- Location candidates, permits, property releases, crowd levels, and sound conditions must be verified by the production team.

## Quality checks

```bash
npm test
npm run check
```

GitHub Actions runs `npm test` and syntax checks on every push and pull request. The Pages workflow also builds and deploys the browser demo.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. For vulnerability reports, follow [SECURITY.md](SECURITY.md). Please do not include private screenplays, API keys, or personal data in issues.

## License

MIT. See [LICENSE](LICENSE).




