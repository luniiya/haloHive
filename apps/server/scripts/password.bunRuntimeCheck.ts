// Run with `bun scripts/password.bunRuntimeCheck.ts`: release server binaries are Bun-compiled, so check
// that password.ts picks Bun.password and that Bun and Node hashes verify on both sides.
import { hashPassword, needsRehash, verifyPassword } from '../sources/app/auth/password';

if (typeof (globalThis as { Bun?: unknown }).Bun === 'undefined') {
  throw new Error('password.bunRuntimeCheck must run under Bun');
}

const phc = await hashPassword('bun-runtime-check');
if (!phc.startsWith('$argon2id$v=19$m=19456,t=2,p=1$')) throw new Error(`unexpected PHC: ${phc}`);
if (needsRehash(phc)) throw new Error('fresh Bun hash should not need rehash');
if (!(await verifyPassword('bun-runtime-check', phc))) throw new Error('Bun hash did not verify');
if (await verifyPassword('bun-runtime-checK', phc)) throw new Error('wrong password verified');

// Written by node:crypto.argon2 (16-byte salt, 32-byte tag).
const nodePhc = '$argon2id$v=19$m=1024,t=1,p=1$c29tZXNhbHRzb21lc2FsdA$FiU+I6KbINfHoMBfkVDnS6qmzxgy7cg41IT8JQoCvvk';
if (!(await verifyPassword('password', nodePhc))) {
  throw new Error('Node-written hash did not verify under Bun');
}

console.log('password bun runtime check: ok');
