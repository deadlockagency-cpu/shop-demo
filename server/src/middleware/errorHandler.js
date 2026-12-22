export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || (err.code === '23505' ? 409 : err.code === 'P0001' ? 400 : 500);
  let message = err.message || 'Internal server error';

  if (err.code === '23505') {
    message = 'A record with that unique value (e.g., SKU or barcode) already exists.';
  } else if (err.code === '23503') {
    message = 'Referenced record does not exist.';
  } else if (err.code === '22P02') {
    message = 'Invalid identifier or parameter format.';
  }

  if (status >= 500) {
    console.error('[Server Error]', err);
  }

  res.status(status).json({
    error: message,
    ...(err.details ? { details: err.details } : {}),
  });
}
