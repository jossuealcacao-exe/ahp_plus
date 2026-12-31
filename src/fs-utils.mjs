import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AhpError } from './errors.mjs';

export function now() {
  return new Date().toISOString();
}

export function compactTimestamp(date = new Date()) {
  return date.toISOString().replaceAll(/[-:.]/g, '').replace('Z', 'Z');
}

export function ensureDirectory(directory) {
  fs.mkdirSync(directory, { recursive: true });
}

export function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new AhpError(`Cannot read JSON ${file}: ${error.message}`, {
      code: 'INVALID_JSON',
      details: { file },
    });
  }
}

export function writeTextAtomic(file, content) {
  ensureDirectory(path.dirname(file));
  const temporary = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(5).toString('hex')}.tmp`,
  );
  try {
    fs.writeFileSync(temporary, content, { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(temporary, file);
  } catch (error) {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    throw error;
  }
}

export function writeJsonAtomic(file, value) {
  writeTextAtomic(file, `${JSON.stringify(value, null, 2)}\n`);
}

// The file appears complete or not at all, so another agent never reads half of it. A hard link is
// the one step that is both atomic and refuses to overwrite; a file system without them gets a
// plain exclusive write.
function createExclusive(file, content) {
  const temporary = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(5).toString('hex')}.tmp`,
  );
  try {
    fs.writeFileSync(temporary, content, { encoding: 'utf8', flag: 'wx' });
    fs.linkSync(temporary, file);
  } catch (error) {
    if (error.syscall !== 'link' || error.code === 'EEXIST') throw error;
    fs.writeFileSync(file, content, { encoding: 'utf8', flag: 'wx' });
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

export function writeJsonExclusive(file, value) {
  ensureDirectory(path.dirname(file));
  try {
    createExclusive(file, `${JSON.stringify(value, null, 2)}\n`);
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new AhpError(`Refusing to overwrite existing file ${file}`, {
        code: 'COLLISION',
      });
    }
    throw error;
  }
}

export function walkFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? walkFiles(target) : [target];
    });
}

export function walkJson(directory) {
  return walkFiles(directory).filter((file) => file.endsWith('.json'));
}

/** Every readable JSON object under a directory. A damaged file is left for `verify` to report. */
export function readJsonObjects(directory) {
  return walkJson(directory).flatMap((file) => {
    try {
      const value = readJson(file);
      return isJsonObject(value) ? [{ file, value }] : [];
    } catch {
      return [];
    }
  });
}

export function isJsonObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export function relativeUnix(parent, child) {
  return path.relative(parent, child).split(path.sep).join('/');
}

export function makeId(prefix) {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `${prefix}-${date}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function safeSegment(value, fallback = 'default') {
  const safe = String(value || fallback)
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9._-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
  return safe || fallback;
}
