import { NextResponse } from "next/server";

import { openApiDocument } from "@/lib/openapi";

// GET /openapi.json — spécification OpenAPI publique (découverte de l'API).
export function GET() {
  return NextResponse.json(openApiDocument, {
    headers: {
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
