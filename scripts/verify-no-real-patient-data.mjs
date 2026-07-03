import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("../", import.meta.url).pathname;
const targets = ["sample_data"];
const patterns = [
  { name: "mainland_identity_number", regex: /\b\d{17}[\dXx]\b/ },
  { name: "mainland_mobile_number", regex: /(?<!\d)1[3-9]\d{9}(?!\d)/ },
  { name: "email_address", regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { name: "non_synthetic_patient_id", regex: /\b(?:MRN|EMPI|住院号|门诊号)[:：]?\s*[A-Za-z0-9-]{4,}\b/ }
];

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(path));
    else files.push(path);
  }
  return files;
}

const findings = [];

for (const target of targets) {
  const files = await listFiles(join(root, target));
  for (const file of files) {
    const text = await readFile(file, "utf8");
    for (const pattern of patterns) {
      const match = text.match(pattern.regex);
      if (match) {
        findings.push({ file, pattern: pattern.name, sample: match[0] });
      }
    }
  }
}

if (findings.length) {
  console.error(JSON.stringify({ ok: false, findings }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  scanned: targets,
  policy: "synthetic_only_no_real_patient_data"
}, null, 2));
