import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { zstdCompressSync } from "node:zlib";

const home = mkdtempSync(join(tmpdir(), "report-home-"));
after(() => rmSync(home, { recursive: true, force: true }));

function transcript(path, lines) {
  const file = join(home, path);
  const content = lines.map((line) => JSON.stringify(line)).join("\n");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, path.endsWith(".zst") ? zstdCompressSync(content) : content);
}

test("history adds up each hour and directory, compressed transcripts included", () => {
  const tokens = (timestamp, input, cached, output) => ({
    timestamp,
    type: "event_msg",
    payload: {
      type: "token_count",
      info: {
        total_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output },
      },
    },
  });
  transcript(".codex/sessions/2026/06/01/rollout-old.jsonl.zst", [
    { type: "session_meta", payload: { cwd: "file:///work/my%20api" } },
    { type: "turn_context", payload: { cwd: "file:///work/my%20api", model: "gpt-x" } },
    { type: "response_item", payload: { text: "not usage" } },
    // Each line is the running total.
    tokens("2026-06-01T10:05:00.000Z", 100, 60, 10),
    tokens("2026-06-01T10:50:00.000Z", 300, 200, 30),
    tokens("2026-06-01T11:10:00.000Z", 301, 200, 30),
  ]);
  const message = (id, timestamp, model) => ({
    type: "assistant",
    timestamp,
    cwd: "/work/keys",
    requestId: id,
    message: { id, model, usage: { input_tokens: 1_000_000, output_tokens: 1_000_000 } },
  });
  transcript(".claude/projects/keys/session.jsonl", [
    message("a", "2026-09-01T10:05:00.000Z", "claude-opus-5-6"),
    message("a", "2026-09-01T10:05:01.000Z", "claude-opus-5-6"),
    message("b", "2026-09-01T10:06:00.000Z", "mystery"),
  ]);

  const script = fileURLToPath(new URL("../lib/report.ts", import.meta.url));
  const output = execFileSync("node", [script, "--history"], {
    env: { ...process.env, HOME: home },
    encoding: "utf8",
  });
  const { hours, unpriced } = JSON.parse(output);
  const used = hours.map((h) => [
    new Date(h.start).toISOString(), h.harness, h.model, h.project, h.requests,
    h.input, h.cacheRead, h.output, h.cost,
  ]);
  assert.deepEqual(used, [
    ["2026-06-01T10:00:00.000Z", "CODEX", "gpt-x", "/work/my api", 2, 100, 200, 30, 0],
    ["2026-06-01T11:00:00.000Z", "CODEX", "gpt-x", "/work/my api", 1, 1, 0, 0, 0],
    ["2026-09-01T10:00:00.000Z", "CLAUDE", "claude-opus-5-6", "/work/keys", 1, 1e6, 0, 1e6, 24],
    ["2026-09-01T10:00:00.000Z", "CLAUDE", "mystery", "/work/keys", 1, 1e6, 0, 1e6, 0],
  ]);
  assert.deepEqual(unpriced, ["gpt-x", "mystery"]);
});
