import { digestObject } from './canonical-json.mjs';

export function seal(object) {
  const value = {
    ...object,
    integrity: {
      algorithm: 'sha256',
      canonicalization: 'ahp-canonical-json-v1',
      digest: null,
    },
  };
  value.integrity.digest = digestObject(value);
  return value;
}

/** Every event a continuity event declares as its predecessor: its parent, then any merged branch. */
export function causalParents(event) {
  const causal = event?.causal;
  const parent = causal?.parent_event_id
    ? [{ event_id: causal.parent_event_id, fingerprint: causal.parent_fingerprint }]
    : [];
  const merged = Array.isArray(causal?.merge_parents) ? causal.merge_parents : [];
  return [...parent, ...merged.filter((item) => item?.event_id)];
}

export function verifySeal(object) {
  if (!object?.integrity) return false;
  const expected = digestObject({
    ...object,
    integrity: { ...object.integrity, digest: null },
  });
  return object.integrity.algorithm === 'sha256'
    && object.integrity.canonicalization === 'ahp-canonical-json-v1'
    && object.integrity.digest === expected;
}
