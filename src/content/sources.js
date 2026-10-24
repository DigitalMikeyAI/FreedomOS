/** Conservatively migrated source registry. All six legacy descriptions remain unresolved. */

function placeholder(id, title) {
  return {
    id,
    revision: 1,
    kind: 'placeholder',
    sourceType: 'unresolved',
    title,
    provenance: {
      description: 'Migrated verbatim from a schema-version-1 article source description.',
    },
    bibliographic: {
      authors: [],
      publisher: null,
      publicationDate: null,
      url: null,
      identifiers: [],
    },
    limitations: [
      'The underlying source has not been identified.',
      'This placeholder is not verified supporting evidence.',
    ],
    availability: { status: 'unknown', notices: [] },
    standing: { status: 'unassessed', notices: [] },
    traditionalKnowledge: null,
  };
}

export const sources = [
  placeholder(
    'permaculture-site-observation-placeholder',
    'Observation and site assessment practices in permaculture design',
  ),
  placeholder(
    'soil-water-conservation-extension-placeholder',
    'Introductory soil and water conservation guidance (public extension material)',
  ),
  placeholder(
    'soil-texture-feel-extension-placeholder',
    'Soil texture-by-feel method (public extension guidance)',
  ),
  placeholder(
    'soil-health-extension-placeholder',
    'Introductory soil health indicators (public extension material)',
  ),
  placeholder(
    'permaculture-principles-placeholder',
    'Introductory overview of permaculture design principles',
  ),
  placeholder(
    'permaculture-ethics-primary-source-placeholder',
    'Commonly cited permaculture ethics (summary, pending verification of primary source)',
  ),
];

/** No verification checks exist at migration time. */
export const sourceChecks = [];

export const evidenceBundle = Object.freeze({ sources, checks: sourceChecks });

export default sources;