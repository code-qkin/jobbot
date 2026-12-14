import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
if (existsSync('.env.local')) {
  console.log('Configuration already exists. No changes made.');
} else {
  const password = randomBytes(18).toString('base64url');
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  writeFileSync('.env.local', `OWNER_PASSWORD_HASH=${salt}:${hash}\nSESSION_SECRET=${randomBytes(32).toString('hex')}\n`);
  writeFileSync('LOCAL_LOGIN.txt', `Local dashboard password: ${password}\nKeep this file private. It is excluded from Git.\n`);
  console.log('Local credentials created. Your password is in LOCAL_LOGIN.txt.');
}
