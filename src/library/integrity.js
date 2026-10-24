/** Deterministic canonical serialization and SHA-256 article fingerprints. */

import {
  effectiveVerificationChecks,
  referencedSourceRevisionKeys,
  sourceRevisionKey,
} from './evidence.js';

function canonicalize(value, path, seen) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`${path}: numbers must be finite`);
    if (Object.is(value, -0)) throw new TypeError(`${path}: negative zero is ambiguous in JSON`);
    return value;
  }
  if (typeof value === 'undefined') throw new TypeError(`${path}: undefined is not JSON-compatible`);
  if (typeof value === 'bigint' || typeof value === 'symbol' || typeof value === 'function') {
    throw new TypeError(`${path}: value is not JSON-compatible`);
  }
  if (seen.has(value)) throw new TypeError(`${path}: cyclic values are not supported`);
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getOwnPropertySymbols(value).length > 0) {
        throw new TypeError(`${path}: symbol-keyed properties are not JSON-compatible`);
      }
      const extraKeys = Object.keys(value).filter((key) => {
        if (!/^(0|[1-9]\d*)$/.test(key)) return true;
        const index = Number(key);
        return !Number.isSafeInteger(index) || index >= value.length || String(index) !== key;
      });
      if (extraKeys.length > 0) {
        throw new TypeError(`${path}: arrays cannot have named properties`);
      }
      const output = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) throw new TypeError(`${path}[${index}]: sparse arrays are not supported`);
        output.push(canonicalize(value[index], `${path}[${index}]`, seen));
      }
      return output;
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError(`${path}: only plain objects are supported`);
    }
    if (Object.getOwnPropertySymbols(value).length > 0) {
      throw new TypeError(`${path}: symbol-keyed properties are not JSON-compatible`);
    }
    const output = Object.create(null);
    for (const key of Object.keys(value).sort()) {
      Object.defineProperty(output, key, {
        value: canonicalize(value[key], `${path}.${key}`, seen),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return output;
  } finally {
    seen.delete(value);
  }
}

export function canonicalSerialize(value) {
  return JSON.stringify(canonicalize(value, '$', new Set()));
}

function exactReferencedSources(article, evidenceBundle) {
  const sourceKeys = referencedSourceRevisionKeys(article);
  return [...sourceKeys].sort().map((key) => {
    const source = (evidenceBundle.sources ?? []).find(
      (candidate) => sourceRevisionKey(candidate?.id, candidate?.revision) === key,
    );
    if (!source) throw new Error(`Unknown source revision ${key}`);
    return source;
  });
}

export function buildArticleIntegrityPayload(article, evidenceBundle) {
  if (!article || typeof article !== 'object') throw new TypeError('article: required object');
  if (!evidenceBundle || typeof evidenceBundle !== 'object') {
    throw new TypeError('evidenceBundle: required object');
  }
  const sources = exactReferencedSources(article, evidenceBundle);
  const effectiveChecks = sources.flatMap((source) =>
    effectiveVerificationChecks(source, evidenceBundle),
  );
  return {
    article: {
      id: article.id,
      contentVersion: article.contentVersion,
      title: article.title,
      summary: article.summary,
      primaryCategory: article.primaryCategory,
      categories: article.categories,
      tags: article.tags,
      topic: article.topic,
      experienceLevel: article.experienceLevel,
      learningObjectives: article.learningObjectives,
      content: article.content,
      traditionalMethods: article.traditionalMethods,
      modernMethods: article.modernMethods,
      safetyConsiderations: article.safetyConsiderations,
      relatedArticleIds: article.relatedArticleIds,
      relatedToolIds: article.relatedToolIds,
      claims: article.claims,
      evidenceLinks: article.evidenceLinks,
      claimAssessments: article.claimAssessments.map(({ reviewRecordIds: _reviewRecordIds, ...assessment }) =>
        assessment,
      ),
      safetyClassification: article.safetyClassification,
      sourceReferences: article.sourceReferences,
      reviewPolicyVersion: article.reviewPolicyVersion,
    },
    sourceRevisions: sources,
    effectiveChecks,
  };
}

async function sha256Hex(value) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('SHA-256 requires Web Crypto subtle.digest support');
  }
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Browser hashing is asynchronous because Web Crypto returns a Promise. Node 20+
 * exposes the same Web Crypto API, so one implementation is deterministic in
 * both environments without a weak fallback.
 */
export async function fingerprintArticle(article, evidenceBundle) {
  return sha256Hex(canonicalSerialize(buildArticleIntegrityPayload(article, evidenceBundle)));
}