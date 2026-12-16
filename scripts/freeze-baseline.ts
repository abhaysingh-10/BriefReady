import fs from "node:fs";
import path from "node:path";
import {
  analyze,
  buildBrief,
  buildChecklist,
  buildQuestions,
  getQuestionsGreeting,
} from "../src/engine/index";
import { SAMPLE_REQUESTS } from "../src/engine/samples";

const BASELINE_DIR = path.resolve(
  process.cwd(),
  "src/engine/__tests__/baseline"
);

// Original 22 MVP samples from baseline commit 8d27fb4
const ORIGINAL_22 = SAMPLE_REQUESTS.slice(0, 22);

fs.mkdirSync(BASELINE_DIR, { recursive: true });

for (const sample of ORIGINAL_22) {
  const result = analyze(sample.text);
  const snapshot = {
    id: sample.id,
    findings: result.findings,
    noDetailsFound: result.noDetailsFound,
    brief: buildBrief(result.findings),
    checklist: buildChecklist(result.findings),
    greeting: getQuestionsGreeting(result.findings),
    questions: buildQuestions(result.findings),
  };

  const outPath = path.join(BASELINE_DIR, `${sample.id}.json`);
  fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
}

console.log(`Froze ${ORIGINAL_22.length} baseline snapshots in ${BASELINE_DIR}`);
