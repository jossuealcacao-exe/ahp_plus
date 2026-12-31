import { invariant } from './errors.mjs';
import { readJsonObjects } from './fs-utils.mjs';

/**
 * Stops a claim that names no evidence, or names evidence this project does not have.
 * `rule` opens the message: what is claimed and the option that proves it.
 */
export function requireEvidence(repo, references, rule) {
  invariant(references.length > 0 && references.every((reference) => reference.startsWith('EVD-')),
    `${rule} with one or more EVD IDs`, {
      code: 'MISSING_EVIDENCE', details: { evidence_refs: references },
    });
  const usable = new Set(readJsonObjects(repo.paths.evidence)
    .filter(({ value }) => value.status !== 'INVALIDATED')
    .map(({ value }) => value.id));
  const missing = references.filter((reference) => !usable.has(reference));
  invariant(missing.length === 0, `${rule} with evidence this project has; missing or invalidated: ${missing.join(', ')}`, {
    code: 'MISSING_EVIDENCE', details: { evidence_refs: references, missing },
  });
}
