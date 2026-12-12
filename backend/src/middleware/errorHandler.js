export function errorHandler(err, _req, res, _next) {
  console.error('[SafeRoute Error]', err);
  if (err?.name === 'ZodError') {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    });
  }
  const status = err.status || 500;
  return res.status(status).json({
    error: err.message || 'Internal server error',
  });
}
