const DOCS_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My Cellar API — Documentation</title>
  </head>
  <body>
    <noscript>
      <p>Interactive documentation requires JavaScript. The OpenAPI document is available at <a href="/openapi.json">/openapi.json</a>.</p>
    </noscript>
    <script id="api-reference" data-url="/openapi.json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>
`;

// GET /docs — documentation interactive publique (Scalar) de l'API.
export function GET() {
  return new Response(DOCS_HTML, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
