# CBC PDF upload

The Team upload forms use `/api/resources/multipart` instead of buffering a
multipart `FormData` request in a Worker. The old `/api/resources/upload`
remains for cached clients and accepts only 8 MiB; users should reload the
Team page to use the resumable uploader.

- Each PDF is split into sequential 8 MiB parts. R2 requires at least 5 MiB
  for non-final multipart parts. Each request stays below the lowest published
  Workers request-body tier, while 512 MiB is the default CBC per-file policy.
  `CBC_MAX_PDF_MB` may set a value from 8 through 2048 MiB.
- The server verifies the member session and `add_resources` permission on
  every create, part, status, complete, and abort request. A session is bound to
  its uploader and freezes course, type, chapter, contributor, filename, size,
  R2 key, and R2 upload ID. The first part must begin with `%PDF-`.
- The browser uploads one part and one file at a time. A failed part is retried
  three times. The server records accepted part ETags; the browser stores the
  session ID keyed to the local file and metadata for resuming after refresh.
- Completion checks all parts, completes R2 multipart, performs HEAD and
  compares object size, then inserts one resource record. A unique storage-key
  index makes a retried completion idempotent. Activity and follower
  notifications follow the successful insert. New Transcript uploads are then branded with the approved CBC cover and end page before the resource is published; the multipart source object is removed after the branded object is safely stored.
- Explicit cancel aborts the R2 multipart upload. Expired pending sessions
  are cleaned in bounded batches during later create requests, and R2 itself
  aborts incomplete multipart uploads after seven days.

The previous small-file `XMLHttpRequest.onerror` and individual `Failed to
fetch` both mean no HTTP response reached the browser. They do not identify
whether the failure occurred in the browser network path, Worker body parser,
or R2. Supabase session reads succeeded during the incident, while no resource
insert occurred. Cloudflare request logs are needed for an exact location.
