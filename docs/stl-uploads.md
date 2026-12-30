# Creator STL validation

`POST /uploads` accepts a multipart form with one `file` field. The API returns
HTTP 201 and JSON containing a generated `id`, a sanitized display `name` and
the `size` in bytes. The upload step does not publish a catalog entry. The
creator form in #28 can use the returned ID when attaching title, description
and category to an entry. This handler does not persist those fields.

## Access and storage

The existing demo-mode middleware blocks API writes. Outside demo mode, send
the server-issued session token as `Authorization: Bearer <token>`. Missing
or invalid sessions return 401. Until creator roles are available, set
`UPLOAD_CREATOR_IDS` to a comma-separated list of allowed user IDs on the
server and configure the signing secret `SESSION_SECRET`. The list defaults
to empty and unlisted users receive 403. Never send the signing secret to
the browser.

Validated bytes go to `backend/.private-uploads/<uuid>.stl` outside the web
root. The store creates files exclusively with owner-only permissions and
removes incomplete writes. The original name never determines a path.
For #30, supply a private bucket writer to `uploadRoutes(store)`. It receives
the generated key and validated bytes. Local files are for development and
will not persist across ephemeral deployments.

## Limits

- The file limit is 50 MB (50,000,000 bytes). The entire multipart request
  has a further 65,536 bytes for framing and other fields. Either limit
  returns HTTP 413 when exceeded. The handler buffers the bounded request.
- HTTP 415 indicates the wrong request type. HTTP 400 covers missing or
  duplicate file fields, invalid names or invalid STL structure.
- Binary STL requires an 80-byte header, a positive little-endian facet
  count, the exact number of 50-byte records and finite coordinates and
  normals. The header may start with `solid`.
- ASCII STL accepts one solid with at least one complete triangular facet,
  finite numeric values, standard line-oriented records and lines up to
  4,096 bytes. Validation checks structure only. It cannot establish whether
  a model is watertight or printable.

Run `node --import tsx --test backend/src/uploads.test.ts` from the repo root
after installing dependencies. Tests use temporary storage or a mock writer,
with no Stripe calls, external storage or live credentials.
