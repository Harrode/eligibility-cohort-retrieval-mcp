# Validation Matrix

The MCP includes 8 deterministic validation cases. They are intentionally separated by retrieval difficulty so the PPT can show the Skill effect clearly.

| Case | Type | Query Focus | Expected |
|---|---|---|---|
| CASE-01 | 复合查询 / 主任务 | 最近一个月、糖尿病、男性、年龄 >= 30、排除冠心病、排除胰岛素 | 16 included, 3 review |
| CASE-02 | 时序查询 | 最近 7 天就诊，排除胰岛素 | 9 included |
| CASE-03 | 否定查询 | 明确否认冠心病，疑似/缺失进复核 | 18 included, 3 review |
| CASE-04 | 文本查询 | `T2DM` + `no evidence of coronary artery disease` + no `insulin` | 1 included |
| CASE-05 | OR 查询 | 冠心病或心肌梗死 + 阿司匹林 | 2 included |
| CASE-06 | 数值检验 | 年龄、2 型糖尿病、HbA1c >= 7%、排除严重肾功能不全 | 16 included |
| CASE-07 | 操作事件时序 | 近 6 个月 PCI，排除近 3 个月消化道出血 | 6 included |
| CASE-08 | 单位换算 + 缺失复核 | 女性、年龄 > 50、肌酐 < 1.5 mg/dL、恶性肿瘤史缺失复核 | 10 review |

Presentation recommendation:

- Use CASE-01 as the main scenario slide.
- Use CASE-02, CASE-03, CASE-04, and CASE-08 as separate proof slides.
- Use CASE-05, CASE-06, and CASE-07 in a summary matrix slide.
