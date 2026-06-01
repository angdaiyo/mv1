import { pbkdf2Sync, randomBytes } from 'node:crypto';

const PASSWORD_HASH_ALGORITHM = 'pbkdf2-sha256';
const PASSWORD_HASH_ITERATIONS = 100000;
const GENERATED_PASSWORD_BYTES = 24;

function toBase64Url(buffer) {
  return Buffer.from(buffer)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function escapeSql(value) {
  return value.replace(/'/g, "''");
}

const [username, password] = process.argv.slice(2);

if (!username) {
  console.error('Usage: node apps/worker/scripts/make-admin-seed.mjs <username> [password]');
  process.exit(1);
}

const adminPassword = password || toBase64Url(randomBytes(GENERATED_PASSWORD_BYTES));
const salt = randomBytes(16);
const hash = pbkdf2Sync(adminPassword, salt, PASSWORD_HASH_ITERATIONS, 32, 'sha256');
const passwordHash = [
  PASSWORD_HASH_ALGORITHM,
  PASSWORD_HASH_ITERATIONS,
  toBase64Url(salt),
  toBase64Url(hash),
].join('$');
const now = new Date().toISOString();

console.log(
  `INSERT INTO admin_users (username, password_hash, created_at) VALUES ('${escapeSql(username)}', '${escapeSql(passwordHash)}', '${now}');`,
);

if (!password) {
  console.error('Generated admin credentials');
  console.error(`Username: ${username}`);
  console.error(`Password: ${adminPassword}`);
  console.error('Store this password now. It is not written to the database or repository.');
}
