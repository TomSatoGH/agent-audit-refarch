# AI Audit Reference Architecture for Post-Hoc Agent Accountability

This is the working area for the individual Internet-Draft
"AI Audit Reference Architecture for Post-Hoc Agent Accountability"
(draft-sato-agent-accountability-refarch).

* [Editor's copy](https://TomSatoGH.github.io/agent-audit-refarch/)
* [Datatracker page](https://datatracker.ietf.org/doc/draft-sato-agent-accountability-refarch/)
* [Compare editor's copy to the latest submitted version](https://TomSatoGH.github.io/agent-audit-refarch/#go.draft-sato-agent-accountability-refarch.diff)
* [Reference verifier and test vectors](verifier/)

The draft defines how records of an agent's delegated actions are produced,
protected, and verified after the fact, so that the principal an agent acts
for, and each counterparty, can hold evidence that a third party can check.
It is scoped to post-hoc accountability, not real-time enforcement, and is
meant to be implementable now with published building blocks.

## Contributing

Discussion of the draft's content happens in this repository's issues.
Before contributing, read the [guidelines](CONTRIBUTING.md): everything
posted here is a Contribution to the IETF under BCP 78 and BCP 79.

Open issues listed in Appendix B of the draft are tracked as GitHub issues.

## Building the draft

Formatted text and HTML versions of the draft can be built using `make`.

```sh
$ make
```

Command line usage requires that you have the necessary software installed.
See [the instructions](https://github.com/martinthomson/i-d-template/blob/main/doc/SETUP.md).
