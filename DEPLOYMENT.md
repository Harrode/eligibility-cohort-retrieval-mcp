# Deployment Guide

The xskills platform registers MCP servers by URL. It cannot reliably use a local-only URL such as:

```text
http://127.0.0.1:8787/mcp
```

Deploy this service to a public HTTPS host, then update the platform MCP connection address to:

```text
https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

If you do not have a domain, use a Hugging Face Docker Space:

```text
https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

GitHub can host the source code, but it does not run the MCP service by itself. In the xskills MCP manager, use the Hugging Face `/mcp` URL as the connection address and use the GitHub URL only as project evidence in the PPT.

## Required Platform Fields

- 标识名: `eligibility_cohort_retrieval_mcp`
- 显示名称: `智能纳排检索MCP`
- 连接地址: `https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/mcp`
- 协议类型: `streamableHTTP`
- 请求头: empty unless your deployment requires auth
- 标签: `数据治理,纳排检索,时序查询,否定查询,文本查询,CSV,JSONL,XML,合成数据`
- 描述: `面向合成多源医疗数据的自然语言纳排检索 MCP，支持时序、否定、文本、复合、数值和缺失复核验证；不含真实患者数据。`

## Docker

Build:

```bash
docker build -t eligibility-cohort-retrieval-mcp .
```

Run:

```bash
docker run --rm -p 7860:7860 eligibility-cohort-retrieval-mcp
```

Health check:

```bash
curl http://127.0.0.1:7860/health
```

## Smoke Test

After deployment:

```bash
MCP_URL=https://haoaoaoao-eligibility-cohort-retrieval-mcp.hf.space/mcp npm test
```

Expected:

```json
{
  "ok": true,
  "validation_cases": 8,
  "counts": {
    "included": 16,
    "excluded": 61,
    "needs_review": 3,
    "total": 80
  },
  "validation": "PASS",
  "validation_passed": "8/8"
}
```

## Privacy

This server contains only synthetic `SYN-Pxxx` data. Do not add real patient files to this package before deploying it to a public network.
