// Record shapes used by the reference verifier.  These are an illustrative
// encoding of the records draft-sato-agent-accountability-refarch requires
// (Sections 4.1, 4.1.1 and 4.4).  The draft defines what records must
// contain, not their encoding; this encoding is for testing only.

/** Who issued an authority. */
export type Issuer =
  | "principal" // the Principal itself
  | "accountable_role" // the Accountable Role of an organizational Principal
  | "standing_policy" // issued automatically, without a new grant
  | "delegator" // a Delegation from an Agent to another agent
  | "override"; // an override approved by a named person; never a new grant

/** A Cumulative Bound declared by a Mandate (Section 4.1.1). */
export interface Bound {
  /** "count", or "spend:<currency>", or any other declared unit. */
  unit: string;
  limit: number;
}

/**
 * A grant, Delegation, credential or session.  Every authority is recorded
 * as an Authorization Transition.  An authority issued by the Principal or
 * its Accountable Role is an Originating Grant and starts a new total; any
 * other authority derives from its parent and shares the parent's total.
 */
export interface AuthorityRecord {
  type: "authority";
  id: string;
  parent: string | null;
  issued_by: Issuer;
  at: string;
  /** Declared on an Originating Grant only. */
  bound?: Bound;
  /** For an organizational Principal (Section 4.1). */
  accountable_role?: string;
  /** The person who approved an override.  Required for issued_by "override". */
  approved_by?: string;
}

/** Withdrawal of the Accountable Role (Section 4.1.1). */
export interface RoleWithdrawnRecord {
  type: "role_withdrawn";
  authority: string;
  at: string;
}

/** How the status of authority was known at dispatch (Section 4.1.1). */
export type StatusAtDispatch =
  | {
      established: true;
      source: string;
      obtained_at: string;
      /**
       * What the established status showed.  "unverified": the capability
       * had no current passing record, as in a verification lease in its
       * UNVERIFIED state.  "failed": a completed check went against it.
       * Absent means in good standing.
       */
      state?: "current" | "unverified" | "failed";
    }
  | { established: false };

/** A dispatched attempt (Section 4.4). */
export interface AttemptRecord {
  type: "dispatched_attempt";
  id: string;
  authority: string;
  at: string;
  /** Weight against a spend bound; a count bound counts 1 per attempt. */
  amount?: number;
  status_at_dispatch?: StatusAtDispatch;
  /** A total asserted by the producer.  Checked, never relied on. */
  claimed_total?: number;
}

/** An observed effect, confirmed independently of the Agent (Section 4.4). */
export interface EffectRecord {
  type: "observed_effect";
  attempt: string;
  outcome: "effect" | "no_effect";
  at: string;
}

export type RecordEntry =
  | AuthorityRecord
  | RoleWithdrawnRecord
  | AttemptRecord
  | EffectRecord;
