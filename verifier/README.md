# Reference verifier and test vectors

A small, dependency-free verifier for the Cumulative Bound and
status-at-dispatch rules in Section 4.1.1 of
draft-sato-agent-accountability-refarch, with language-neutral test vectors.

The verifier computes every total from the records. It never relies on a
counter kept by the Agent or the Operator: a claimed total is only compared
with the recomputed one.

The record encoding here is illustrative. The draft says what records must
contain, not how they are encoded.

## Run

Requires Node.js 22.18 or later (TypeScript runs directly, no build step).

```sh
npm test                                   # run all vectors
npm run verify -- test/vectors/05-automatic-reissue-does-not-reset.json
npm run digest -- test/vectors/05-automatic-reissue-does-not-reset.json
```

## Rules implemented

| Rule (Section 4.1.1) | Vectors |
|---|---|
| A dispatched attempt counts from dispatch until confirmed to have had no effect | 03, 04, 08 |
| The total is computed from records; a claimed total is checked, not trusted | 05 |
| Automatic reissue under standing policy does not reset the total | 05 |
| Only a new grant by the Principal or its Accountable Role starts a new total | 06 |
| Delegations and parallel sub-agents count against one Originating Grant | 07 |
| Exceeding the bound is a finding (preventing it is out of scope) | 02, 03, 05, 07 |
| Status at dispatch: not established, too old, or obtained after dispatch, is `not_evaluated` | 09 |
| Status established at dispatch but showing the capability unverified or failed is a finding, `fail` | 18 |
| The same status with an override, approved by a named person, in force at dispatch is reported under the override | 23 |
| Withdrawal of the Accountable Role is a transition of its own | 10 |
| An attempt whose grant cannot be determined (missing authority or a cycle) is `not_evaluated`; a grant it could take over its bound is `indeterminate` | 11 |
| An attempt stays counted while any observed effect shows an effect; a conflict is a finding | pending |
| An observed effect with no recorded attempt is a finding | pending |
| A missing amount under a spend bound is a finding; `fail` if the known amounts already exceed the bound, otherwise `not_evaluated` | pending |

Results use the terms of draft-mih-sato-agent-accountability-composition:
`pass`, `fail`, `not_evaluated`, `indeterminate`.

## Test vector format

Each file in `test/vectors/` is one JSON object:

* `records`: the input, a list of records (see `src/records.ts`).
* `records_sha256`: SHA-256 of the JCS (RFC 8785) form of `records`, so that
  another implementation can confirm it read the same input.
* `options`: verifier options, if any (`maxStatusAgeSeconds`, default 300).
  The verifier states the value it applied in the `policy` field of its
  report, so two reports reached under different policies can be told apart.
* `expected`: the results another implementation should reach.
  * `grants`: per Originating Grant, the `total` and `result`, and where given
    the `counted` and `released` attempts.
  * `attempts`: per attempt, the fields listed.
  * `findings`: the full list of findings, as `kind:ref`, in any order.

An implementation in another language interoperates when, for every vector,
it computes the same digest and reaches the same expected results.

## License

BSD-3-Clause. See [LICENSE](LICENSE).
