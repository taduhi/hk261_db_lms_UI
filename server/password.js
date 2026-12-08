'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(password), salt, 64);
  return `scrypt:${salt.toString('hex')}:${key.toString('hex')}`;
}
async function verifyPassword(password, encoded) {
  const [algorithm, saltHex, keyHex, extra] = String(encoded || '').split(':');
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32,64}$/i.test(saltHex || '') || saltHex.length % 2 !== 0 || !/^[a-f0-9]{128}$/i.test(keyHex || '') || extra) return false;
  const actual = await scrypt(String(password), Buffer.from(saltHex, 'hex'), 64);
  return crypto.timingSafeEqual(actual, Buffer.from(keyHex, 'hex'));
}
module.exports = { hashPassword, verifyPassword };
