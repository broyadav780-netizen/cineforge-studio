# CineForge Studio

CineForge turns screenplay text into a pre-production plan: scene breakdowns, original fictional character bibles, suggested locations, coverage, performance direction, sound notes, continuity checks, and a Markdown export.

## Features

- Responsive single-page studio UI with Scenes, Cast, Locations, and Continuity views.
- Node.js backend with input validation, scene-heading parsing, local structured planning, and an optional OpenAI-assisted planning mode.
- Original synthetic character descriptions with stable character-bible locks. Requests to imitate real people are rejected.
- AI-generated labeling and honest provenance. Text plans do not contain rendered media, so C2PA credentials are not falsely claimed; the plan explains where media provenance belongs in a later rendering pipeline.
- No database or external package dependencies. The app runs locally with Node 20+.

## Run locally

```sh
node --version
npm test
npm start
```

Open <http://localhost:3000>.

## Optional AI-assisted mode

By default, screenplay analysis uses the local structured planner. For richer scene-specific writing and location suggestions, provide an OpenAI API key to the server process. The key never belongs in frontend code.

Set `OPENAI_API_KEY` in the environment that launches the server (and optionally `OPENAI_MODEL`). `.env.example` lists the supported variable names. The application intentionally does not read `.env` files itself.

PowerShell example:

```powershell
$env:OPENAI_API_KEY = "your-server-side-key"
$env:OPENAI_MODEL = "gpt-4.1-mini"
npm start
```

When AI-assisted mode is enabled, the screenplay is sent to the server-configured OpenAI API; the UI displays this to the user. Provider failures return an error instead of silently switching modes.

## Deploy

Deploy as a Node.js web service that runs `npm start` and supports Node 20+. Set `PORT` if required by the host. Configure `OPENAI_API_KEY` as a server-side secret if using AI-assisted mode. Use HTTPS, access controls, and a privacy review before accepting confidential scripts. Do not deploy the API key to GitHub Pages or any browser bundle.

## Notes and limitations

- Scene parsing follows common screenplay headings such as `INT. ROOM - NIGHT`; scripts without headings become one scene excerpt.
- In local mode, location suggestions use the named place when known and otherwise require the production team to select a city and scout a suitable permitted equivalent. AI-assisted candidates still require human verification and location access approval.
- The app generates planning text only. It does not generate video, audio, actor likenesses, or C2PA-signed media.
- This is a production-planning aid, not a substitute for a production manager, legal review, location scout, script supervisor, or safety coordinator.

## Tests

```sh
npm test
```

Tests cover validation, scene parsing, character extraction, local plan construction, stable character locks, safety refusal, OpenAI response merging/error behavior, API health and plan routes, malformed requests, static asset serving, and 404 handling.

## License

MIT. See [LICENSE](LICENSE).

