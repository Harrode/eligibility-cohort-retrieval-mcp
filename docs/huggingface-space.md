# Hugging Face Space Deployment

This project can run without a custom domain by using a Hugging Face Docker Space.

## Why Hugging Face Works

- Hugging Face Spaces provide a public HTTPS URL.
- Docker Spaces can run this Node.js MCP service.
- The repository already contains `Dockerfile` and README metadata with `sdk: docker` and `app_port: 7860`.

## Create the Space

1. Log in to Hugging Face.
2. Create a new Space.
3. Recommended name: `eligibility-cohort-retrieval-mcp`.
4. Select SDK: `Docker`.
5. Visibility: public for easiest xskills access, or private only if the platform supports authenticated headers.
6. Upload or push every file in this repository.

## Public URLs

Space page:

```text
https://huggingface.co/spaces/<hf-user>/eligibility-cohort-retrieval-mcp
```

MCP endpoint for xskills:

```text
https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

Health endpoint:

```text
https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/health
```

## Verify

```bash
MCP_URL=https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp npm test
```

Expected status:

```text
validation: PASS
validation_passed: 8/8
```

## Important Notes

- Do not upload real patient files.
- Free Spaces may cold-start after inactivity. Open `/health` once before the platform demo if the service has slept.
- If xskills rejects the endpoint, first verify `/health`, then verify `MCP_URL=... npm test`, then check whether the platform expects `streamableHTTP` or another protocol label.
