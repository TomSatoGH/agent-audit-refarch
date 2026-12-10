// Usage:
//   node src/cli.ts verify <records-or-vector.json>   print the report
//   node src/cli.ts digest <records-or-vector.json>   print the JCS SHA-256 of the records
import { readFileSync } from "node:fs";
import { sha256Hex, type Json } from "./jcs.ts";
import { verify } from "./verify.ts";
import type { RecordEntry } from "./records.ts";

const [cmd, file] = process.argv.slice(2);
if (!cmd || !file) {
  console.error("usage: cli.ts verify|digest <file.json>");
  process.exit(2);
}
const input = JSON.parse(readFileSync(file, "utf8"));
const records = Array.isArray(input) ? input : input.records;
const options = Array.isArray(input) ? {} : (input.options ?? {});

if (cmd === "digest") {
  console.log(sha256Hex(records as Json));
} else if (cmd === "verify") {
  console.log(JSON.stringify(verify(records as RecordEntry[], options), null, 2));
} else {
  console.error(`unknown command: ${cmd}`);
  process.exit(2);
}
