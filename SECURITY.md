# Security policy

## Supported version

Security fixes target the latest version on the default branch.

## Reporting a vulnerability

Please use GitHub's **Report a vulnerability** flow under the repository's Security tab. Do not post API keys, unpublished scripts, exploit details, or personal data in a public issue. Include a concise impact description and safe reproduction steps where possible.

## Deployment guidance

- Keep `OPENAI_API_KEY` in the host's secret manager; never commit it or place it in browser code.
- Use HTTPS and review host access settings before sharing a live deployment.
- Treat submitted screenplays as confidential unless the user has chosen a deployment and provider suitable for that material.
- Add authentication and durable rate limiting before accepting private production content at scale.

