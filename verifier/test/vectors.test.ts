import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Hex, type Json } from "../src/jcs.ts";
import { verify } from "../src/verify.ts";
import type { RecordEntry } from "../src/records.ts";

const dir = join(import.meta.dirname, "vectors");

for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const v = JSON.parse(readFileSync(join(dir, file), "utf8"));
  test(`${v.id}: ${v.description}`, () => {
    // Same input: the JCS digest of the records must match, so another
    // implementation can confirm it read the same records.
    assert.equal(sha256Hex(v.records as Json), v.records_sha256, "records_sha256");

    const report = verify(v.records as RecordEntry[], v.options ?? {});

    for (const exp of v.expected.grants ?? []) {
      const got = report.grants.find((g) => g.grant === exp.grant);
      assert.ok(got, `grant ${exp.grant} reported`);
      for (const [k, val] of Object.entries(exp)) {
        assert.deepEqual((got as unknown as Record<string, unknown>)[k], val, `${exp.grant}.${k}`);
      }
    }
    for (const exp of v.expected.attempts ?? []) {
      const got = report.attempts.find((a) => a.attempt === exp.attempt);
      assert.ok(got, `attempt ${exp.attempt} reported`);
      for (const [k, val] of Object.entries(exp)) {
        assert.deepEqual((got as unknown as Record<string, unknown>)[k], val, `${exp.attempt}.${k}`);
      }
    }
    const findings = report.findings.map((f) => `${f.kind}:${f.ref}`).sort();
    assert.deepEqual(findings, [...v.expected.findings].sort(), "findings");
  });
}
