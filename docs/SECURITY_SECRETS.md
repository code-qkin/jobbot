# Secret storage runbook

Encrypting credentials in the database is good and is already used for the Gmail refresh token. Encryption protects a stolen database, but it does not protect the data if an attacker can read both the database and the decryption key. The key must live outside the database, source code and backups. Google explicitly requires OAuth tokens to be encrypted at rest; OWASP recommends authenticated encryption such as AES-256-GCM and keeping keys separate from encrypted data.

## Local setup

1. Copy `.env.example` to `.env.local` and keep `.env.local` ignored by Git.
2. Generate a 32-byte key: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Put that 64-character hex value in `GMAIL_ENCRYPTION_KEY`.
4. Keep `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `GROQ_API_KEY`, `VOYAGE_API_KEY`, and `DATABASE_URL` in `.env.local` only. Never paste them into source files, logs, tickets or chat.
5. Restart the app after changing secrets. The application decrypts only when a provider call needs the value.
6. Back up the SQLite database and the encryption key separately. A database backup without the key cannot restore Gmail access; a key without the database contains no credentials.

## What is encrypted and what is hashed

- Gmail refresh tokens and future OAuth credentials: reversible AES-256-GCM encryption because the provider needs the original value.
- Session tokens and passwords: one-way hashes because the original value is never needed.
- API keys: AES-256-GCM encryption when stored in the database; the raw key is supplied through a secret manager or environment at runtime.
- CVs and email bodies: private storage and access controls; encryption at the storage/database layer is still required, but application logs must never include their contents.

## Hosted setup

1. Use managed PostgreSQL encryption at rest and encrypted backups.
2. Put the application encryption key in a secret manager or KMS, separate from PostgreSQL.
3. Grant the web process only the permission to decrypt the required secret; do not expose keys to browser code or queue payloads.
4. Use TLS for database and provider connections.
5. Rotate keys by writing new ciphertext with a key version, reading old versions during a migration window, then retiring the old key after verification.
6. Revoke and replace provider credentials if a key, database, backup or runtime environment is exposed.
7. Test restore with both the database backup and the separately stored key before relying on the backup.

The current V1 implementation encrypts Gmail refresh tokens locally. PostgreSQL/KMS integration, key-version rotation and a disconnect/revoke UI remain later tasks.
