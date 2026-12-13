# Authentication Overview

MyHives uses short-lived access JWTs and rotating refresh JWTs. The access token is returned in the JSON response and kept in frontend memory. The refresh token is stored in an HTTP-only cookie and is never exposed to frontend JavaScript.

## Authentication components

- **AuthController**: registers and authenticates users, issues access/refresh tokens, rotates refresh sessions, revokes sessions on logout and returns the current profile.
- **UserService**: contains user lookup and Google-account linking logic.
- **UserRepository**: loads users and their current role associations from PostgreSQL through Sequelize.
- **Authentication middleware**: validates bearer access tokens, checks the Redis blacklist, loads the current user and current roles from PostgreSQL, and populates `req.currentUser`.
- **Redis**: stores active refresh-session identifiers with TTL and hashed access-token blacklist entries.

## Token responsibilities

| Token | Transport | Storage | Purpose |
|---|---|---|---|
| Access token | JSON response; sent as `Authorization: Bearer` | Frontend memory only | Authorizes API requests; short-lived (default 15 minutes) |
| Refresh token | HTTP-only `refreshToken` cookie | Browser cookie + active session identifier in Redis | Obtains a replacement access token and rotates itself |

The access token is signed with `JWT_SECRET`. The refresh token is signed with the distinct `REFRESH_TOKEN_SECRET`. Refresh tokens contain a unique JWT ID (`jti`) that identifies their Redis session.

## Local login and refresh flow

```mermaid
sequenceDiagram
    autonumber
    participant Client as React client
    participant API as Express API
    participant DB as PostgreSQL
    participant Redis as Redis

    Client->>API: POST /auth/login (email, password; credentials included)
    API->>DB: Find user with current roles
    DB-->>API: User and roles
    API->>API: Verify password and active status
    API->>Redis: Store refresh_session:{jti} with TTL
    API-->>Client: accessToken in JSON + HttpOnly refreshToken cookie

    Client->>API: Protected request (Authorization: Bearer accessToken)
    API->>Redis: Check hashed access-token blacklist key
    API->>DB: Load active user and current roles
    API-->>Client: Protected resource response

    Note over Client,API: When access token expires
    Client->>API: POST /auth/refresh-token (credentials included)
    API->>API: Verify refresh JWT signature and expiry
    API->>Redis: GETDEL refresh_session:{jti}
    API->>DB: Load active user and current roles
    API->>Redis: Store new refresh_session:{jti} with TTL
    API-->>Client: New accessToken + rotated HttpOnly refreshToken cookie
```

A refresh token is single-use. Redis `GETDEL` consumes the old session identifier atomically; replaying the old token returns HTTP 401. The frontend should ensure only one refresh request is in flight at a time, so concurrent API failures do not race to refresh the same cookie.

## Logout flow

```mermaid
sequenceDiagram
    participant Client as React client
    participant API as Express API
    participant Redis as Redis

    Client->>API: POST /auth/logout (credentials included; bearer token if available)
    API->>API: Validate Origin when present
    API->>Redis: Revoke refresh session identified by cookie
    API->>Redis: Blacklist hash of valid access token until expiry
    API-->>Client: 200 OK + clear refreshToken cookie
```

Logout is idempotent and does not require an unexpired access token. Redis failures during revocation are returned as server errors rather than being reported as a successful logout.

## Browser security and CORS

- Refresh cookie: `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`; `Secure` is enabled in production.
- Refresh and logout requests validate the browser `Origin` against `FRONTEND_URL`, when an Origin header is supplied.
- The Express CORS configuration allows the configured frontend origin and credentials.
- The current cookie configuration assumes frontend and backend are same-site. Cross-site deployments require a separately designed CSRF strategy before using `SameSite=None`.
- Browser requests for login, refresh and logout must include credentials. Protected API requests must send the access token in the Authorization header.

## Active users and roles

Login rejects inactive users. Every protected request loads the current user and role associations from PostgreSQL; inactive accounts are rejected and role changes take effect immediately rather than waiting for an existing JWT to expire.

## Google OAuth

Google OAuth currently uses Passport to authenticate the Google profile. The service requires a verified email, links an existing account by that email or creates a new account with the default `user` role. The callback issues the same access/refresh credentials as local login.

The callback still returns a JSON response rather than redirecting to a React route with a one-time handoff. A dedicated SPA callback/exchange flow remains to be implemented before Google sign-in can be treated as a complete React frontend experience. The callback URL is currently hard-coded in `src/config/passport.ts` for local development.

## Environment variables

- `JWT_SECRET`: access-token signing secret.
- `REFRESH_TOKEN_SECRET`: separate refresh-token signing secret.
- `TOKEN_EXPIRY`: access-token lifetime (recommended: `15m`).
- `REFRESH_TOKEN_EXPIRY`: refresh-token lifetime (default configuration: `7d`).
- `FRONTEND_URL`: frontend origin used by CORS and Origin validation.

Production startup rejects default/example secrets, secrets shorter than 32 characters and identical access/refresh secrets. Use independently generated random values and do not commit real environment files.
