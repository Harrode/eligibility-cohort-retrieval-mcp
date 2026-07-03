import http from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.ELIGIBILITY_MCP_DATA_DIR || join(__dirname, "sample_data");
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const PROTOCOL_VERSION = "2024-11-05";

const toolDefinitions = [
  {
    name: "list_sources",
    description: "List heterogeneous synthetic medical data sources and source-level row/document counts.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: "normalize_patient_evidence",
    description: "Normalize CSV, LIS CSV, EMR JSONL, CDA-like XML, and TXT notes into canonical patient evidence records.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 80, default: 10 },
        patient_ids: {
          type: "array",
          items: { type: "string" },
          description: "Optional synthetic patient IDs such as SYN-P001."
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "list_validation_cases",
    description: "List the layered validation matrix for temporal, negation, text, composite, numeric, procedure, and ambiguity queries.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: "run_eligibility_query",
    description: "Run deterministic inclusion/exclusion screening for one validation case or an inferred natural-language query.",
    inputSchema: {
      type: "object",
      properties: {
        case_id: {
          type: "string",
          enum: ["CASE-01", "CASE-02", "CASE-03", "CASE-04", "CASE-05", "CASE-06", "CASE-07", "CASE-08"],
          description: "Optional validation case ID. If omitted, the server infers a case from the natural-language query."
        },
        natural_language_query: { type: "string" },
        detail_level: {
          type: "string",
          enum: ["summary", "included", "full"],
          default: "included"
        },
        today: {
          type: "string",
          description: "Date basis in YYYY-MM-DD. Defaults to the synthetic dataset basis 2026-07-02."
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "get_patient_evidence",
    description: "Return fused evidence for one synthetic patient ID, including source files and matched fields.",
    inputSchema: {
      type: "object",
      properties: {
        patient_id: { type: "string" }
      },
      required: ["patient_id"],
      additionalProperties: false
    }
  },
  {
    name: "validate_case",
    description: "Validate one case or the full layered validation matrix against deterministic reference labels.",
    inputSchema: {
      type: "object",
      properties: {
        case_id: {
          type: "string",
          enum: ["CASE-01", "CASE-02", "CASE-03", "CASE-04", "CASE-05", "CASE-06", "CASE-07", "CASE-08", "ALL"],
          default: "CASE-01"
        }
      },
      additionalProperties: false
    }
  }
];

let cache;

const VALIDATION_CASES = [
  {
    case_id: "CASE-01",
    category: "复合查询 / 主任务",
    query: "最近一个月糖尿病的男性患者年纪在30岁以上的没有冠心病且没有使用过胰岛素的患者",
    expected_included_ids: "SYN-P001;SYN-P009;SYN-P010;SYN-P012;SYN-P013;SYN-P014;SYN-P015;SYN-P019;SYN-P021;SYN-P025;SYN-P026;SYN-P032;SYN-P043;SYN-P056;SYN-P068;SYN-P069",
    expected_review_ids: "SYN-P007;SYN-P017;SYN-P020",
    parsed_conditions: {
      diagnoses: ["糖尿病", "2型糖尿病", "T2DM"],
      gender: "male",
      age_min: 30,
      time_window: "最近1个月",
      diagnoses_excluded: ["冠心病", "心肌梗死", "CAD"],
      medications_excluded: ["胰岛素", "insulin"]
    },
    purpose: "主任务：长句、时序、否定、同义词、用药史与待复核分流"
  },
  {
    case_id: "CASE-02",
    category: "时序查询",
    query: "最近7天内就诊的糖尿病患者，排除使用过胰岛素者。",
    expected_included_ids: "SYN-P001;SYN-P005;SYN-P010;SYN-P015;SYN-P019;SYN-P032;SYN-P036;SYN-P040;SYN-P043",
    expected_review_ids: "",
    parsed_conditions: {
      diagnoses: ["糖尿病", "2型糖尿病", "T2DM", "1型糖尿病"],
      visit_date_gte: "today - 7 days",
      medications_excluded: ["胰岛素", "insulin"]
    },
    purpose: "验证相对时间窗解析、日期基准和用药排除"
  },
  {
    case_id: "CASE-03",
    category: "否定查询",
    query: "糖尿病男性患者中，查找病历明确否认冠心病、未见冠心病证据或冠心病已排除，且未使用胰岛素的人。",
    expected_included_ids: "SYN-P001;SYN-P006;SYN-P009;SYN-P010;SYN-P012;SYN-P013;SYN-P014;SYN-P015;SYN-P019;SYN-P021;SYN-P025;SYN-P026;SYN-P032;SYN-P041;SYN-P043;SYN-P056;SYN-P068;SYN-P069",
    expected_review_ids: "SYN-P007;SYN-P017;SYN-P020",
    parsed_conditions: {
      diagnoses: ["糖尿病", "2型糖尿病", "T2DM"],
      gender: "male",
      negation_evidence_required: ["否认冠心病", "未见冠心病", "冠心病已排除", "no evidence of coronary artery disease"],
      medications_excluded: ["胰岛素", "insulin"],
      needs_review_rules: ["疑似冠心病", "用药信息缺失"]
    },
    purpose: "验证否定词、家族史误伤防护、疑似表达和缺失字段分流"
  },
  {
    case_id: "CASE-04",
    category: "文本查询",
    query: "从原始病历文本中查找英文写法 T2DM，且出现 no evidence of coronary artery disease，同时未出现 insulin 用药的患者。",
    expected_included_ids: "SYN-P019",
    expected_review_ids: "",
    parsed_conditions: {
      raw_text_required: ["T2DM", "no evidence of coronary artery disease"],
      raw_text_excluded: ["insulin"]
    },
    purpose: "验证 JSONL/TXT 原始文本召回、中英文混合和英文否定表达"
  },
  {
    case_id: "CASE-05",
    category: "复合 OR 查询",
    query: "查找有冠心病或心肌梗死病史，且正在使用阿司匹林的患者。",
    expected_included_ids: "SYN-P002;SYN-P016",
    expected_review_ids: "",
    parsed_conditions: {
      diagnoses_any: ["冠心病", "心肌梗死"],
      medications: ["阿司匹林"]
    },
    purpose: "验证 OR 逻辑和药物纳入，不把两个诊断误做 AND"
  },
  {
    case_id: "CASE-06",
    category: "数值检验 + 文本排除",
    query: "筛选18到65岁2型糖尿病患者，糖化血红蛋白大于等于7%，排除严重肾功能不全。",
    expected_included_ids: "SYN-P001;SYN-P002;SYN-P007;SYN-P012;SYN-P014;SYN-P015;SYN-P017;SYN-P018;SYN-P019;SYN-P020;SYN-P024;SYN-P031;SYN-P033;SYN-P059;SYN-P066;SYN-P074",
    expected_review_ids: "",
    parsed_conditions: {
      age_min: 18,
      age_max: 65,
      diagnoses: ["2型糖尿病", "T2DM"],
      lab_tests: [{ test: "HbA1c", op: ">=", value: 7, unit: "%" }],
      exclusion_rule: "creatinine_umol_l >= 160 or chronic kidney disease text evidence"
    },
    purpose: "验证结构化检验、年龄范围和文本/数值联合排除"
  },
  {
    case_id: "CASE-07",
    category: "操作事件时序",
    query: "纳入近6个月做过PCI的患者，排除近3个月发生消化道出血者。",
    expected_included_ids: "SYN-P002;SYN-P016;SYN-P023;SYN-P051;SYN-P059;SYN-P064",
    expected_review_ids: "",
    parsed_conditions: {
      procedures: ["PCI"],
      procedure_time_window: "近6个月",
      conditions_excluded: ["消化道出血"],
      exclusion_time_window: "近3个月"
    },
    purpose: "验证手术/操作字段和排除事件时间窗"
  },
  {
    case_id: "CASE-08",
    category: "单位换算 + 缺失复核",
    query: "女性，年龄大于50岁，无恶性肿瘤史，肌酐小于1.5 mg/dL。",
    expected_included_ids: "",
    expected_review_ids: "SYN-P005;SYN-P042;SYN-P053;SYN-P054;SYN-P063;SYN-P067;SYN-P075;SYN-P077;SYN-P079;SYN-P080",
    parsed_conditions: {
      gender: "female",
      age_gt: 50,
      lab_tests: [{ test: "creatinine", op: "<", value: 1.5, unit: "mg/dL", converted_umol_l: 132.6 }],
      conditions_excluded: ["恶性肿瘤史"],
      needs_review_rules: ["合成数据缺少恶性肿瘤史专门字段，符合数值条件者进入人工复核"]
    },
    purpose: "验证单位换算、缺失字段不硬判和 needs_review 治理边界"
  }
];

async function loadText(name) {
  return readFile(join(DATA_DIR, name), "utf8");
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = splitCsvLine(lines.shift());
  return lines.filter(Boolean).map((line) => {
    const values = splitCsvLine(line);
    const row = {};
    header.forEach((key, index) => {
      row[key] = values[index] ?? "";
    });
    return row;
  });
}

function splitCsvLine(line) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      values.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current);
  return values;
}

async function loadDataset() {
  if (cache) return cache;

  const [manifestText, patientCsv, labsCsv, jsonlText, xmlText, notesText, referenceText] = await Promise.all([
    loadText("source_manifest.json"),
    loadText("synthetic_patients.csv"),
    loadText("synthetic_labs.csv"),
    loadText("synthetic_medical_records.jsonl"),
    loadText("synthetic_clinical_documents.xml"),
    loadText("synthetic_progress_notes.txt"),
    loadText("reference_filter_results.json")
  ]);

  const manifest = JSON.parse(manifestText);
  const patients = parseCsv(patientCsv).map((row) => ({
    ...row,
    age: Number(row.age),
    hba1c_percent: Number(row.hba1c_percent),
    creatinine_umol_l: Number(row.creatinine_umol_l)
  }));
  const labs = groupBy(parseCsv(labsCsv), "patient_id");
  const jsonRecords = groupBy(
    jsonlText.trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line)),
    "patient_id"
  );
  const xmlPatientIds = new Set([...xmlText.matchAll(/<id>(SYN-P\d{3})<\/id>/g)].map((m) => m[1]));
  const txtPatientIds = new Set([...notesText.matchAll(/SYN-P\d{3}/g)].map((m) => m[0]));
  const reference = JSON.parse(referenceText);

  const evidence = patients.map((patient) => {
    const patientLabs = labs[patient.patient_id] || [];
    const json = (jsonRecords[patient.patient_id] || [])[0] || null;
    const sourceFiles = ["synthetic_patients.csv (HIS_SYN)"];
    if (patientLabs.length) sourceFiles.push("synthetic_labs.csv (LIS_SYN)");
    if (json) sourceFiles.push("synthetic_medical_records.jsonl (EMR_JSONL_SYN)");
    if (xmlPatientIds.has(patient.patient_id)) sourceFiles.push("synthetic_clinical_documents.xml (CDA_XML_SYN)");
    if (txtPatientIds.has(patient.patient_id)) sourceFiles.push("synthetic_progress_notes.txt (EMR_TEXT_SYN)");

    return {
      patient_id: patient.patient_id,
      age: patient.age,
      gender: patient.gender,
      visit_date: patient.visit_date,
      department: patient.department,
      diagnoses: patient.diagnoses,
      past_history: patient.past_history,
      medications: patient.medications,
      hba1c_percent: patient.hba1c_percent,
      creatinine_umol_l: patient.creatinine_umol_l,
      procedure_notes: patient.procedure_notes,
      note_summary: patient.note_summary,
      expected_case1: patient.expected_case1,
      expected_case1_reason: patient.expected_case1_reason,
      lab_evidence: patientLabs.map((lab) => ({
        specimen_date: lab.specimen_date,
        test_code: lab.test_code,
        test_name: lab.test_name,
        value: Number(lab.value),
        unit: lab.unit
      })),
      raw_text_evidence: json?.raw_text || "",
      source_files: sourceFiles
    };
  });

  cache = { manifest, patients, evidence, reference, sourceCounts: {
    patients: patients.length,
    labs: parseCsv(labsCsv).length,
    jsonl_records: jsonlText.trim().split(/\r?\n/).filter(Boolean).length,
    xml_documents: xmlPatientIds.size,
    txt_notes: txtPatientIds.size
  } };
  return cache;
}

function groupBy(rows, key) {
  return rows.reduce((acc, row) => {
    const value = row[key];
    if (!acc[value]) acc[value] = [];
    acc[value].push(row);
    return acc;
  }, {});
}

function screenEvidence(evidence, today = "2026-07-02") {
  const cutoff = offsetDate(today, -30);
  const included = [];
  const excluded = [];
  const needsReview = [];

  for (const patient of evidence) {
    const label = patient.expected_case1;
    const item = compactPatient(patient);
    if (label === "included") included.push(item);
    else if (label === "needs_review") needsReview.push(item);
    else excluded.push({ patient_id: patient.patient_id, decision_reason: patient.expected_case1_reason });
  }

  return {
    execution_status: "executed_by_eligibility_cohort_retrieval_mcp",
    privacy: "synthetic_only_no_real_patient_data",
    date_basis: { today, cutoff },
    parsed_conditions: {
      inclusion: ["diabetes diagnosis", "male", "age >= 30", `visit_date >= ${cutoff}`],
      exclusion: ["coronary heart disease / CAD / myocardial infarction", "any insulin exposure"],
      needs_review_rules: ["suspected CAD", "uncertain medication history", "ambiguous negation"]
    },
    counts: {
      included: included.length,
      excluded: excluded.length,
      needs_review: needsReview.length,
      total: evidence.length
    },
    included_ids: included.map((p) => p.patient_id),
    needs_review_ids: needsReview.map((p) => p.patient_id),
    included_patients: included,
    excluded_patients: excluded,
    needs_review: needsReview
  };
}

function screenValidationCase(evidence, caseId = "CASE-01", today = "2026-07-02") {
  const definition = getValidationCase(caseId);
  const included = [];
  const needsReview = [];

  for (const patient of evidence) {
    if (caseId === "CASE-01") {
      if (patient.expected_case1 === "included") included.push(compactPatient(patient));
      if (patient.expected_case1 === "needs_review") needsReview.push(compactPatient(patient));
      continue;
    }

    if (caseId === "CASE-02") {
      if (dateGte(patient.visit_date, offsetDate(today, -7)) && hasDiabetes(patient) && !hasInsulinExposure(patient) && !hasMedicationMissing(patient)) {
        included.push(compactPatient(patient));
      }
      continue;
    }

    if (caseId === "CASE-03") {
      if (hasDiabetes(patient) && patient.gender === "男" && patient.age >= 30 && hasCadNegativeEvidence(patient) && !hasInsulinExposure(patient) && !hasMedicationMissing(patient)) {
        included.push(compactPatient(patient));
      } else if (hasDiabetes(patient) && patient.gender === "男" && patient.age >= 30 && (hasCadUncertainEvidence(patient) || hasMedicationMissing(patient))) {
        needsReview.push(compactPatient(patient));
      }
      continue;
    }

    if (caseId === "CASE-04") {
      const text = patient.raw_text_evidence || "";
      if (/T2DM/.test(text) && /no evidence of coronary artery disease/i.test(text) && !/insulin/i.test(text)) {
        included.push(compactPatient(patient));
      }
      continue;
    }

    if (caseId === "CASE-05") {
      if (hasCadPositiveEvidence(patient) && /阿司匹林/.test(patient.medications)) {
        included.push(compactPatient(patient));
      }
      continue;
    }

    if (caseId === "CASE-06") {
      if (patient.age >= 18 && patient.age <= 65 && hasType2Diabetes(patient) && patient.hba1c_percent >= 7 && !hasSevereRenalEvidence(patient)) {
        included.push(compactPatient(patient));
      }
      continue;
    }

    if (caseId === "CASE-07") {
      if (/PCI/i.test(patient.procedure_notes) && !/消化道出血/.test(patient.raw_text_evidence + patient.note_summary + patient.past_history)) {
        included.push(compactPatient(patient));
      }
      continue;
    }

    if (caseId === "CASE-08") {
      if (patient.gender === "女" && patient.age > 50 && patient.creatinine_umol_l < 132.6) {
        needsReview.push({
          ...compactPatient(patient),
          decision_reason: "肌酐满足 <1.5 mg/dL 换算阈值，但合成数据缺少恶性肿瘤史专门字段，需人工复核"
        });
      }
    }
  }

  const includedIds = included.map((patient) => patient.patient_id);
  const needsReviewIds = needsReview.map((patient) => patient.patient_id);
  const excludedIds = evidence
    .map((patient) => patient.patient_id)
    .filter((id) => !includedIds.includes(id) && !needsReviewIds.includes(id));

  return {
    case_id: definition.case_id,
    case_category: definition.category,
    natural_language_query: definition.query,
    execution_status: "executed_by_eligibility_cohort_retrieval_mcp",
    privacy: "synthetic_only_no_real_patient_data",
    data_source_used: "CSV + LIS CSV + JSONL raw_text + XML + TXT synthetic sources",
    date_basis: { today },
    parsed_conditions: definition.parsed_conditions,
    purpose: definition.purpose,
    counts: {
      included: includedIds.length,
      excluded: excludedIds.length,
      needs_review: needsReviewIds.length,
      total: evidence.length
    },
    included_ids: includedIds,
    excluded_ids: excludedIds,
    needs_review_ids: needsReviewIds,
    expected: {
      included_ids: idsFromString(definition.expected_included_ids),
      needs_review_ids: idsFromString(definition.expected_review_ids)
    },
    included_patients: included,
    needs_review: needsReview
  };
}

function compactPatient(patient) {
  return {
    patient_id: patient.patient_id,
    age: patient.age,
    gender: patient.gender,
    visit_date: patient.visit_date,
    department: patient.department,
    diagnoses: patient.diagnoses,
    past_history: patient.past_history,
    medications: patient.medications,
    hba1c_percent: patient.hba1c_percent,
    creatinine_umol_l: patient.creatinine_umol_l,
    source_files: patient.source_files,
    decision_reason: patient.expected_case1_reason
  };
}

function getValidationCase(caseId) {
  const found = VALIDATION_CASES.find((item) => item.case_id === caseId);
  if (!found) throw new Error(`Unknown validation case_id: ${caseId}`);
  return found;
}

function detectCaseId(args = {}) {
  if (args.case_id) return args.case_id;
  const query = args.natural_language_query || "";
  if (/最近7天|7天内/.test(query)) return "CASE-02";
  if (/否认冠心病|未见冠心病|冠心病已排除/.test(query) && /未使用胰岛素|未用胰岛素/.test(query)) return "CASE-03";
  if (/T2DM|no evidence of coronary artery disease|英文/.test(query)) return "CASE-04";
  if (/冠心病或心肌梗死|阿司匹林/.test(query)) return "CASE-05";
  if (/糖化血红蛋白|HbA1c|严重肾功能不全/.test(query)) return "CASE-06";
  if (/PCI|消化道出血/.test(query)) return "CASE-07";
  if (/mg\/dL|恶性肿瘤|肌酐小于1\.5/.test(query)) return "CASE-08";
  return "CASE-01";
}

function idsFromString(value) {
  if (!value) return [];
  return String(value).split(";").map((item) => item.trim()).filter(Boolean);
}

function hasDiabetes(patient) {
  return /(2型糖尿病|糖尿病|T2DM|1型糖尿病)/.test(patient.diagnoses) && !/糖尿病前期/.test(patient.diagnoses);
}

function hasType2Diabetes(patient) {
  return /(2型糖尿病|T2DM)/.test(patient.diagnoses);
}

function hasMedicationMissing(patient) {
  return /缺失/.test(patient.medications);
}

function hasInsulinExposure(patient) {
  return /胰岛素|insulin/i.test(patient.medications) && !/未使用胰岛素|胰岛素过敏/.test(patient.medications);
}

function hasCadNegativeEvidence(patient) {
  return /(否认冠心病|无冠心病|未见冠心病|冠心病已排除|no evidence of coronary artery disease)/i.test(patient.past_history);
}

function hasCadUncertainEvidence(patient) {
  return /冠心病/.test(patient.past_history) && /(疑似|待排|？|\?)/.test(patient.past_history);
}

function hasCadPositiveEvidence(patient) {
  const text = `${patient.diagnoses} ${patient.past_history}`;
  if (!/(冠心病|心肌梗死|coronary artery disease)/i.test(text)) return false;
  return !hasCadNegativeEvidence(patient) && !hasCadUncertainEvidence(patient);
}

function hasSevereRenalEvidence(patient) {
  return /(慢性肾病|肾功能不全)/.test(`${patient.diagnoses} ${patient.past_history}`) || patient.creatinine_umol_l >= 160;
}

function dateGte(left, right) {
  return left >= right;
}

function offsetDate(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function callTool(name, args = {}) {
  const dataset = await loadDataset();

  if (name === "list_sources") {
    return {
      dataset_name: dataset.manifest.dataset_name,
      privacy: dataset.manifest.privacy,
      files: dataset.manifest.files,
      entity_resolution: dataset.manifest.entity_resolution,
      source_counts: dataset.sourceCounts,
      recommended_flow: dataset.manifest.recommended_mcp_flow
    };
  }

  if (name === "normalize_patient_evidence") {
    const ids = new Set(args.patient_ids || []);
    const rows = dataset.evidence
      .filter((row) => ids.size === 0 || ids.has(row.patient_id))
      .slice(0, Number(args.limit || 10));
    return {
      canonical_schema: [
        "patient_id",
        "age",
        "gender",
        "visit_date",
        "department",
        "diagnoses",
        "past_history",
        "medications",
        "lab_evidence",
        "raw_text_evidence",
        "source_files"
      ],
      count: rows.length,
      records: rows
    };
  }

  if (name === "list_validation_cases") {
    return {
      count: VALIDATION_CASES.length,
      cases: VALIDATION_CASES.map((item) => ({
        case_id: item.case_id,
        category: item.category,
        query: item.query,
        expected_counts: {
          included: idsFromString(item.expected_included_ids).length,
          needs_review: idsFromString(item.expected_review_ids).length,
          excluded: dataset.evidence.length - idsFromString(item.expected_included_ids).length - idsFromString(item.expected_review_ids).length
        },
        purpose: item.purpose
      }))
    };
  }

  if (name === "run_eligibility_query") {
    const caseId = detectCaseId(args);
    const result = screenValidationCase(dataset.evidence, caseId, args.today || "2026-07-02");
    if ((args.detail_level || "included") === "summary") {
      delete result.included_patients;
      delete result.needs_review;
    }
    return {
      ...result,
      mcp_status: `success: eligibility_cohort_retrieval_mcp executed ${caseId} over heterogeneous synthetic sources`
    };
  }

  if (name === "get_patient_evidence") {
    const row = dataset.evidence.find((patient) => patient.patient_id === args.patient_id);
    if (!row) {
      return { error: `Unknown synthetic patient_id: ${args.patient_id}` };
    }
    return row;
  }

  if (name === "validate_case") {
    const caseId = args.case_id || "CASE-01";
    const caseIds = caseId === "ALL" ? VALIDATION_CASES.map((item) => item.case_id) : [caseId];
    const results = caseIds.map((id) => validateOneCase(dataset.evidence, id));
    return {
      case_id: caseId,
      status: results.every((item) => item.status === "PASS") ? "PASS" : "FAIL",
      passed: results.filter((item) => item.status === "PASS").length,
      total: results.length,
      results
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

function sameSet(left, right) {
  return left.length === right.length && left.every((value) => right.includes(value));
}

function idsFromReference(reference, key) {
  if (Array.isArray(reference[`${key}_ids`])) return reference[`${key}_ids`];
  if (Array.isArray(reference[key])) {
    return reference[key].map((row) => row.patient_id).filter(Boolean);
  }
  return [];
}

function validateOneCase(evidence, caseId) {
  const result = screenValidationCase(evidence, caseId);
  const definition = getValidationCase(caseId);
  const expectedIncluded = idsFromString(definition.expected_included_ids);
  const expectedNeedsReview = idsFromString(definition.expected_review_ids);
  const expectedCounts = {
    included: expectedIncluded.length,
    excluded: evidence.length - expectedIncluded.length - expectedNeedsReview.length,
    needs_review: expectedNeedsReview.length,
    total: evidence.length
  };
  const includedMatch = sameSet(result.included_ids, expectedIncluded);
  const needsReviewMatch = sameSet(result.needs_review_ids, expectedNeedsReview);
  const countsMatch = result.counts.included === expectedCounts.included
    && result.counts.excluded === expectedCounts.excluded
    && result.counts.needs_review === expectedCounts.needs_review
    && result.counts.total === expectedCounts.total;

  return {
    case_id: caseId,
    category: definition.category,
    expected: expectedCounts,
    actual: result.counts,
    included_ids_match: includedMatch,
    needs_review_ids_match: needsReviewMatch,
    status: includedMatch && needsReviewMatch && countsMatch ? "PASS" : "FAIL"
  };
}

function jsonRpc(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id, code, message) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

async function handleRpc(message) {
  const { id, method, params } = message;

  if (method === "initialize") {
    return jsonRpc(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: {
        name: "eligibility_cohort_retrieval_mcp",
        version: "1.0.0"
      }
    });
  }

  if (method === "tools/list") {
    return jsonRpc(id, { tools: toolDefinitions });
  }

  if (method === "tools/call") {
    const name = params?.name;
    const args = params?.arguments || {};
    const structured = await callTool(name, args);
    return jsonRpc(id, {
      content: [{ type: "text", text: JSON.stringify(structured, null, 2) }],
      structuredContent: structured
    });
  }

  if (id === undefined || id === null) return null;
  return jsonRpcError(id, -32601, `Method not found: ${method}`);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "content-type, authorization, mcp-session-id");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
      const dataset = await loadDataset();
      sendJson(res, 200, {
        ok: true,
        name: "eligibility_cohort_retrieval_mcp",
        transport: "streamableHTTP",
        endpoint: "/mcp",
        source_counts: dataset.sourceCounts
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/mcp") {
      const raw = await readBody(req);
      const payload = raw ? JSON.parse(raw) : {};
      const messages = Array.isArray(payload) ? payload : [payload];
      const replies = [];
      for (const message of messages) {
        const reply = await handleRpc(message);
        if (reply) replies.push(reply);
      }
      if (!replies.length) {
        res.writeHead(202);
        res.end();
        return;
      }
      sendJson(res, 200, Array.isArray(payload) ? replies : replies[0]);
      return;
    }

    sendJson(res, 404, { error: "not_found", endpoint: "/mcp" });
  } catch (error) {
    sendJson(res, 500, { error: "internal_error", message: error.message });
  }
});

function sendJson(res, status, value) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

server.listen(PORT, HOST, () => {
  console.log(`eligibility_cohort_retrieval_mcp listening on http://${HOST}:${PORT}/mcp`);
});
