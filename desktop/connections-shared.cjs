'use strict';
// Loopback host + validation helpers shared by the connections-*.cjs modules. Moved out of connections.cjs unchanged (STRUCT-WIRING-03); connections.cjs still exports everything.

const LOOPBACK = '127.0.0.1';

// ---- validation helpers: reject bad input/output, never clamp ----
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const targetKey = (nodeId, paramId) => JSON.stringify([nodeId, paramId]);

function exactKeys(obj, keys, name) {
  if (!isPlainObject(obj)) throw new TypeError(`${name} must be an object`);
  for (const k of Object.keys(obj)) {
    if (!keys.includes(k)) throw new TypeError(`${name} has unexpected field "${k.slice(0, 64)}"`);
  }
  for (const k of keys) if (!Object.hasOwn(obj, k)) throw new TypeError(`${name} is missing "${k}"`);
}

function boundedString(v, max, name) {
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) {
    throw new TypeError(`${name} must be a non-empty string of at most ${max} characters`);
  }
  return v;
}

function unitValue(v, name) {
  if (!isFiniteNumber(v) || v < 0 || v > 1) throw new RangeError(`${name} must be a finite number in [0, 1]`);
  return v;
}
module.exports = { LOOPBACK, isPlainObject, isFiniteNumber, targetKey, exactKeys, boundedString, unitValue };
