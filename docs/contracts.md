# FreedomOS — Future Account & Property Data Contracts

> Status: **Documentation only.** None of these entities are implemented in
> Milestone 0.1. There is no authentication, invitation, billing, membership
> enforcement, or any simulated security in this codebase. This document records
> the proposed data relationships so the Freedom Library can be built now
> without foreclosing future choices.

The machine-readable counterpart (JSDoc typedefs + enums) lives in
[`src/accounts/contracts.js`](../src/accounts/contracts.js). That module exports
only two frozen enums (`WORKSPACE_ROLES`, `DATA_SENSITIVITY`) and no behavior.

## Entities

| Entity | Belongs to | Purpose |
| --- | --- | --- |
| **User** | — | A person. Can exist with no property or workspace. |
| **Workspace** | owner `User` | Collaboration boundary; holds one primary property initially. |
| **Property** | `Workspace` | A physical place being managed. |
| **Membership** | `Workspace` + `User` | Associates a user with a workspace under a role. |
| **LearningRecord** | `User` | Personal learning history (not workspace-scoped). |
| **Project** | `Workspace` + `Property` | Shared work on a property. |
| **Resource** | `Workspace` + `Property` | Shared asset/equipment/materials. |
| **FieldRecord** | `Workspace` + `Property` + author `User` | Field journal observation. |

## Relationships

```
User (1) ──owns──> (0..n) Workspace
Workspace (1) ──has──> (0..1) Property          # one PRIMARY property initially
Workspace (1) ──has──> (1..n) Membership
Membership (n) ──for──> (1) User                # a User may have many Memberships
User (1) ──authors──> (0..n) LearningRecord     # PERSONAL, not shared
Property (1) ──has──> (0..n) Project
Property (1) ──has──> (0..n) Resource
Property (1) ──has──> (0..n) FieldRecord
LearningRecord (n) ──references──> (1) Article   # Freedom Library article id
```

## Required properties of the model

1. **A user can exist without a property.** `User` has no required link to a
   `Workspace` or `Property`. Someone can read the Freedom Library and keep a
   personal `LearningRecord` history with no property at all.
2. **One primary property per workspace initially.** `Workspace.primaryPropertyId`
   points at a single `Property` with `isPrimary = true`. Supporting multiple
   properties per workspace is a deliberate future step (see Migration).
3. **Multiple members per workspace.** Many `Membership` rows reference one
   `Workspace`. Each carries a `role` from `WORKSPACE_ROLES`.
4. **Personal data is distinct from shared data.** `LearningRecord` is keyed by
   `userId` only and never by `workspaceId`. Shared property records
   (`Project`, `Resource`, `FieldRecord`) are keyed by `workspaceId` +
   `propertyId`. The two never mix, so leaving a workspace never erases personal
   learning history, and a worker never gains personal data of other users.

## Roles (conceptual)

`WORKSPACE_ROLES = ['owner', 'member', 'worker']`

- **owner** — full control of the workspace and its property records.
- **member** — family/trusted member; broad access to shared records.
- **worker** — limited access to shared operational records only.

These are vocabulary for a future authorization layer, not permissions that
exist today.

## Data sensitivity and financial privacy

`DATA_SENSITIVITY = ['shared', 'restricted', 'private-financial']`

`Project` and `Resource` carry a `sensitivity` field. Records marked
`private-financial` (for example, purchase prices, income, or cost accounting)
**must not be exposed through ordinary worker access** in a future milestone.

> **Authorization must be enforced server-side.** Any future client-side role
> handling is a convenience only. The authoritative check — including hiding
> `private-financial` data from workers — belongs on the server. This document
> does not describe a client-enforced security model, and none is implemented.

## Migration considerations (future)

- **Multiple properties per workspace.** The initial one-primary-property rule
  is modeled with `Workspace.primaryPropertyId` plus `Property.isPrimary`.
  Moving to many properties means relaxing the "at most one" constraint and
  adding a property selector in the UI; existing records already carry
  `propertyId`, so most data needs no reshaping.
- **Article content versioning.** `LearningRecord` references an `articleId`;
  because articles carry `contentVersion`, a future record could also capture
  the version a user studied, enabling "this article has been updated" prompts.
- **Schema version for stored account data.** When persistence is introduced,
  stored records should carry a schema version (mirroring the article
  `schemaVersion`) so migrations can detect and upgrade old data safely.
- **Authentication/identity.** `User.id` is intended to be stable and provider-
  independent so that whatever identity system is chosen later can map onto it
  without rewriting learning or property history.
- **Separation of stores.** Keeping personal (`LearningRecord`) and shared
  (property) records in distinct tables/collections from the start makes future
  per-store access policies and backups simpler.

## Explicitly out of scope for Milestone 0.1

- Authentication, sign-in, sessions, or tokens.
- Invitations or onboarding flows.
- Billing or subscriptions.
- Any enforcement of roles or sensitivity (real or simulated).
