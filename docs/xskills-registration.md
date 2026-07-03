# xskills MCP Registration

Use this file when adding the MCP in the xskills platform.

## Fields

| Field | Value |
|---|---|
| 标识名 | `eligibility_cohort_retrieval_mcp` |
| 显示名称 | `智能纳排检索MCP` |
| 连接地址 | `https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp` |
| 协议类型 | `streamableHTTP` |
| 请求头 | empty unless private hosting requires auth |
| 标签 | `数据治理,纳排检索,时序查询,否定查询,文本查询,CSV,JSONL,XML,合成数据` |
| 描述 | `面向合成多源医疗数据的自然语言纳排检索 MCP，支持时序、否定、文本、复合、数值和缺失复核验证；不含真实患者数据。` |

## Common Mistake

Do not use:

```text
https://github.com/<github-user>/eligibility-cohort-retrieval-mcp
```

as the MCP connection address. That URL is a code repository, not a running MCP JSON-RPC endpoint.

Use:

```text
https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

as the connection address after the Hugging Face Space is running.
