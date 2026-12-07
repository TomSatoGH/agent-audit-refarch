// JSON Canonicalization Scheme (RFC 8785), for the JSON values used in
// records and test vectors: objects, arrays, strings, finite numbers,
// booleans and null.  Object members are sorted by UTF-16 code units, and
// strings and numbers use ECMAScript serialization, which RFC 8785 adopts.

import { createHash } from "node:crypto";

export type Json =
  | null
  | boolean
  | number
  | string
  | Json[]
  | { [key: string]: Json };

export function canonicalize(value: Json): string {
  if (value === null || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("JCS: non-finite numbers are not allowed");
    }
    return JSON.stringify(value);
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  // Default sort compares UTF-16 code units, as RFC 8785 requires.
  const keys = Object.keys(value).sort();
  return (
    "{" +
    keys
      .filter((k) => value[k] !== undefined)
      .map((k) => JSON.stringify(k) + ":" + canonicalize(value[k]))
      .join(",") +
    "}"
  );
}

export function sha256Hex(value: Json): string {
  return createHash("sha256").update(canonicalize(value), "utf8").digest("hex");
}
