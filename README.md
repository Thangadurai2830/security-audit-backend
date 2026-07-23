# Security Audit Dashboard — Backend

Server-side API for the Security Audit Log Dashboard exercise: bulk upload, filter, search, sort,
and paginate system audit log records. Every filter/search/sort/pagination operation happens
server-side (in MongoDB), never in the client.

## Stack

Node.js · Express · TypeScript · MongoDB (Mongoose) · Multer · Helmet · CORS · Morgan · Compression

## Architecture

```
src/
├── server.ts              entrypoint: loads env, connects to Mongo, starts Express
├── app.ts                  Express app: security/perf middleware, route mounting
├── config/db.ts            Mongoose connection
├── models/AuditLog.ts       schema + indexes
├── routes/logs.routes.ts    route table
├── controllers/logs.controller.ts   request handlers (bulk upload, list, detail, distinct)
├── middleware/upload.ts     Multer (memory storage) config for the bulk upload endpoint
├── middleware/errorHandler.ts
├── utils/queryBuilder.ts    turns req.query into a safe, allowlisted Mongo filter/sort spec
└── types/auditLog.types.ts

scripts/
└── generateSeed.ts          generates a seed JSON file matching the schema (10,000 records by default)
```

## Data model

```ts
{
  actor: string;        // e.g. priya.nair@company.com
  role: string;         // admin | engineer | analyst | auditor | viewer
  action: string;       // DELETE_USER, LOGIN_FAILED, ...
  resource: string;     // e.g. /api/users/334
  resourceType: string; // USER, DOCUMENT, BILLING, ...
  ipAddress: string;
  region: string;       // ap-south-1, us-east-1, ...
  severity: string;     // LOW | MEDIUM | HIGH | CRITICAL
  status: string;       // Resolved | Unresolved | In Review
  timestamp: Date;
}
```

## API reference

| Method | Path                      | Description                                                   |
|--------|---------------------------|-----------------------------------------------------------------|
| POST   | `/api/logs/bulk`          | Multipart upload, field `file`, a JSON array of log records.   |
| GET    | `/api/logs`                | Paginated, filtered, sorted, searched list. See query params below. |
| GET    | `/api/logs/:id`            | Single record by id (investigate/detail view).                |
| GET    | `/api/logs/meta/distinct`  | Distinct values per filterable field, for populating dropdowns. |
| GET    | `/health`                  | Liveness check.                                                |

### `GET /api/logs` query params

| Param        | Type   | Notes                                                                 |
|--------------|--------|------------------------------------------------------------------------|
| `page`       | number | 1-based, default 1                                                     |
| `limit`      | number | default 25, capped at 100                                              |
| `sortBy`     | string | one of `actor, role, action, resourceType, region, severity, status, timestamp` |
| `sortOrder`  | string | `asc` \| `desc` (default `desc`)                                       |
| `search`     | string | full-text search over `actor`, `resource`, `action`                    |
| `actor`, `role`, `action`, `resourceType`, `region`, `severity`, `status` | string | exact match; comma-separate for multi-select (`severity=HIGH,CRITICAL`) |
| `from`, `to` | ISO date | timestamp range filter                                                |

Response shape:

```json
{
  "data": [ /* AuditLog[] */ ],
  "page": 1,
  "limit": 25,
  "total": 10000,
  "totalPages": 400
}
```

## Local setup

Prerequisites: Node 18+, a MongoDB instance (local, Docker, or Atlas).

```bash
npm install
cp .env.example .env      # edit MONGODB_URI / CORS_ORIGIN as needed
npm run dev                # starts on http://localhost:5000
```

Generate and upload seed data:

```bash
npm run seed:generate       # writes seed/audit-logs-10000.json
curl -F "file=@seed/audit-logs-10000.json" http://localhost:5000/api/logs/bulk
```

Or upload the same file through the dashboard's Upload panel once the frontend is running.

### Environment variables

| Var             | Description                                    | Example                                      |
|------------------|-------------------------------------------------|-----------------------------------------------|
| `PORT`           | Port to listen on                               | `5000`                                        |
| `MONGODB_URI`    | Mongo connection string                          | `mongodb://127.0.0.1:27017/audit-log-dashboard` |
| `CORS_ORIGIN`    | Comma-separated list of allowed origins          | `http://localhost:3000,https://your-app.vercel.app` |

## Testing the bulk upload end to end

The seed generator (`scripts/generateSeed.ts`) can produce more than one file, so you can test the
upload panel against different sizes instead of re-uploading the same 10,000-record file every
time. Two env vars control it:

| Var            | Default                       | Purpose                                  |
|----------------|--------------------------------|---------------------------------------------|
| `SEED_COUNT`   | `10000`                        | how many records to generate                 |
| `SEED_FILENAME`| `audit-logs-<SEED_COUNT>.json` | output filename inside `seed/`               |

Generate a few different files:

```bash
npm run seed:generate                                             # seed/audit-logs-10000.json
SEED_COUNT=5000  npm run seed:generate                             # seed/audit-logs-5000.json
SEED_COUNT=20000 npm run seed:generate                             # seed/audit-logs-20000.json
SEED_COUNT=10000 SEED_FILENAME=audit-logs-10000-batch2.json npm run seed:generate
```

Each run generates fresh random data (different actors, timestamps, etc.), so
`audit-logs-10000.json` and `audit-logs-10000-batch2.json` are both 10,000 rows but not identical
files — useful for confirming upload doesn't accidentally dedupe or overwrite existing data.

### What to check for each upload

Open the dashboard (frontend must be running, see its README) and use the **Bulk upload audit
logs** panel at the top, or `curl` directly against the API. For every file you try, confirm:

1. **The result message matches the file's record count.** After upload, the panel shows
   `Inserted X of Y records.` — `Y` (`totalReceived`) should equal the number of records in the
   file you picked, and `X` (`insertedCount`) should equal `Y` for a fully valid file.
2. **The table refreshes automatically** — the new total row count (bottom-left, "Showing 1-25 of
   N logs") should grow by the file's record count, and the filter dropdowns (Severity, Region,
   etc.) should immediately reflect any new distinct values without a page reload.
3. **Uploading the same or a different file again keeps adding, not replacing.** There's no
   dedup by design — re-uploading `audit-logs-10000.json` twice should leave you with 20,000
   total records, which is expected bulk-insert behavior, not a bug.
4. **Progress feedback during upload.** The Upload button should show `Uploading… NN%` while the
   request is in flight for larger files (`audit-logs-20000.json` is a good one to watch this on).

### Testing partial-failure and rejection cases

To see the `failedCount`/`errors` fields do something, edit a small copy of a generated file and
remove a required field (e.g. delete the `"severity"` line from one record, or set
`"timestamp": "not-a-real-date"`) before uploading it — the response should show
`insertedCount` less than `totalReceived`, with the specific row number and reason listed under
`errors`. Two other cases worth trying directly against the API:

```bash
# Not an array at all -> should be rejected with a 400, not silently accepted
echo '{"oops": "an object, not an array"}' > /tmp/bad.json
curl -F "file=@/tmp/bad.json" http://localhost:5000/api/logs/bulk

# Empty array -> should succeed with insertedCount: 0, no error
echo '[]' > /tmp/empty.json
curl -F "file=@/tmp/empty.json" http://localhost:5000/api/logs/bulk
```

### Testing filter/search/sort/pagination after a big upload

Once you've got a few thousand records loaded, exercise the parts of the brief that matter most:

- Pick a **Severity** or **Status** filter in the dropdown and confirm the row count in "Showing
  X-Y of N logs" drops to a plausible subset, not the full total.
- Type something in **Search** (e.g. `DELETE_USER`) and confirm every visible row's Action column
  matches — the search runs server-side (`$text` index on `actor`/`resource`/`action`), so check
  the Network tab and confirm the request to `/api/logs` includes a `search=` param rather than
  the frontend just hiding rows client-side.
- Click a sortable column header (e.g. **Timestamp** or **Severity**) twice and confirm the arrow
  flips between ascending/descending and the row order actually changes.
- Change **Rows per page** and jump to the **last page** — confirm the last page shows a partial
  row count (e.g. if you've loaded 15,000 records at 100/page, page 150 should show the remainder,
  not a blank page).
- Click any row to open the **detail dialog** and confirm every field shown there matches what's
  in the table row you clicked.

## Technical decisions

**Express + Mongoose over a raw MongoDB driver.** Mongoose gives schema-level typing and index
declarations colocated with the model, which keeps validation and indexing intentional rather than
ad hoc, at negligible cost for a CRUD-shaped API like this one.

**`$facet` aggregation instead of separate `find()` + `countDocuments()` calls.** A single
aggregation pipeline (`$match` → `$facet` with a `data` branch and a `totalCount` branch) returns
the current page and the total count in one round trip to MongoDB, instead of two. This halves
query latency on every list request, which matters because pagination fires on nearly every user
interaction.

**Allowlisted query parsing (`utils/queryBuilder.ts`).** Every filterable/sortable field name is
checked against a fixed allowlist before it's used to build the Mongo query. This is a deliberate
defense against NoSQL operator injection — a request like `?severity[$ne]=null` or `?sortBy=$where`
is not passed through to Mongo; it's rejected or ignored by type-checking the parsed query value
(only plain strings are accepted per field).

**Indexing strategy.** Single-field indexes exist on every filterable/sortable field
(`actor, role, action, resourceType, region, severity, status, timestamp`), plus two compound
indexes (`severity+timestamp`, `status+timestamp`) for the common "filter then sort by recency"
pattern, and a text index on `actor, resource, action` for the search box. At 10k documents this
doesn't change correctness — Mongo would scan fine either way — but it's the correct approach for
an audit-log system that's expected to grow, and it's what the brief's "server-side performance"
requirement is asking to see demonstrated.

**Bulk upload via `insertMany(docs, { ordered: false })`.** `ordered: false` lets MongoDB continue
inserting the remaining valid documents even if one document in the batch fails (e.g. a duplicate
key), and it allows the driver to batch writes more efficiently than sequential inserts. Row-level
validation happens before insertion so malformed rows are reported back to the client
(`insertedCount`/`failedCount`/`errors`) rather than crashing the whole request.

**Multer with memory storage, not disk storage.** The uploaded file is parsed directly from the
in-memory buffer and never touches disk. For a 10k-record JSON file (a few MB at most) this avoids
filesystem I/O and cleanup entirely; the tradeoff (higher peak memory per request) is negligible at
this size and the file size limit (20MB) bounds the worst case.

**Security/perf middleware:** `helmet()` sets standard security headers, `cors()` restricts which
origins can call the API (configured via `CORS_ORIGIN`), `compression()` gzips responses (useful for
a 25-100 row JSON payload per page), `morgan('dev')` gives request logging for local debugging.

**No authentication.** This is an explicit scope decision for the exercise — the brief doesn't
require auth, and adding one would expand scope without adding to what's being evaluated (bulk
upload + server-side filter/search/sort/paginate correctness and performance). For a production
deployment, the next additions would be: JWT-based auth, role-based access control (e.g. only
`admin`/`auditor` roles can call `/bulk`), and rate limiting on the bulk upload endpoint to prevent
abuse.

## Deployment (Render + MongoDB Atlas)

1. **MongoDB Atlas**
   - Create a free (M0) cluster at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
   - Create a database user (Database Access) with a strong password.
   - Under Network Access, allow access from anywhere (`0.0.0.0/0`) — required since Render's
     outbound IPs aren't static on free tiers — or add Render's specific egress IPs if using a paid
     Render plan that documents them.
   - Copy the connection string (Connect → Drivers → Node.js), replacing `<password>` and adding
     a database name, e.g. `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/audit-log-dashboard`.

2. **Render**
   - Push this `backend/` folder to its own GitHub repo (`security-audit-dashboard-backend`).
   - In Render, New → Web Service → connect the repo.
   - Root directory: `/` (this repo's root), Build command: `npm install && npm run build`,
     Start command: `npm start`.
   - Environment variables: `MONGODB_URI` (from Atlas), `CORS_ORIGIN` (the deployed frontend's
     Vercel URL, e.g. `https://your-app.vercel.app`), `PORT` is set automatically by Render.
   - Deploy. Note the resulting `https://your-service.onrender.com` URL — the frontend's
     `NEXT_PUBLIC_API_URL` must point here.

3. Once both are live, update `CORS_ORIGIN` on Render to the real Vercel URL (and redeploy) so the
   browser can call the API cross-origin.
