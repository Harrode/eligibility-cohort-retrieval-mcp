---
title: Eligibility Cohort Retrieval MCP
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
pinned: false
license: mit
short_description: Synthetic multi-source medical eligibility cohort retrieval MCP for inclusion/exclusion screening.
tags:
  - mcp
  - medical-ai
  - data-governance
  - synthetic-data
  - eligibility-screening
---

# Eligibility Cohort Retrieval MCP

Synthetic-only MCP server for medical eligibility cohort retrieval and inclusion/exclusion screening.

It is designed for natural-language cohort queries such as:

```text
最近一个月糖尿病的男性患者年纪在30岁以上的没有冠心病且没有使用过胰岛素的患者
```

## What It Solves

Clinical eligibility retrieval is hard because the same patient evidence can be scattered across structured HIS tables, laboratory data, JSONL medical records, XML exchange documents, and free-text notes. A generic large model can parse the sentence, but it often lacks a deterministic, auditable data layer for time windows, negation, missing fields, and patient-level evidence.

This MCP provides that data layer:

- Reads synthetic CSV, LIS CSV, EMR JSONL, CDA-like XML, and TXT notes.
- Aligns sources by `patient_id`.
- Normalizes records into canonical patient evidence.
- Runs deterministic inclusion/exclusion screening across 8 validation cases.
- Returns `source_files`, parsed conditions, counts, included IDs, review IDs, and validation status.
- Uses only synthetic `SYN-Pxxx` records and must not be loaded with real patient data.

## GitHub vs Runtime Endpoint

GitHub is for source code, reproducibility, and review.

The xskills MCP manager needs a running public HTTP endpoint, for example:

```text
https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

Do not paste the GitHub repository URL into the MCP connection field unless the platform explicitly provides a GitHub import feature.

## Tools

| Tool | Purpose |
|---|---|
| `list_sources` | List heterogeneous synthetic source files and row/document counts. |
| `normalize_patient_evidence` | Fuse CSV, LIS CSV, JSONL, XML, and TXT evidence into patient records. |
| `list_validation_cases` | Return the layered 8-case validation matrix. |
| `run_eligibility_query` | Run a validation case or infer a case from a natural-language query. |
| `get_patient_evidence` | Return patient-level fused evidence for one synthetic ID. |
| `validate_case` | Check one case or all cases against deterministic reference labels. |

## Validation Matrix

| case_id | Category | Focus |
|---|---|---|
| CASE-01 | 复合查询 / 主任务 | Long query, time window, negation, age, gender, medication exclusion. |
| CASE-02 | 时序查询 | Relative time window and medication exclusion. |
| CASE-03 | 否定查询 | Explicit CAD negation, suspected CAD review, missing medication review. |
| CASE-04 | 文本查询 | Raw JSONL/TXT retrieval, English T2DM and CAD negation. |
| CASE-05 | 复合 OR 查询 | CAD or MI plus aspirin, avoiding false AND logic. |
| CASE-06 | 数值检验 + 文本排除 | HbA1c threshold plus renal exclusion. |
| CASE-07 | 操作事件时序 | PCI within 6 months, GI bleeding exclusion. |
| CASE-08 | 单位换算 + 缺失复核 | Creatinine mg/dL conversion and missing oncology-history review. |

Expected smoke-test result:

```json
{
  "validation": "PASS",
  "validation_passed": "8/8",
  "counts": {
    "included": 16,
    "excluded": 61,
    "needs_review": 3,
    "total": 80
  }
}
```

## Run Locally

```bash
npm test
```

The smoke test starts the MCP server locally when `MCP_URL` is not set.

Manual run:

```bash
node server.mjs
curl http://127.0.0.1:8787/health
```

## Deploy on Hugging Face Spaces

Create a new Hugging Face Space with SDK `Docker`, then upload this repository. The Space will use the metadata block at the top of this `README.md` and the `Dockerfile`.

The public MCP URL should look like:

```text
https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp
```

Health check:

```bash
curl https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/health
```

Remote smoke test:

```bash
MCP_URL=https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp npm test
```

## xskills Platform Registration

- 标识名: `eligibility_cohort_retrieval_mcp`
- 显示名称: `智能纳排检索MCP`
- 连接地址: `https://<hf-user>-eligibility-cohort-retrieval-mcp.hf.space/mcp`
- 协议类型: `streamableHTTP`
- 请求头: empty unless your deployment requires auth
- 标签: `数据治理,纳排检索,时序查询,否定查询,文本查询,CSV,JSONL,XML,合成数据`
- 描述: `面向合成多源医疗数据的自然语言纳排检索 MCP，支持时序、否定、文本、复合、数值和缺失复核验证；不含真实患者数据。`

## Privacy

This repository contains only synthetic data. Patient IDs use `SYN-Pxxx`; no real patient identifiers, clinical records, phone numbers, or identity numbers should be added before deploying to a public Space.
