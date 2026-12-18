// Reference verifier for the Cumulative Bound and status-at-dispatch rules of
// draft-sato-agent-accountability-refarch, Section 4.1.1.
//
// The verifier computes every total from the records themselves.  It never
// relies on a counter kept by the Agent or the Operator; a claimed total is
// only compared against the recomputed one.
//
// Results use the terms of draft-mih-sato-agent-accountability-composition:
// pass, fail, not_evaluated (a required input was unavailable) and
// indeterminate (inputs readable, comparison cannot be resolved).

import type {
  AttemptRecord,
  AuthorityRecord,
  EffectRecord,
  RecordEntry,
} from "./records.ts";

export type Result = "pass" | "fail" | "not_evaluated" | "indeterminate";

export interface Options {
  /** Oldest status, relative to dispatch, accepted as checked at dispatch. */
  maxStatusAgeSeconds?: number;
}

export interface GrantReport {
  grant: string;
  unit: string | null;
  limit: number | null;
  total: number | null;
  counted: string[];
  released: string[];
  result: Result;
  /** Why the result is not pass or fail, or the first attempt over the bound. */
  detail?: string;
}

export interface AttemptReport {
  attempt: string;
  grant: string | null;
  status_at_dispatch: Result;
  accountable_role: Result;
  detail?: string;
}

export interface Finding {
  kind:
    | "bound_exceeded"
    | "claimed_total_mismatch"
    | "dispatched_after_role_withdrawn"
    | "unresolvable_authority"
    | "authority_cycle"
    | "no_originating_grant"
    | "effect_without_attempt"
    | "conflicting_effects"
    | "duplicate_id"
    | "status_after_dispatch"
    | "amount_missing"
    | "dispatched_while_unverified"
    | "dispatched_while_failed"
    | "dispatched_under_override";
  ref: string;
  detail?: string;
}

export interface Report {
  /** The verifier policy applied, so that two reports can be compared. */
  policy: { maxStatusAgeSeconds: number };
  grants: GrantReport[];
  attempts: AttemptReport[];
  findings: Finding[];
}

const GRANT_ISSUERS = new Set(["principal", "accountable_role"]);

const time = (iso: string): number => {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`invalid time: ${iso}`);
  return t;
};

type Resolution =
  | { ok: true; grant: string; chain: string[] }
  | { ok: false; result: Result; finding: Finding };

export function verify(records: RecordEntry[], options: Options = {}): Report {
  const maxAgeSeconds = options.maxStatusAgeSeconds ?? 300;
  const maxAge = maxAgeSeconds * 1000;
  const findings: Finding[] = [];

  const authorities = new Map<string, AuthorityRecord>();
  const attempts = new Map<string, AttemptRecord>();
  const effects = new Map<string, EffectRecord[]>();
  const withdrawals = new Map<string, number>(); // authority id -> earliest time

  for (const r of records) {
    switch (r.type) {
      case "authority":
        if (authorities.has(r.id)) findings.push({ kind: "duplicate_id", ref: r.id });
        authorities.set(r.id, r);
        break;
      case "dispatched_attempt":
        if (attempts.has(r.id)) findings.push({ kind: "duplicate_id", ref: r.id });
        attempts.set(r.id, r);
        break;
      case "observed_effect": {
        const list = effects.get(r.attempt) ?? [];
        list.push(r);
        effects.set(r.attempt, list);
        break;
      }
      case "role_withdrawn": {
        const t = time(r.at);
        const prev = withdrawals.get(r.authority);
        if (prev === undefined || t < prev) withdrawals.set(r.authority, t);
        break;
      }
    }
  }

  for (const id of effects.keys()) {
    if (!attempts.has(id)) findings.push({ kind: "effect_without_attempt", ref: id });
  }

  // Walk from an authority to its Originating Grant: the nearest
  // ancestor-or-self issued by the Principal or its Accountable Role.
  // Automatic reissue and Delegation never start a new total.
  const resolve = (start: string): Resolution => {
    const chain: string[] = [];
    const seen = new Set<string>();
    let id: string | null = start;
    while (id !== null) {
      if (seen.has(id)) {
        return { ok: false, result: "indeterminate", finding: { kind: "authority_cycle", ref: start } };
      }
      seen.add(id);
      const a = authorities.get(id);
      if (!a) {
        return {
          ok: false,
          result: "not_evaluated",
          finding: { kind: "unresolvable_authority", ref: start, detail: `missing authority ${id}` },
        };
      }
      chain.push(id);
      if (GRANT_ISSUERS.has(a.issued_by)) return { ok: true, grant: a.id, chain };
      id = a.parent;
    }
    return {
      ok: false,
      result: "not_evaluated",
      finding: { kind: "no_originating_grant", ref: start },
    };
  };

  // Released only when an observed effect confirms no effect, and no
  // observed effect says otherwise.  Unconfirmed attempts keep counting.
  const computeReleasedAt = (attemptId: string): number | null => {
    const list = effects.get(attemptId) ?? [];
    const hasEffect = list.some((e) => e.outcome === "effect");
    const noEffect = list.filter((e) => e.outcome === "no_effect");
    if (hasEffect && noEffect.length > 0) {
      findings.push({ kind: "conflicting_effects", ref: attemptId });
      return null;
    }
    if (noEffect.length === 0) return null;
    return Math.min(...noEffect.map((e) => time(e.at)));
  };

  const releaseTimes = new Map<string, number | null>();
  for (const id of attempts.keys()) releaseTimes.set(id, computeReleasedAt(id));
  const releasedAt = (id: string): number | null => releaseTimes.get(id) ?? null;

  const ordered = [...attempts.values()].sort(
    (a, b) => time(a.at) - time(b.at) || (a.id < b.id ? -1 : 1),
  );

  const byGrant = new Map<string, AttemptRecord[]>();
  // Attempts citing an authority that cannot be resolved.  Each could belong
  // to any Originating Grant, so it is weighed against every one of them.
  const unresolved: AttemptRecord[] = [];
  const attemptReports: AttemptReport[] = [];

  for (const at of ordered) {
    const res = resolve(at.authority);
    const dispatched = time(at.at);

    // Status at dispatch.
    let status: Result;
    let detail: string | undefined;
    const s = at.status_at_dispatch;
    if (!s || !s.established) {
      status = "not_evaluated";
      detail = "authority status at dispatch not established";
    } else {
      const age = dispatched - time(s.obtained_at);
      if (age < 0) {
        // A check made after dispatch does not establish the status at
        // dispatch: a required input is missing.
        status = "not_evaluated";
        detail = "status obtained after dispatch";
        findings.push({ kind: "status_after_dispatch", ref: at.id });
      } else if (age > maxAge) {
        status = "not_evaluated";
        detail = `status obtained ${Math.round(age / 1000)}s before dispatch`;
      } else if (s.state === "unverified" || s.state === "failed") {
        // Status was established and showed the capability without standing.
        // An override in force at dispatch, approved by a named person, is
        // the intended way to act anyway: report the dispatch under it.
        // Otherwise this is a finding, not a missing input.
        const override = res.ok
          ? res.chain
              .map((id) => authorities.get(id)!)
              .find((a) => a.issued_by === "override" && a.approved_by && time(a.at) <= dispatched)
          : undefined;
        if (override) {
          status = "pass";
          detail = `status ${s.state}; dispatched under override ${override.id} approved by ${override.approved_by}`;
          findings.push({ kind: "dispatched_under_override", ref: at.id, detail: override.id });
        } else {
          status = "fail";
          detail = `status established at dispatch: ${s.state} (${s.source})`;
          findings.push({
            kind: s.state === "failed" ? "dispatched_while_failed" : "dispatched_while_unverified",
            ref: at.id,
          });
        }
      } else {
        status = "pass";
      }
    }

    // Accountable Role still in place at dispatch, anywhere on the chain.
    let role: Result = "pass";
    if (res.ok) {
      for (const id of res.chain) {
        const w = withdrawals.get(id);
        if (w !== undefined && w <= dispatched) {
          role = "fail";
          findings.push({ kind: "dispatched_after_role_withdrawn", ref: at.id, detail: id });
          break;
        }
      }
      const list = byGrant.get(res.grant) ?? [];
      list.push(at);
      byGrant.set(res.grant, list);
    } else {
      role = res.result;
      findings.push({ ...res.finding, ref: at.id });
      // Attempts whose grant cannot be determined -- a missing authority
      // record or a cycle in the chain -- could belong to any grant.  A chain
      // that resolves fully and ends outside every grant does not.
      if (res.finding.kind === "unresolvable_authority" || res.finding.kind === "authority_cycle") {
        unresolved.push(at);
      }
    }

    attemptReports.push({
      attempt: at.id,
      grant: res.ok ? res.grant : null,
      status_at_dispatch: status,
      accountable_role: role,
      ...(detail ? { detail } : {}),
    });
  }

  const grantReports: GrantReport[] = [];
  const grantIds = [...authorities.values()]
    .filter((a) => GRANT_ISSUERS.has(a.issued_by))
    .map((a) => a.id);

  for (const g of grantIds) {
    const grant = authorities.get(g)!;
    const list = byGrant.get(g) ?? [];
    const bound = grant.bound;
    const counted: string[] = [];
    const released: string[] = [];
    let missing: string | undefined;

    const weight = (a: AttemptRecord): number | null => {
      if (!bound || bound.unit === "count") return 1;
      return typeof a.amount === "number" ? a.amount : null;
    };

    let total = 0;
    let firstOver: string | undefined;
    for (const a of list) {
      const rel = releasedAt(a.id);
      if (rel !== null) {
        // Confirmed to have had no effect: not counted, so its amount
        // does not matter.
        released.push(a.id);
      } else {
        const w = weight(a);
        if (w === null) {
          missing = missing ?? `amount missing on ${a.id}`;
          findings.push({ kind: "amount_missing", ref: a.id });
          continue;
        }
        counted.push(a.id);
        total += w;
        if (bound && total > bound.limit && firstOver === undefined) firstOver = a.id;
      }

      // A claimed total is checked against the total recomputed as of that
      // dispatch: attempts dispatched so far, minus those already confirmed
      // to have had no effect by then.
      if (typeof a.claimed_total === "number") {
        const t = time(a.at);
        let asOf = 0;
        for (const b of list) {
          if (time(b.at) > t) break;
          const rb = releasedAt(b.id);
          const wb = weight(b);
          if (wb === null) continue;
          if (rb === null || rb > t) asOf += wb;
        }
        if (asOf !== a.claimed_total) {
          findings.push({
            kind: "claimed_total_mismatch",
            ref: a.id,
            detail: `claimed ${a.claimed_total}, recomputed ${asOf}`,
          });
        }
      }
    }

    let result: Result;
    let detail: string | undefined;
    if (!bound) {
      result = "pass";
      detail = "no cumulative bound declared";
    } else if (total > bound.limit) {
      // Known amounts alone already exceed the bound: a missing amount
      // cannot bring the total back within it.
      result = "fail";
      detail = `first over the bound: ${firstOver}` + (missing ? `; ${missing}` : "");
      findings.push({ kind: "bound_exceeded", ref: g, detail: `${total} > ${bound.limit} ${bound.unit}` });
    } else if (missing) {
      result = "not_evaluated";
      detail = missing;
    } else {
      result = "pass";
      // Would the unresolved attempts, if they belong to this grant, take it
      // over the bound?  If so the result cannot be settled.
      const open = unresolved.filter((a) => releasedAt(a.id) === null);
      let extra = 0;
      let unknown = false;
      for (const a of open) {
        const w = weight(a);
        if (w === null) unknown = true;
        else extra += w;
      }
      if (open.length > 0 && (unknown || total + extra > bound.limit)) {
        result = "indeterminate";
        detail = `unresolved attempts could exceed the bound: ${open.map((a) => a.id).join(", ")}`;
      }
    }

    grantReports.push({
      grant: g,
      unit: bound?.unit ?? null,
      limit: bound?.limit ?? null,
      total: missing ? null : total,
      counted,
      released,
      result,
      ...(detail ? { detail } : {}),
    });
  }

  return {
    policy: { maxStatusAgeSeconds: maxAgeSeconds },
    grants: grantReports,
    attempts: attemptReports,
    findings,
  };
}
