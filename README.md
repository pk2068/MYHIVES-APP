# MYHIVES-APP

Node.js / Express 5 / TypeScript REST API for managing beekeeping data: users, apiary locations, hives, major inspections and hive inspections.

This README describes the HTTP API currently implemented in this branch. It distinguishes implemented behavior from known incomplete features so that a frontend client does not depend on unsupported assumptions.

## Technology

- Runtime: Node.js
- API: Express 5 with TypeScript
- Database: PostgreSQL
- ORM: Sequelize 6 with sequelize-typescript models
- Authentication: JWT bearer access token, bcrypt password hashing and Redis token blacklist
- Validation: Joi
- Tests: Vitest and Supertest
- Other infrastructure: Redis

## Run locally

The API base URL used by the local development setup is:

    http://localhost:3000/api/v1

The frontend origin defaults to http://localhost:5173.

Create an empty PostgreSQL database and execute the root-level `myhives_db_schema.sql` file while connected to that database. This is the single canonical schema definition for both development and integration testing. It creates tables, keys, constraints, indexes and timestamp triggers; it does not delete data and does not insert application records. Never execute it against a database that already contains application tables.

Start the development database and Redis containers, seed the lookup values, create the initial administrator if needed, then start the API:

    npm install
    npm run dev:docker:up
    npm run db:seed:lookups

Set these three values in your uncommitted .env file before creating the first administrator:

    INITIAL_ADMIN_EMAIL=your-admin-email@example.com
    INITIAL_ADMIN_USERNAME=your-admin-username
    INITIAL_ADMIN_PASSWORD=use-a-unique-password-of-at-least-12-characters

Then run the administrator bootstrap once:

    npm run db:seed:admin
    npm run dev

The server listens on the configured PORT (3000 by default). The API health check is GET /api/v1/health.

Environment values are loaded from .env for normal development and .env.test for integration tests. Configure database connection values, Redis, JWT secrets, frontend origin and OAuth credentials in the appropriate local environment file. Do not commit environment files or credentials.

Development configuration contains example fallback JWT signing secrets and emits warnings when they are used. Production startup rejects default, weak or identical JWT signing secrets. Set JWT_SECRET and REFRESH_TOKEN_SECRET to independent, strong random values before deploying.

Important environment variables include PORT, FRONTEND_URL, DATABASE_URL or the DB_* settings, REDIS_URL, JWT_SECRET, REFRESH_TOKEN_SECRET, TOKEN_EXPIRY, REFRESH_TOKEN_EXPIRY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL and (for the explicit bootstrap command only) INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_USERNAME and INITIAL_ADMIN_PASSWORD.

## Authentication

### Authentication endpoints

All paths in this table are relative to `/api/v1`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | /auth/register | Public | Register a local user |
| POST | /auth/login | Public | Authenticate with email and password; issue access and refresh tokens |
| GET | /auth/me | Authenticated | Retrieve the current user's profile |
| PUT | /auth/me | Authenticated | Update the current user's profile |
| POST | /auth/logout | Public/idempotent | Revoke the refresh session represented by the cookie and blacklist a supplied access token |
| POST | /auth/refresh-token | Refresh cookie | Rotate the refresh token and issue a new access token |
| GET | /auth/google-login | Public | Start Google OAuth |
| GET | /auth/google-login/callback | OAuth callback | Validate Google OAuth state and redirect to the frontend with a short-lived HTTP-only exchange cookie |
| POST | /auth/oauth/exchange | Short-lived OAuth exchange cookie | Consume the one-time Google OAuth code and issue access/refresh credentials |

Registration requires username, email and password. Passwords must contain at least six characters. Registration creates the user but does not log the user in automatically. A new local or Google account is assigned the default `user` role.

### Access-token authentication

A successful local login returns a JSON response containing `success`, `message`, `accessToken` and `user`. The access token is short-lived; the default configured lifetime is 15 minutes. It is returned only in the response body and is not stored in a cookie.

Protected API requests must send:

    Authorization: Bearer <access-token>

The frontend should keep the access token in application memory and should not persist it in localStorage or sessionStorage. Successful login, refresh and Google OAuth exchange responses use this JSON shape (the refresh token is deliberately absent):

    {
      "success": true,
      "message": "Logged in successfully!",
      "accessToken": "<short-lived-access-jwt>",
      "user": { "id": "<uuid>", "username": "<username>", "email": "<email>", "roles": ["user"] }
    }

The API authentication middleware validates the JWT, checks the Redis access-token blacklist, then loads the current user and current roles from PostgreSQL. Therefore, a deactivated user is rejected and role changes take effect on the next protected request.

### Refresh-token session

Login also issues a separate refresh JWT. The refresh token is stored only in an HTTP-only cookie named `refreshToken`; it is not returned in the JSON body and must not be read by frontend JavaScript.

Cookie attributes:

- `HttpOnly`: JavaScript cannot read the refresh token.
- `SameSite=Strict`: the browser restricts cross-site cookie sending.
- `Secure`: enabled in production.
- `Path=/api/v1/auth`: the cookie is sent only to authentication endpoints.
- Expiration: controlled by `REFRESH_TOKEN_EXPIRY` (default configuration: 7 days).

The refresh token includes a unique JWT ID (`jti`). On login, the backend stores the corresponding active session in Redis. The frontend calls `POST /auth/refresh-token` when the access token expires, using `credentials: 'include'`. The backend validates the signature and expiry, loads the active user and current roles from PostgreSQL, then uses one atomic Redis Lua script to verify the old session, create the replacement session and consume the old session. A transient PostgreSQL failure therefore does not consume the existing refresh session. The new refresh token replaces the cookie. A refresh token is single-use; replaying a token that has already been rotated returns HTTP 401. If two requests try to refresh the same token concurrently, exactly one succeeds; the rejected request does not clear the cookie set by the successful request. The frontend should still use a single-flight refresh mechanism to avoid unnecessary concurrent requests.

The frontend must use credentialed requests for login, refresh and logout, and must send the access token in the Authorization header for protected API requests. The configured `FRONTEND_URL` is checked against the request Origin on login, refresh, logout and OAuth code exchange. Requests without an Origin header are permitted for non-browser clients.

The current cookie policy assumes that frontend and backend are same-site (for example, two localhost ports in development or subdomains of the same registrable domain in production). If they are deployed on different sites, do not simply change cookie settings to `SameSite=None`; introduce and verify a dedicated CSRF protection strategy first.

### Logout and revocation

`POST /auth/logout` is idempotent and does not require an unexpired access token. It attempts to revoke the refresh session identified by the HTTP-only cookie, blacklists a valid supplied bearer access token in Redis until its expiry, clears the refresh cookie using the same path and attributes, and returns success. This allows a user to log out even after the access token has expired.

A refresh token that has been rotated, logged out, expired or removed from Redis cannot be used to obtain another access token.

### Google OAuth

Google OAuth uses a one-time state value stored in Redis and an HTTP-only state cookie to protect the callback against login-CSRF and callback replay. The callback URL is configured through `GOOGLE_CALLBACK_URL`.

After Passport verifies the Google profile, the backend requires a verified email, links an existing account by that email or creates a new account with the default `user` role. Inactive accounts are rejected. The backend then creates a short-lived one-time OAuth exchange code, stores its hash in Redis, places the code in a short-lived HTTP-only cookie and redirects the browser to:

    {FRONTEND_URL}/auth/callback

The React callback route should call `POST /api/v1/auth/oauth/exchange` with `credentials: 'include'`. The backend consumes the one-time code, issues an access token in the JSON response and sets the normal HTTP-only refresh cookie. The exchange code is never exposed in the URL or to frontend JavaScript. The frontend should then navigate away from its callback route.

Configure `GOOGLE_CALLBACK_URL` to match the callback URL registered in the Google Cloud OAuth client. The default is the local development callback:

    http://localhost:3000/api/v1/auth/google-login/callback

### Authentication environment variables

- `JWT_SECRET`: signing secret for access tokens.
- `REFRESH_TOKEN_SECRET`: separate signing secret for refresh tokens.
- `TOKEN_EXPIRY`: access-token lifetime; recommended value is `15m`.
- `REFRESH_TOKEN_EXPIRY`: refresh-token lifetime; default configuration is `7d`.
- `FRONTEND_URL`: exact frontend origin used by CORS and login/refresh/logout/OAuth exchange Origin validation.
- `GOOGLE_CALLBACK_URL`: backend Google OAuth callback URL registered with Google.

Production startup rejects missing/default JWT secrets, secrets shorter than 32 characters, and identical access/refresh secrets. Use independently generated random secrets and never commit real environment files.

## Roles and access rules

The API uses four application roles: user, admin, vet and spectator.

| Role | Location information | Hives and inspections | Writes |
|---|---|---|---|
| user | Can read full details of all apiary locations, including address, country, coordinates, notes/description, owner identity and active-hive count | Can read only hives and inspections in locations owned by that user | Can create locations and create/update/delete hives and inspections in their own locations; cannot delete locations |
| admin | Full access to all locations | Full access to all hives and inspections across locations | Can create/update/delete locations, hives and inspections; can administer users, user-role assignments and metadata |
| vet | Can read full details of all apiary locations | Read-only access to hives and inspections across locations | Read-only; cannot create, update or delete these resources |
| spectator | Can read only the restricted location projection described below | Cannot access individual hives or inspection data | No write access |

A regular user can discover other beekeepers' apiary locations and see all location details. This includes the stored address and coordinates. This location visibility does not grant access to another beekeeper's individual hive records or inspections.

For a regular user, individual hives and inspection data are accessible only when the parent location belongs to the authenticated user. Admin and vet can cross location ownership boundaries for reads. Vet remains read-only even when the account also has the user role; admin is the write-capable privileged role.

The spectator-only projection contains exactly these location fields:

- id
- userId
- ownerUsername
- activeHiveCount

A spectator does not receive the address, coordinates, country, description/notes or individual hive and inspection data. If an account has spectator together with user, admin or vet, the controller applies the higher non-spectator location projection.

The activeHiveCount field is an aggregate count of records where hives.is_active = TRUE. It is not a list of hive records.

## API endpoints

Unless a route is marked Public, it requires a valid bearer token and the role/ownership access described below. All endpoints are relative to /api/v1.

### Health

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /health | Public | Returns the API health status |

The current response is an object containing status and message.

### Apiary locations

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /locations | user, admin | Create a location for the authenticated user |
| GET | /locations | user, admin, vet, spectator | List all locations with a role-appropriate projection |
| GET | /locations/map | admin, vet, spectator | Return map data; currently mock/test data only |
| GET | /locations/:locationId | user, admin, vet, spectator | Retrieve one location with a role-appropriate projection |
| PUT | /locations/:locationId | Owner user, admin | Update a location |
| DELETE | /locations/:locationId | admin | Delete a location |

Location creation requires the following body fields:

| Field | Validation |
|---|---|
| name | Required string, 3–100 characters |
| address | Required string, 5–255 characters |
| latitude | Required number from -90 to 90 |
| longitude | Required number from -180 to 180 |
| notes | Optional string, up to 500 characters; null and empty string are accepted |
| country | Optional string, up to 100 characters; null and empty string are accepted |

PUT /locations/:locationId accepts optional name, address, latitude, longitude, notes, country and is_active fields. Setting is_active to false deactivates the location's currently active hives in the same database transaction. Setting it back to true reactivates only hives that were automatically deactivated by that location; hives already inactive for independent reasons remain inactive. The route validates the location UUID and checks ownership for a regular user.

Location response property names are mapped for the API. The database notes field is returned as description. Full location responses include id, userId, name, address, country, latitude, longitude, description, createdAt and updatedAt. The shared location list and detail responses also include ownerUsername and activeHiveCount.

GET /locations returns a response wrapper with success, message and locations. GET /locations/:locationId returns success, message and location. Spectators receive only the four restricted fields described in the Roles section.

#### Map endpoint limitation

GET /locations/map currently returns hard-coded mock/test records. It is not backed by PostgreSQL and must not be used as the source of real apiary locations. This route currently allows admin, vet and spectator, but not the regular user role. Regular users can obtain actual location coordinates from GET /locations.

### Hives

Hive routes are nested under a location.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /locations/:locationId/hives | Owner user, admin, vet | List hives in the location |
| POST | /locations/:locationId/hives | Owner user, admin | Create a hive in the location |
| GET | /locations/:locationId/hives/:hive_id | Owner user, admin, vet | Retrieve one hive in the location |
| PUT | /locations/:locationId/hives/:hive_id | Owner user, admin | Update a hive in the location |
| DELETE | /locations/:locationId/hives/:hive_id | Owner user, admin | Delete one hive in the location |
| DELETE | /locations/:locationId/hives | Owner user, admin | Delete all hives in the location |

A hive creation body requires:

    {
      "hive_name": "A-01",
      "description": "First hive",
      "is_active": true
    }

The location ID is taken from the URL, not from the request body. The fields hive_name and description must each contain 2–50 and 2–200 characters respectively; is_active must be a boolean. Updates accept optional hive_name, description and is_active fields.

The nested route checks that the hive belongs to the location in the URL. A regular user must also own that location. Admin and vet can read across owners; vet cannot write.

### Major inspections

A major inspection belongs to a location.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /locations/:locationId/major-inspections | Owner user, admin | Create a major inspection |
| GET | /locations/:locationId/major-inspections | Owner user, admin, vet | List major inspections for a location |
| GET | /locations/:locationId/major-inspections/:majorInspectionId | Owner user, admin, vet | Retrieve one major inspection |
| PUT | /locations/:locationId/major-inspections/:majorInspectionId | Owner user, admin | Update a major inspection |
| DELETE | /locations/:locationId/major-inspections/:majorInspectionId | Owner user, admin | Delete a major inspection |

Creation requires an ISO-formatted inspection_date. general_notes is optional, nullable and limited to 1,000 characters. Updates accept the same fields optionally.

The location ID and majorInspectionId are validated as UUID v4 route parameters on single-record operations. A major inspection ID must belong to the location in the URL. Vet can read major inspections but cannot create, update or delete them.

### Hive inspections

Hive inspections are nested under a major inspection.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections | Owner user, admin | Create a hive inspection |
| GET | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections | Owner user, admin, vet | List inspections for a major inspection |
| GET | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections/:hiveInspectionId | Owner user, admin, vet | Retrieve one hive inspection |
| PUT | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections/:hiveInspectionId | Owner user, admin | Update one hive inspection |
| DELETE | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections/:hiveInspectionId | Owner user, admin | Delete one hive inspection |

Creation requires these body fields:

| Field | Validation |
|---|---|
| hive_id | Required UUID |
| inspection_time | Required time string in 24-hour hour:minute format |
| colony_health_status_id | Required integer |
| num_chambers | Required integer, at least 1 |
| brood_chambers_count | Required integer, at least 1 |
| supers_count | Required integer, at least 0 |
| queen_status_id | Required integer |

Additional optional fields are brood_frames_count, brood_percentage, approx_honey_weight_kg, drone_comb_frames_count, drone_comb_percentage, sugar_feed_added, sugar_feed_quantity_kg, queen_excluder_present, num_varroa_mites_found, varroa_treatment_id, varroa_treatment_dosage, raising_new_queen, queen_cell_age_days, queen_cell_status_id and other_notes. The create schema applies numeric ranges to several of these fields, for example brood_percentage and drone_comb_percentage are limited to 0–100.

The hive and major inspection must both belong to the location identified by locationId. A regular user must own that location. A duplicate hive-inspection relationship within the same major inspection is reported as HTTP 409.

The update schema allows changes to inspection details but does not expose hive_id or major_inspection_id as update fields. The parent location and major inspection in the URL are checked when the record is read, updated or deleted.

Vet can list and retrieve hive inspections but cannot create, update or delete them. The delete-by-ID route returns HTTP 204 on success.

### Hive inspection history

A hive's inspection history is also available directly under the hive resource:

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /locations/:locationId/hives/:hive_id/inspections | Owner user, admin, vet | Retrieve the inspection history for one hive |

Optional query parameters:

| Parameter | Meaning |
|---|---|
| startDate=YYYY-MM-DD | Include inspections on or after this calendar date |
| endDate=YYYY-MM-DD | Include inspections on or before this calendar date |

Both filters are optional and inclusive. If neither is supplied, the complete history is returned. If both are supplied, endDate must be on or after startDate. Invalid calendar dates, including impossible dates such as 2026-02-30, are rejected with HTTP 400.

Examples:

    GET /api/v1/locations/{locationId}/hives/{hive_id}/inspections
    GET /api/v1/locations/{locationId}/hives/{hive_id}/inspections?startDate=2026-01-01
    GET /api/v1/locations/{locationId}/hives/{hive_id}/inspections?startDate=2026-01-01&endDate=2026-06-30

An existing hive with no inspections returns an empty data array. The response wrapper contains message and data. A regular user can retrieve history only for a hive in their own location. Admin and vet can read across owners, but the hive must still belong to the location in the URL.

### Metadata

GET /metadata is public. All metadata mutation routes require admin.

The supported category names are:

- varroa_treatments
- queen_statuses
- queen_cell_statuses
- colony_health_statuses

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /metadata | Public | Retrieve all lookup metadata |
| POST | /metadata/seed | admin | Create/seed the complete metadata structure |
| POST | /metadata/:category | admin | Replace all values in one category |
| DELETE | /metadata/:category | admin | Delete selected values by ID |
| PATCH | /metadata/:category/:id/status | admin | Set a value's is_active status |

POST /metadata/seed requires an object containing an array for each of the four categories. Each item has a required name and an optional ID (null is accepted for a new item).

POST /metadata/:category expects an array of lookup items with name and optional id. This operation replaces the category's values; it is not an append-only operation. An empty array is allowed and clears the category.

GET /metadata currently returns every lookup row, including inactive rows. Each returned item contains id and name only; is_active is not included. The service has an active-only query method, but no HTTP route currently exposes it. This means the frontend cannot identify inactive values from the GET response alone.

DELETE /metadata/:category expects a JSON body containing ids, an array of one or more positive integers:

    {
      "ids": [1, 2, 3]
    }

This is a hard delete. It can fail when a metadata row is referenced by a foreign key, for example from a hive inspection. PATCH is the safer way to deactivate a value without removing the row, although the current GET response does not expose its is_active state.

PATCH /metadata/:category/:id/status expects:

    {
      "is_active": false
    }

The PATCH endpoint is used to activate or deactivate a metadata item without deleting the row.

### Administration

All administration routes require authentication and the admin role.

| Method | Endpoint | Description |
|---|---|---|
| GET | /admin/roles | List role definitions |
| GET | /admin/users | List users with their assigned roles |
| GET | /admin/users/:user_id | Retrieve one user and assigned roles |
| GET | /admin/user-roles/:role_id | List users assigned to a role |
| POST | /admin/user-roles | Assign a role to a user |
| DELETE | /admin/user-roles | Remove a role from a user |

POST and DELETE /admin/user-roles both expect a JSON body containing user_id (UUID) and role_id (positive integer):

    {
      "user_id": "00000000-0000-4000-8000-000000000000",
      "role_id": 2
    }

The assignment operation uses find-or-create behavior to avoid duplicate user-role links. The HTTP API currently exposes role listing and user-role assignment/removal; it does not expose an endpoint to create or delete role definitions.

The user detail and user list responses omit password_hash.

## CORS

The API allows requests from the configured FRONTEND_URL and enables credentials. Allowed methods are GET, POST, PUT, PATCH and DELETE. PATCH is required by the metadata status endpoint. The browser's OPTIONS preflight is handled by the CORS middleware.

## Validation and error handling

Request bodies, route parameters and query parameters are validated with Joi on the routes where schemas are configured.

Common status codes include:

- 400 — invalid request data or invalid date filters
- 401 — missing, invalid, expired or blacklisted access token
- 403 — authenticated user lacks the required role or ownership
- 404 — requested resource does not exist in the requested parent context
- 409 — duplicate user registration or duplicate hive-inspection relationship

Response envelopes are not yet fully uniform across all controllers. Some endpoints return success/message/data, others return success/message with a resource-specific property, and some return the resource directly or HTTP 204. The frontend should follow the documented response for each endpoint rather than assuming one global response shape.

## Database initialization and seed data

The root-level `myhives_db_schema.sql` file is the canonical PostgreSQL schema for development and integration-test databases. Run it only against a newly created, empty database. It contains no `DROP` statements, no seed rows and no `SequelizeMeta` table.

The schema contains the 11 application tables, their primary and foreign keys, uniqueness and check constraints, supporting indexes, and `updated_at` triggers. Required identity and relationship columns are non-null. The `hives.deactivated_by_location` flag records whether a hive was deactivated automatically because its parent location was deactivated.

The API does not create, alter or migrate database structures at startup. It authenticates to PostgreSQL and verifies that the canonical application tables and required columns are present. Startup fails with a clear error if the database has not been initialized from the canonical schema.

Initial roles and lookup values are seeded separately and idempotently:

    npm run db:seed:lookups

This seeds the roles `admin`, `user`, `spectator`, `vet`, the colony-health statuses, queen statuses, queen-cell statuses and Varroa treatments. The canonical queen status is `Queen Cells Present`; the temporary `Queen Cells Present 2` value is not seeded.

Create the initial administrator only when one is not already present and the database needs one. Configure the following values in the uncommitted environment file:

    INITIAL_ADMIN_EMAIL=your-admin-email@example.com
    INITIAL_ADMIN_USERNAME=your-admin-username
    INITIAL_ADMIN_PASSWORD=use-a-unique-password-of-at-least-12-characters

Then run:

    npm run db:seed:admin

The administrator bootstrap refuses to promote an existing non-admin account automatically and never uses a built-in password.

The older SQL file under `src/database/myhives_db_script.sql` is retained only as a historical reference. Do not use it to initialize databases. Use only `myhives_db_schema.sql`.

## Tests and verification

Available verification commands:

    npm run build
    npm run type-check
    npm run test:unit
    npm run test:int

- `npm run build` runs the TypeScript project build.
- `npm run type-check` runs TypeScript checking with `tsconfig.test.json`.
- `npm run test:unit` runs unit tests.
- `npm run test:int` runs integration tests using `.env.test`.

Integration tests require a separate test PostgreSQL database created from `myhives_db_schema.sql`, and the test Redis service. The integration setup verifies the schema and seeds canonical lookup data; it does not create or migrate tables. Individual integration suites may clear test-only tables through the test reset helper. Never point the integration-test configuration at the development database.

## Database schema and future migration policy

The root-level `myhives_db_schema.sql` file is the canonical source of truth for creating new development and integration-test databases. It defines the complete initial PostgreSQL schema and must be applied only to a newly created, empty database. Development and test databases are created from this same schema.

The project currently has no active database migration system or versioned migration runner. The API does not alter the database schema at startup. Initial roles and lookup values are managed separately through the idempotent TypeScript seeders documented above.

A production database migration strategy will be designed separately when production deployment is being prepared. It must start from a verified production baseline and include a backup, a data-preservation plan, and a tested forward transition. The canonical schema file is for initializing empty databases; it must not be used as an upgrade script for an existing database.

## Current limitations and frontend integration notes

- GET /locations/map still returns mock/test data and is not connected to PostgreSQL.
- The standard user role currently cannot call GET /locations/map. Real location details, including coordinates, are available through GET /locations.
- Protected API requests send Authorization: Bearer <access-token>. The access token is held in frontend memory; the refresh token is an HTTP-only cookie and is never read by frontend JavaScript.
- Refresh tokens are stored as active sessions in Redis, rotated on POST /auth/refresh-token, and revoked on POST /auth/logout. See Authentication for cookie, origin and same-site deployment requirements.
- The Google OAuth callback URL is hard-coded to localhost and must be configured for deployment.
- The API currently has different response envelopes across controllers. The frontend API client should define endpoint-specific response types until the backend response format is standardized.
- Metadata dropdown support is incomplete: GET /metadata includes inactive rows but does not return is_active, and there is no active-only HTTP endpoint.
