# Public Links

## Runtime MCP Endpoint

Use this URL in the xskills MCP manager:

```text
https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

Health check:

```text
https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/health
```

## Source Repositories

Hugging Face Space repository:

```text
https://huggingface.co/spaces/Haoaoaoao/eligibility-cohort-retrieval-mcp
```

GitHub repository:

```text
https://github.com/Harrode/eligibility-cohort-retrieval-mcp
```

## Verified Result

Remote smoke test:

```bash
MCP_URL=https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/mcp npm test
```

Expected:

```text
validation: PASS
validation_passed: 8/8
CASE-01 counts: included 16, excluded 61, needs_review 3, total 80
```
