'use strict';

function readConfig(env = process.env) {
  const required = ['DB_HOST', 'DB_USER', 'DB_NAME', 'SESSION_SECRET'];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  if (String(env.SESSION_SECRET).length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters.');
  const port = Number(env.PORT || 3000);
  const dbPort = Number(env.DB_PORT || 3306);
  const allowPublicKeyRetrieval = env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === '1';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.');
  if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) throw new Error('DB_PORT must be a valid TCP port.');
  if (allowPublicKeyRetrieval && !['127.0.0.1', 'localhost', '::1'].includes(env.DB_HOST)) {
    throw new Error('DB_ALLOW_PUBLIC_KEY_RETRIEVAL=1 is allowed only for a loopback MySQL host.');
  }
  return {
    env: env.NODE_ENV || 'development', port,
    db: { host: env.DB_HOST, port: dbPort, user: env.DB_USER, password: env.DB_PASSWORD || '', database: env.DB_NAME, allowPublicKeyRetrieval },
    sessionSecret: env.SESSION_SECRET,
    sessionMaxAgeMs: Number(env.SESSION_MAX_AGE_MS || 28800000),
    schemaKind: env.TV6_SCHEMA_KIND || 'demo',
    schemaFile: env.DB_SCHEMA_FILE || '.schema.local.json',
    allowPlaintextSeedPasswords: env.ALLOW_PLAINTEXT_SEED_PASSWORDS === '1',
  };
}
module.exports = { readConfig };
