# Gmail connection setup

This implementation uses Google OAuth and the Gmail REST API. No new npm package is required: Node crypto handles authenticated encryption and PKCE; native fetch handles token exchange and account verification. Next.js provides routes and HTTP-only cookies; SQLite persists encrypted credentials and single-use attempts.

## Local configuration

1. Create a Google Cloud project and enable the Gmail API.
2. Configure Google Auth Platform consent settings for a private app and add your Gmail address as a test user where testing mode applies.
3. Create a Web application OAuth client. Register exactly `http://127.0.0.1:3000/api/gmail/callback` as its redirect URI.
4. In the ignored `.env.local`, set `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_EXPECTED_EMAIL` and `GMAIL_ENCRYPTION_KEY` using `.env.example` as the reference. Do not paste secrets into chat or commit them.
5. Generate the encryption key locally: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Store the output as `GMAIL_ENCRYPTION_KEY`. Retain this key to decrypt existing credentials; key rotation requires reconnecting until a rotation tool is added.
6. Restart the app, sign in, and open `/gmail`. Connect the configured Gmail account using Google's consent screen.

## Files and flow

- `lib/gmail-oauth.ts`: configuration validation, OAuth URL, PKCE challenge, encryption, single-use state, token exchange and account verification.
- `app/api/gmail/connect/route.ts`: authenticated, same-origin POST that starts consent.
- `app/api/gmail/callback/route.ts`: validates browser binding and original session, consumes state once, and stores encrypted refresh credentials.
- `app/gmail/page.tsx`: private connection page.
- `tests/gmail-oauth.test.ts`: synthetic encryption, state, expiry, replay and wrong-account checks.

Flow: owner login → Connect Gmail → Google consent → callback validation → account check → encrypted refresh token in SQLite.

Only `gmail.readonly` is requested. The recent-inbox page refreshes a short-lived access token on the server, fetches at most 20 messages carrying the `INBOX` label, and renders sender, subject, date, unread state and Gmail's short snippet. Message bodies are not downloaded or persisted. Short-lived access tokens are cached only in server memory until shortly before expiry; the encrypted refresh token remains in SQLite. Obvious categories are assigned locally from headers and snippets; ambiguous messages can use the configured Groq fast model, capped at five calls per refresh. Groq receives only the same metadata shown on the page, and classifications are advisory. Voyage embeddings and reranking are reserved for the later opportunity-matching stage. Draft creation, sending and deleting are not implemented in this step. There is no database cutover or import. OAuth attempts expire after ten minutes. Remove the app's access in your Google account to revoke authorization; an in-app disconnect tool is follow-up work.

## Official references

- [Google web-server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Gmail scope reference](https://developers.google.com/workspace/gmail/api/auth/scopes)
- [OAuth security best practices](https://developers.google.com/identity/protocols/oauth2/resources/best-practices)

Google testing-mode refresh-token expiry and restricted-scope verification requirements depend on app configuration. Check Google's current guidance before public release.
