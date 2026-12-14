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
    API->>DB: Load active user and current roles
    API->>Redis: Atomic Lua rotation (verify old, create new, delete old)
    API-->>Client: New accessToken + rotated HttpOnly refreshToken cookie
```

A refresh token is single-use. After the user lookup succeeds, one Redis Lua script atomically verifies the old session, creates the replacement session with its TTL and deletes the old session. If the database lookup fails, the old session remains valid. If two requests use the same refresh token concurrently, only one can rotate it; the other receives HTTP 401 and does not clear the refresh cookie, so it cannot erase the cookie issued by the successful response. The frontend should nevertheless use a single-flight refresh mechanism to avoid unnecessary concurrent requests.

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

Google OAuth uses a one-time state value stored in Redis and an HTTP-only `googleOAuthState` cookie (`SameSite=Lax`) to validate the callback and prevent callback replay. Passport then authenticates the Google profile. The service requires a verified email, links an existing account by that email or creates a new account with the default `user` role. Inactive accounts are rejected.

After successful authentication, the callback creates a short-lived one-time code, stores its hash in Redis, sets the code in an HTTP-only `googleOAuthCode` cookie and redirects to `{FRONTEND_URL}/auth/callback`. The React callback route should call `POST /api/v1/auth/oauth/exchange` with credentials included. The API consumes the one-time code and returns an access token while setting the normal refresh-token cookie. The exchange code is not exposed in a URL or to frontend JavaScript.

The backend callback URL is configured with `GOOGLE_CALLBACK_URL` and must match the URL registered in the Google Cloud OAuth client. The frontend and backend must remain same-site for the current Strict refresh and exchange cookie policy.

## Environment variables

- `JWT_SECRET`: access-token signing secret.
- `REFRESH_TOKEN_SECRET`: separate refresh-token signing secret.
- `TOKEN_EXPIRY`: access-token lifetime (recommended: `15m`).
- `REFRESH_TOKEN_EXPIRY`: refresh-token lifetime (default configuration: `7d`).
- `FRONTEND_URL`: frontend origin used by CORS and Origin validation.
- `GOOGLE_CALLBACK_URL`: backend Google OAuth callback URL registered with Google.

Production startup rejects default/example secrets, secrets shorter than 32 characters and identical access/refresh secrets. Use independently generated random values and do not commit real environment files.
