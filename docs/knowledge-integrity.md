# FreedomOS Knowledge Integrity Policy

Status: **implemented through Milestone 0.2B for the local reader**. Milestone
0.2A defines the contracts and decision rules; Milestone 0.2B applies one awaited
publication-aware projection to every local reader discovery and article route.

## Source identity and source verification

A source identity names a stable source and an exact revision. Identity answers
“which material?”; verification answers “what was checked about that exact
revision, by whom, when, and with what result?” They are separate records.

An unresolved placeholder preserves a legacy source description without
pretending that a real work, author, URL, edition, or revision has been located.
A placeholder can be referenced while research is pending, but it can never
qualify as verified supporting evidence. Verification is represented only by an
explicit successful check tied to an exact real-source revision. FreedomOS does
not infer verification from a title, URL, source type, or availability.

Checks are append-only audit history. For each exact source revision and check
type, the latest timestamped record is effective; a later failed result
supersedes an earlier pass for that same conclusion. Equal timestamps for the
same conclusion are ambiguous and invalid. Inconclusive or failed checks do not
automatically revoke unrelated check types. Every effective outcome is included
in the article fingerprint approval basis.

A verification check may also be explicitly revoked with a later revocation
timestamp and reason. The record remains in audit history and in the fingerprint
basis, but a revoked pass cannot qualify evidence.

Availability and standing are also distinct from verification. A source can be
available but retracted, unavailable but previously verified, or subject to a
correction or concern. Active blocking notices prevent publication eligibility.

## Claims and evidence

Article claims have stable IDs and point to stable content-block IDs. An evidence
link names a claim, an exact source revision, and an explicit relationship such
as `supports`, `contradicts`, `contextualizes`, or `derived-from`. Mere proximity
in a bibliography is not evidence of support.

Claim assessments record the current evidence conclusion separately from links.
Unassessed, unsupported, or disputed claims block publication. Assessments may
reference assessment-review records, but those references are not approvals by
themselves. Duplicate identities and dangling claim, block, source, check, and
review references are invalid.

The complete source dependency set is the union of declared source references
and evidence-linked exact revisions. Validation requires every evidence-linked
revision to be declared, and this one dependency definition is used for
fingerprinting, source-condition checks, and publication eligibility.

## Editorial review and publication

Editorial state (`draft`, `in-review`, `reviewed`) describes review progress.
Publication state (`unpublished`, `published`, `withdrawn`) is a separate,
deliberate decision. Review never publishes an article automatically.

Review records are scoped to `editorial`, `evidence`, or `safety` and bind to an
exact article ID, content version, integrity fingerprint, and review-policy
version. Material content changes therefore produce a different fingerprint and
require new approvals. Revoked approvals do not count. Historical decisions and
their reasons remain in the record.

For one reviewer, scope, and exact article revision, the latest decision is
effective. A later `changes-requested` supersedes that reviewer's earlier
approval; an unrevoked outstanding blocking decision prevents publication even
if another reviewer approves the same scope. Equal decision timestamps are
ambiguous and invalid. Revocations must occur after the decision they revoke.

Low-risk material requires active editorial and evidence approvals. Moderate,
elevated, and high-risk material also requires safety approval. Elevated and
high-risk safety approval must come from a reviewer distinct from the reviewers
whose approvals satisfy the other required scopes. A reviewer cannot be counted
twice to meet an independence requirement.

The public reader will initially show no articles until approved. High-risk
actionable procedures remain ineligible for publication throughout Milestone
0.2. A withdrawn exact revision cannot be republished. Publication is also
blocked by unassessed safety, blocking source/evidence conditions, mismatched
versions or fingerprints, missing approvals, and unresolved claim assessments.
Public deployment eventually requires an approved-only static export; serving
the development application is not a publication-safe deployment mechanism.

## Safety classifications and domain tags

Every article has an explicit safety classification: `unassessed`, `low`,
`moderate`, `elevated`, or `high`, plus an actionable-procedure flag and domain
tags. Domain tags identify relevant review expertise; they are not a safety
rating. Migration defaults to `unassessed`, never guesses a risk level, and
therefore cannot make legacy content publication-eligible.

## Schema version and content version

`schemaVersion` describes the data shape and migration contract. `contentVersion`
identifies an author-declared revision of the educational material. Migrating a
record from schema 1 to schema 2 does not claim that its educational wording
changed, so the three seed articles remain at content version 1.

The integrity fingerprint covers the exact educational revision, claims,
evidence relationships, safety classification, referenced source revisions and
effective verification-check history, and review-policy version. Editorial and publication
decisions are deliberately excluded so decisions can be appended without
changing the content being decided upon.

`authorizePublication()` is the sole authoritative public authorization
boundary. It validates the complete article, evidence bundle, relationships,
editorial records, and histories; recomputes the SHA-256 fingerprint; checks
stored state against derived state; evaluates effective checks and reviews; and
fails closed. Lower-level `*Policy` helpers are not final publication authority.

## Traditional knowledge

Traditional-knowledge claims require explicit attribution metadata and sharing
restrictions. If the legacy material does not identify a community or permission
terms, migration records that attribution and restrictions are unresolved; it
does not invent them. Attribution acknowledges provenance but does not prove
efficacy, safety, universality, or permission to redistribute restricted
knowledge.

Traditional-knowledge sources additionally require provenance context and an
explicit sharing status. `permitted` sharing requires an applicable permission
statement; `restricted` or `unknown` sharing blocks affected publication.
An explicit permission statement is retained for provenance and audit, but it
does not override a structured `restricted` or `unknown` sharing status in
Milestone 0.2A.
Documentation of a practice may support provenance through a `derived-from`
relationship when permission exists, but it is never treated automatically as
scientific support for efficacy.

## Reviewer references and authentication limitation

Reviewer and contributor references in this local prototype are labels, not
authenticated identities. The rules can detect repeated labels and enforce
record-level independence, but cannot prove that two labels represent different
people or that a named person made a decision. Public deployment will require an
authenticated, auditable review system; authentication is outside Milestone
0.2A.

## Compatibility boundary

The public reader projection contains only exact revisions authorized through
`authorizePublication()`. The three migrated drafts therefore do not appear in
public mode. A deliberate editorial preview is available only when the actual
application origin is loopback; it remains visibly marked as unpublished and
unverified and never changes publication records.

Client-side projection is **not** a confidentiality or deployment boundary. The
development JavaScript bundle still contains unpublished article and source
records, so this repository must not be represented as safe for public hosting.
An approved-only static export remains a separately gated future deployment step.
No production deployment is provided by Milestone 0.2B.