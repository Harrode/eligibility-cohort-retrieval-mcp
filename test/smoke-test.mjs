import { spawn } from "node:child_process";

const base = process.env.MCP_URL || "http://127.0.0.1:8787/mcp";
const healthUrl = (() => {
  const url = new URL(base);
  url.pathname = "/health";
  url.search = "";
  url.hash = "";
  return url.toString();
})();
let localServer;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function healthOk() {
  try {
    const response = await fetch(healthUrl);
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureServer() {
  if (process.env.MCP_URL) return;
  if (await healthOk()) return;

  localServer = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, HOST: "127.0.0.1", PORT: "8787" },
    stdio: ["ignore", "ignore", "pipe"]
  });

  let stderr = "";
  localServer.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await healthOk()) return;
    if (localServer.exitCode !== null) {
      throw new Error(`Local MCP server exited during startup: ${stderr}`);
    }
    await sleep(100);
  }

  throw new Error(`Local MCP server did not become healthy at ${healthUrl}`);
}

async function rpc(method, params) {
  const response = await fetch(base, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Math.floor(Math.random() * 100000), method, params })
  });
  if (!response.ok) throw new Error(`${method} failed: ${response.status} ${await response.text()}`);
  const json = await response.json();
  if (json.error) throw new Error(`${method} error: ${JSON.stringify(json.error)}`);
  return json.result;
}

try {
  await ensureServer();

  await rpc("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "smoke-test", version: "1.0.0" }
  });

  const tools = await rpc("tools/list", {});
  if (!tools.tools.some((tool) => tool.name === "run_eligibility_query")) {
    throw new Error("run_eligibility_query tool missing");
  }
  if (!tools.tools.some((tool) => tool.name === "list_validation_cases")) {
    throw new Error("list_validation_cases tool missing");
  }

  const validationCases = await rpc("tools/call", { name: "list_validation_cases", arguments: {} });
  const validationCaseData = validationCases.structuredContent || JSON.parse(validationCases.content[0].text);
  if (validationCaseData.count !== 8) {
    throw new Error(`Expected 8 validation cases, got ${validationCaseData.count}`);
  }

  const result = await rpc("tools/call", {
    name: "run_eligibility_query",
    arguments: {
      case_id: "CASE-01",
      natural_language_query: "最近一个月糖尿病的男性患者年纪在30岁以上的没有冠心病且没有使用过胰岛素的患者",
      detail_level: "summary"
    }
  });

  const data = result.structuredContent || JSON.parse(result.content[0].text);
  if (data.counts.included !== 16 || data.counts.excluded !== 61 || data.counts.needs_review !== 3) {
    throw new Error(`Unexpected counts: ${JSON.stringify(data.counts)}`);
  }

  const validation = await rpc("tools/call", { name: "validate_case", arguments: { case_id: "ALL" } });
  const validationData = validation.structuredContent || JSON.parse(validation.content[0].text);
  if (validationData.status !== "PASS") {
    throw new Error(`Validation failed: ${JSON.stringify(validationData)}`);
  }
  if (validationData.passed !== 8 || validationData.total !== 8) {
    throw new Error(`Expected 8/8 validation pass, got ${validationData.passed}/${validationData.total}`);
  }

  console.log(JSON.stringify({
    ok: true,
    base,
    tools: tools.tools.map((tool) => tool.name),
    validation_cases: validationCaseData.count,
    counts: data.counts,
    included_ids: data.included_ids,
    needs_review_ids: data.needs_review_ids,
    validation: validationData.status,
    validation_passed: `${validationData.passed}/${validationData.total}`
  }, null, 2));
} finally {
  if (localServer) localServer.kill("SIGTERM");
}
