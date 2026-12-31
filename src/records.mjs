import fs from 'node:fs';
import path from 'node:path';
import {
  CERTAINTY_LEVELS,
  EVIDENCE_TYPES,
  ID_PREFIXES,
  RECORD_KINDS,
  STATUS_BY_KIND,
  TERMINAL_STATUSES,
} from './constants.mjs';
import { csv } from './args.mjs';
import { AhpError, invariant } from './errors.mjs';
import { requireEvidence } from './evidence.mjs';
import { makeId, now, readJsonObjects, relativeUnix, writeJsonAtomic, writeJsonExclusive } from './fs-utils.mjs';
import { seal } from './integrity.mjs';
import { damageNotice, preflightWrite, recordFile } from './preflight.mjs';
import { documentVersion, projectId, repository } from './state.mjs';

const DEFAULT_STATUS = Object.freeze({
  decision: 'PROPOSED',
  task: 'OPEN',
  bug: 'OPEN',
  risk: 'OPEN',
  qa: 'NOT_RUN',
  requirement: 'PROPOSED',
  evidence: 'OBSERVED',
});

export function actorFrom(options = {}) {
  return {
    name: String(options.actor || 'AI agent'),
    platform: String(options.platform || 'unknown'),
    model: String(options.model || 'unknown'),
  };
}

function assertCommon(kind, options) {
  invariant(options.title, '--title is required', { code: 'INVALID_ARGUMENT' });
  const status = String(options.status || DEFAULT_STATUS[kind]);
  const confidence = String(options.confidence || 'UNVERIFIED');
  const allowedStatuses = [...(STATUS_BY_KIND[kind] || [])];
  invariant(STATUS_BY_KIND[kind]?.has(status), `Invalid ${kind} status ${status}. Allowed values: ${allowedStatuses.join(', ')}`, {
    code: 'INVALID_STATUS', details: { kind, value: status, allowed: allowedStatuses },
  });
  invariant(CERTAINTY_LEVELS.includes(confidence), `Invalid confidence ${confidence}. Allowed values: ${CERTAINTY_LEVELS.join(', ')}`, {
    code: 'INVALID_CONFIDENCE', details: { value: confidence, allowed: CERTAINTY_LEVELS },
  });
  if (kind === 'decision' && status === 'ACCEPTED') {
    invariant(['VERIFIED', 'USER_CONFIRMED'].includes(confidence), 'Accepted decisions require VERIFIED or USER_CONFIRMED confidence', { code: 'INVALID_CONFIDENCE' });
  }
  return { status, confidence };
}

function directoryFor(repo, kind) {
  if (kind === 'evidence') return repo.paths.evidence;
  const plural = kind === 'qa' ? 'qa' : `${kind}s`;
  return path.join(repo.paths.records, plural);
}

// A note written by hand can lack what every view prints. `verify` names it; the views leave it out.
function isPresentable(record) {
  return ['id', 'kind', 'title', 'status'].every((key) => typeof record[key] === 'string');
}

export function allRecords(repoOrInput = '.') {
  const repo = typeof repoOrInput === 'string' ? repository(repoOrInput) : repoOrInput;
  return [...readJsonObjects(repo.paths.records), ...readJsonObjects(repo.paths.evidence)]
    .map(({ file, value: record }) => ({ file, record }))
    .filter(({ record }) => isPresentable(record))
    .sort((left, right) => String(right.record.updated_at || '').localeCompare(String(left.record.updated_at || '')));
}

export function findRecord(repoOrInput, id) {
  return allRecords(repoOrInput).find(({ record }) => record.id === id) || null;
}

// An accepted decision never changes again, so its content can be sealed when it is written.
function sealAccepted(record) {
  return record.kind === 'decision' && record.status === 'ACCEPTED' ? seal(record) : record;
}

function requireVerifiedSource(repo, sourceRefs, kind) {
  requireEvidence(repo, sourceRefs.filter((reference) => reference.startsWith('EVD-')), `A VERIFIED ${kind} requires --source`);
}

/** Matches the state file of one record, found by name or, when it was named by hand, by content. */
function isRecordFile(input, id) {
  const repo = repository(input);
  const hit = findRecord(repo, id);
  const located = hit && relativeUnix(repo.stateRoot, hit.file);
  return (file) => file === located || file.endsWith(`/${id}.json`);
}

export function createRecord(input, kind, options = {}) {
  invariant(RECORD_KINDS.includes(kind), `Invalid record kind ${kind}`, { code: 'INVALID_KIND' });
  const { repo, damaged } = preflightWrite(input, options, `record:${kind}`, { reads: () => false });
  const { status, confidence } = assertCommon(kind, options);
  const sourceRefs = csv(options.source);
  if (kind === 'qa' && status === 'PASS') requireEvidence(repo, sourceRefs, 'PASS QA requires --source');
  if (status === 'VERIFIED' || confidence === 'VERIFIED') requireVerifiedSource(repo, sourceRefs, kind);
  const timestamp = now();
  const id = makeId(ID_PREFIXES[kind]);
  const record = sealAccepted({
    schema_version: documentVersion(repo),
    id,
    kind,
    project_id: projectId(repo, options.project),
    title: String(options.title),
    description: String(options.description || ''),
    status,
    confidence,
    created_at: timestamp,
    updated_at: timestamp,
    actor: actorFrom(options),
    source_refs: sourceRefs,
    base_commit: repo.git.commit,
    tags: csv(options.tags),
  });
  const file = path.join(directoryFor(repo, kind), `${id}.json`);
  writeJsonExclusive(file, record);
  return { ...record, file: path.relative(repo.repoRoot, file).split(path.sep).join('/'), ...damageNotice(damaged) };
}

export function createEvidence(input, options = {}) {
  const { repo, damaged } = preflightWrite(input, options, 'evidence', { reads: () => false });
  const { status, confidence } = assertCommon('evidence', options);
  invariant(options.type && EVIDENCE_TYPES.includes(options.type), `Invalid evidence type ${options.type || 'missing'}. Allowed values: ${EVIDENCE_TYPES.join(', ')}`, {
    code: 'INVALID_EVIDENCE_TYPE', details: { value: options.type || null, allowed: EVIDENCE_TYPES },
  });
  invariant(options.locator, '--locator is required', { code: 'INVALID_ARGUMENT' });
  invariant(options.result !== undefined, '--result is required', { code: 'INVALID_ARGUMENT' });
  const timestamp = now();
  const id = makeId(ID_PREFIXES.evidence);
  const record = {
    schema_version: documentVersion(repo),
    id,
    kind: 'evidence',
    project_id: projectId(repo, options.project),
    title: String(options.title),
    description: String(options.description || ''),
    status,
    confidence,
    created_at: timestamp,
    updated_at: timestamp,
    observed_at: String(options['observed-at'] || timestamp),
    actor: actorFrom(options),
    source_refs: csv(options.source),
    base_commit: repo.git.commit,
    tags: csv(options.tags),
    evidence_type: String(options.type),
    locator: String(options.locator),
    result: options.result,
    limitations: String(options.limitations || ''),
    artifact_sha256: options.sha256 ? String(options.sha256) : null,
    exit_code: options['exit-code'] === undefined ? null : Number(options['exit-code']),
  };
  const file = path.join(repo.paths.evidence, `${id}.json`);
  writeJsonExclusive(file, record);
  return { ...record, file: path.relative(repo.repoRoot, file).split(path.sep).join('/'), ...damageNotice(damaged) };
}

export function listRecords(input, kind = null, options = {}) {
  const repo = repository(input);
  let records = allRecords(repo).map(({ record }) => record);
  if (kind) records = records.filter((record) => record.kind === kind);
  if (options.status) records = records.filter((record) => record.status === options.status);
  if (options.active) records = records.filter((record) => !TERMINAL_STATUSES.has(record.status));
  return { project_id: projectId(repo), kind: kind || 'all', count: records.length, records };
}

export function closeRecord(input, id, options = {}) {
  const { repo, damaged } = preflightWrite(input, options, `record:${id}`, { reads: isRecordFile(input, id) });
  const hit = findRecord(repo, id);
  invariant(hit, `Record not found: ${id}`, { code: 'NOT_FOUND', exitCode: 2 });
  invariant(!(hit.record.kind === 'decision' && hit.record.status === 'ACCEPTED'),
    'Accepted decisions are immutable; use supersede', { code: 'IMMUTABLE_RECORD', exitCode: 2 });
  const allowed = STATUS_BY_KIND[hit.record.kind];
  const status = String(options.status || (hit.record.kind === 'bug' ? 'CLOSED' : 'COMPLETED'));
  invariant(allowed?.has(status) && TERMINAL_STATUSES.has(status), `Status ${status} is not a terminal ${hit.record.kind} status`, { code: 'INVALID_STATUS' });
  const updated = {
    ...hit.record,
    status,
    updated_at: now(),
    closed_at: now(),
    closed_by: actorFrom(options),
    close_base_commit: repo.git.commit,
    close_reason: String(options.reason || ''),
  };
  writeJsonAtomic(hit.file, updated);
  return { ...updated, ...damageNotice(damaged) };
}

export function supersedeDecision(input, id, options = {}) {
  const existingRepo = repository(input);
  const existing = findRecord(existingRepo, id);
  invariant(existing?.record.kind === 'decision', `Decision not found: ${id}`, { code: 'NOT_FOUND', exitCode: 2 });
  invariant(options.title, '--title is required', { code: 'INVALID_ARGUMENT' });
  const status = options.accept ? 'ACCEPTED' : 'PROPOSED';
  const confidence = String(options.confidence || (options.accept ? 'USER_CONFIRMED' : 'UNVERIFIED'));
  const { repo, damaged } = preflightWrite(input, options, `decision:${id}`, { reads: isRecordFile(input, id) });
  if (status === 'ACCEPTED') invariant(['VERIFIED', 'USER_CONFIRMED'].includes(confidence), 'Accepted decisions require verified authority', { code: 'INVALID_CONFIDENCE' });
  const sourceRefs = csv(options.source);
  if (confidence === 'VERIFIED') requireVerifiedSource(repo, sourceRefs, 'decision');
  const timestamp = now();
  const replacement = sealAccepted({
    schema_version: documentVersion(repo),
    id: makeId(ID_PREFIXES.decision),
    kind: 'decision',
    project_id: projectId(repo),
    title: String(options.title),
    description: String(options.description || ''),
    status,
    confidence,
    created_at: timestamp,
    updated_at: timestamp,
    actor: actorFrom(options),
    source_refs: sourceRefs.length ? sourceRefs : [id],
    base_commit: repo.git.commit,
    tags: csv(options.tags),
    supersedes: id,
  });
  const file = recordFile(repo, 'decision', replacement.id);
  writeJsonExclusive(file, replacement);
  return { ...replacement, ...damageNotice(damaged) };
}
