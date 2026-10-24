/**
 * FreedomOS - Future account/property data contracts (DOCUMENTATION ONLY).
 *
 * This module defines the PROPOSED shape of accounts, workspaces, properties,
 * and related records for a future milestone. Nothing here is wired into the
 * running application. There is no authentication, invitation, billing, or
 * security logic in this milestone, and none is simulated.
 *
 * The purpose is to pin down relationships now so the Freedom Library can be
 * built without foreclosing future options. See docs/contracts.md for the
 * narrative description and migration considerations.
 *
 * These are expressed as JSDoc typedefs plus frozen enums so that editors get
 * autocompletion and tests can assert the enums, without introducing any new
 * runtime behavior or dependency.
 */

/**
 * Conceptual roles within a workspace. Authorization for these roles MUST be
 * enforced server-side in a future milestone; the names here are contract-level
 * vocabulary only.
 * @readonly
 */
export const WORKSPACE_ROLES = Object.freeze(['owner', 'member', 'worker']);

/**
 * Sensitivity levels used to reason about which records a role may see. For
 * example, private financial information must NOT be exposed through ordinary
 * worker access. Enforcement is future and server-side.
 * @readonly
 */
export const DATA_SENSITIVITY = Object.freeze(['shared', 'restricted', 'private-financial']);

/**
 * @typedef {Object} User
 * @property {string} id                 Stable user id.
 * @property {string} displayName        Human-readable name.
 * @property {string|null} email         Optional; may be null for local-only use.
 * @property {string} createdAt          ISO timestamp.
 * @description A person. A user can exist WITHOUT any property or workspace;
 *   personal learning data (see LearningRecord) belongs to the user, not to a
 *   workspace, and is distinct from shared property records.
 */

/**
 * @typedef {Object} Workspace
 * @property {string} id                 Stable workspace id.
 * @property {string} name               Workspace name.
 * @property {string} ownerUserId        User id of the owner.
 * @property {string|null} primaryPropertyId  The single primary property, if set.
 * @property {string} createdAt          ISO timestamp.
 * @description A collaboration boundary. Initially a workspace has at most ONE
 *   primary property. Multiple members belong to one workspace via Membership.
 */

/**
 * @typedef {Object} Property
 * @property {string} id                 Stable property id.
 * @property {string} workspaceId        Owning workspace.
 * @property {string} name               Property name/label.
 * @property {string|null} locationNote  Optional free-text location note.
 * @property {boolean} isPrimary         True for the workspace's primary property.
 * @description A physical place managed within a workspace. One primary property
 *   per workspace in this initial contract; additional properties are a future
 *   consideration (see docs/contracts.md).
 */

/**
 * @typedef {Object} Membership
 * @property {string} id                 Stable membership id.
 * @property {string} workspaceId        Workspace the membership is in.
 * @property {string} userId             Member user id.
 * @property {('owner'|'member'|'worker')} role  Conceptual role.
 * @property {string} joinedAt           ISO timestamp.
 * @description Associates a user with a workspace under a role. A workspace has
 *   many memberships. Role governs future server-side authorization.
 */

/**
 * @typedef {Object} LearningRecord
 * @property {string} id                 Stable record id.
 * @property {string} userId             Owning user (PERSONAL, not workspace).
 * @property {string} articleId          Freedom Library article id.
 * @property {('viewed'|'in-progress'|'completed')} status
 * @property {string} updatedAt          ISO timestamp.
 * @description A user's personal learning history. Intentionally tied to a user
 *   and NOT to a workspace, keeping personal progress distinct from shared
 *   property records.
 */

/**
 * @typedef {Object} Project
 * @property {string} id                 Stable project id.
 * @property {string} workspaceId        Owning workspace.
 * @property {string} propertyId         Property the project relates to.
 * @property {string} title              Project title.
 * @property {('shared'|'restricted'|'private-financial')} sensitivity
 * @description Shared work on a property (e.g., building a bed, repairing a
 *   fence). Sensitivity marks whether, for example, cost details are private.
 */

/**
 * @typedef {Object} Resource
 * @property {string} id                 Stable resource id.
 * @property {string} workspaceId        Owning workspace.
 * @property {string} propertyId         Property the resource belongs to.
 * @property {string} name               Resource/equipment name.
 * @property {('shared'|'restricted'|'private-financial')} sensitivity
 * @description A shared asset such as equipment, tools, or stored materials.
 *   Purchase price or financial detail would be `private-financial` and must
 *   not be exposed through ordinary worker access in the future.
 */

/**
 * @typedef {Object} FieldRecord
 * @property {string} id                 Stable record id.
 * @property {string} workspaceId        Owning workspace.
 * @property {string} propertyId         Property observed.
 * @property {string} authorUserId       User who recorded the observation.
 * @property {string} note               Observation text (plain text).
 * @property {string} recordedAt         ISO timestamp.
 * @description A field journal entry: an observation tied to a property and an
 *   author, part of shared property records (distinct from personal
 *   LearningRecord data).
 */

// No runtime data or logic is exported beyond the enums above by design.
