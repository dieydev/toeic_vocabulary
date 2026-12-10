const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

export function buildCorsHeaders(req: Request): Record<string, string> {
  const configured = Deno.env.get('ALLOWED_ORIGIN') ?? '';
  const allowedList = configured
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origins = allowedList.length > 0 ? allowedList : DEFAULT_ORIGINS;
  const reqOrigin = req.headers.get('origin') ?? '';
  const allowOrigin = origins.includes('*') || origins.includes(reqOrigin)
    ? reqOrigin || '*'
    : origins[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  body: Record<string, unknown>,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export function errorResponse(
  req: Request,
  code: string,
  message: string,
  status = 400,
  details?: unknown,
): Response {
  return jsonResponse(
    req,
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    status,
  );
}
