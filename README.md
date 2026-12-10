# MYHIVES-APP

Node.js / Express 5 / TypeScript REST API for managing beekeeping data: users, apiary locations, hives, major inspections and hive inspections.

## Technology

- Runtime: Node.js
- API: Express 5 with TypeScript
- Database: PostgreSQL
- ORM: Sequelize 6 with sequelize-typescript models
- Authentication: JWT bearer token, bcrypt password hashing and Redis token blacklist
- Validation: Joi
- Tests: Vitest, Supertest
- Other infrastructure: Redis

## Run locally

The server listens on the configured port (the development URL used in this project is http://localhost:3000).

    npm install
    npm run dev

The API base path is http://localhost:3000/api/v1.

Health check: GET /api/v1/health

Database and Redis connection settings are read from the environment configuration. Use the repository's .env and Docker Compose files for development and test environments.

## Authentication

### Authentication endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/v1/auth/register | Register a user |
| POST | /api/v1/auth/login | Log in and receive an access token |
| GET | /api/v1/auth/me | Get the authenticated user's profile |
| PUT | /api/v1/auth/me | Update the authenticated user's profile |
| POST | /api/v1/auth/logout | Blacklist the current bearer token and clear the login cookie |
| GET | /api/v1/auth/refresh-token | Request a new access token |
| GET | /api/v1/auth/google-login | Start Google OAuth |
| GET | /api/v1/auth/google-login/callback | Google OAuth callback |

A successful login returns a JWT in the JSON response and also sets an HTTP-only cookie named jwtcookie.

**Important for frontend integration:** the current isAuthenticated middleware reads the JWT from the Authorization request header in the form Bearer <access-token>. It does not read the jwtcookie cookie. Therefore, protected API requests must currently send the bearer token in the header. The cookie being set by login does not, by itself, authenticate subsequent API requests.

Example request header:

    Authorization: Bearer <access-token>

The logout endpoint also expects the bearer token in the Authorization header. The middleware checks Redis for a blacklisted token.

## Roles and access rules

The API uses four application roles:

| Role | Location information | Hives and inspections | Writes |
|---|---|---|---|
| user | Can read full details of all apiary locations, including owner and active-hive count | Can read only hives and inspections belonging to their own locations | Can create locations and manage hives/inspections in their own locations; cannot delete locations |
| admin | Full access to all locations | Full access to all hives and inspections | Can manage all locations, hives and inspections; can manage users, roles and metadata |
| vet | Can read full details of all locations | Read-only access to hives and inspections across locations | Read-only; cannot create, update or delete these resources |
| spectator | Can see the location list and individual location summaries only: location ID, owner ID/name and active-hive count | Cannot access individual hives or inspection data | No write access |

For locations belonging to other beekeepers, a regular user receives location information and the aggregate number of active hives only through the location summary. The API does not expose those other beekeepers' individual hive records or inspections to that user.

The activeHiveCount field is an aggregate count of hives where hives.is_active = TRUE. It is not a list of hive records.

A vet remains read-only even if the account also has the user role. An administrator is the explicit write-capable privileged role.

## API endpoints

All endpoints below are relative to /api/v1. Unless explicitly marked public, they require authentication and the appropriate role.

### Health

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /health | Public | API health check |

### Apiary locations

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /locations | user, admin | Create a location for the authenticated user |
| GET | /locations | user, admin, vet, spectator | List apiary locations with role-appropriate response fields |
| GET | /locations/map | admin, vet, spectator | Map endpoint; currently returns mock/test data |
| GET | /locations/:locationId | user, admin, vet, spectator | Retrieve a location; spectator receives a restricted summary |
| PUT | /locations/:locationId | owner user, admin | Update a location |
| DELETE | /locations/:locationId | admin | Delete a location |

The location response includes the stored location fields, including country, and the summary fields ownerUsername and activeHiveCount for roles that can see the full location response. The spectator projection is restricted to the location and owner identifiers/name plus the active-hive count.

### Hives

The hive endpoints are nested under a location.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /locations/:locationId/hives | owner user, admin, vet | List hives in the location |
| POST | /locations/:locationId/hives | owner user, admin | Create a hive in the location |
| GET | /locations/:locationId/hives/:hive_id | owner user, admin, vet | Retrieve one hive in the location |
| PUT | /locations/:locationId/hives/:hive_id | owner user, admin | Update a hive in the location |
| DELETE | /locations/:locationId/hives/:hive_id | owner user, admin | Delete one hive in the location |
| DELETE | /locations/:locationId/hives | owner user, admin | Delete all hives in the location |

### Major inspections

Major inspections belong to a location.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /locations/:locationId/major-inspections | owner user, admin | Create a major inspection |
| GET | /locations/:locationId/major-inspections | owner user, admin, vet | List major inspections for a location |
| GET | /locations/:locationId/major-inspections/:majorInspectionId | owner user, admin, vet | Retrieve one major inspection |
| PUT | /locations/:locationId/major-inspections/:majorInspectionId | owner user, admin | Update a major inspection |
| DELETE | /locations/:locationId/major-inspections/:majorInspectionId | owner user, admin | Delete a major inspection |

### Hive inspections

Hive inspections are nested under a major inspection.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections | owner user, admin | Create a hive inspection; the hive and major inspection must belong to the requested location |
| GET | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections | owner user, admin, vet | List hive inspections for a major inspection |
| GET | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections/:hiveInspectionId | owner user, admin, vet | Retrieve one hive inspection |
| PUT | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections/:hiveInspectionId | owner user, admin | Update a hive inspection; its parent hive cannot be changed through this endpoint |
| DELETE | /locations/:locationId/major-inspections/:majorInspectionId/hive-inspections/:hiveInspectionId | owner user, admin | Delete a hive inspection |

### Hive inspection history

A hive's inspection history is also available directly under the hive resource.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /locations/:locationId/hives/:hive_id/inspections | owner user, admin, vet | Retrieve all inspections for one hive |

Optional query parameters:

- startDate=YYYY-MM-DD: include inspections on or after this date.
- endDate=YYYY-MM-DD: include inspections on or before this date.
- Both parameters are optional and inclusive. If neither is supplied, the complete history is returned. If both are supplied, endDate must not be earlier than startDate.

Examples:

    GET /api/v1/locations/{locationId}/hives/{hive_id}/inspections
    GET /api/v1/locations/{locationId}/hives/{hive_id}/inspections?startDate=2026-01-01
    GET /api/v1/locations/{locationId}/hives/{hive_id}/inspections?startDate=2026-01-01&endDate=2026-06-30

An owned hive with no inspections returns an empty array. A hive that does not belong to the requested location (or to the authenticated user, for a regular user) is not exposed.

### Metadata

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | /metadata | Public | Retrieve lookup metadata |
| POST | /metadata/seed | admin | Create/seed metadata |
| POST | /metadata/:category | admin | Replace metadata values for a category |
| DELETE | /metadata/:category | admin | Delete metadata values by ID |
| PATCH | /metadata/:category/:id/status | admin | Activate/deactivate a metadata value |

### Administration

All administration endpoints require the admin role.

| Method | Endpoint | Description |
|---|---|---|
| GET | /admin/roles | List roles |
| GET | /admin/users | List users with roles |
| GET | /admin/users/:user_id | Retrieve a user |
| GET | /admin/user-roles/:role_id | List users assigned to a role |
| POST | /admin/user-roles | Assign a role to a user |
| DELETE | /admin/user-roles | Remove a role from a user |

## Tests and verification

    npm run build
    npm run test:unit
    npm run test:int

- npm run build runs the TypeScript project build.
- npm run test:unit runs unit tests.
- npm run test:int runs integration tests using the test environment configuration. Start the test database first with npm run test:docker:up, or use npm run test:init to start the test Docker services and run the integration suite.

## Current limitations and integration notes

- GET /locations/map still returns placeholder data. It is not yet connected to the PostgreSQL location records.
- Authentication middleware currently uses the bearer token header; it does not authenticate from the jwtcookie cookie.
- The API exposes location summaries to support shared apiary discovery, while hive and inspection data remains protected by role and ownership checks.
