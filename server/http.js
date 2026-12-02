export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function fail(status, message) {
  throw new HttpError(status, message);
}

export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  // Postgres: malformed uuid in a URL or body -> treat as "no such thing"
  if (err?.code === '22P02') return res.status(404).json({ error: 'Not found' });
  if (err?.code === '23503') return res.status(404).json({ error: 'Not found' });
  if (err?.code === '23514') return res.status(400).json({ error: 'Invalid value' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong' });
}
