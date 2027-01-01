import { describe, expect, it } from "vitest";

import { GET as getDocs } from "@/app/docs/route";
import { GET as getOpenApi } from "@/app/openapi.json/route";
import { openApiDocument } from "@/lib/openapi";

function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (!value || typeof value !== "object") return refs;
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return refs;
  }
  for (const [key, child] of Object.entries(value)) {
    if (key === "$ref" && typeof child === "string") refs.push(child);
    else collectRefs(child, refs);
  }
  return refs;
}

function resolveRef(doc: Record<string, unknown>, ref: string): unknown {
  const parts = ref.replace(/^#\//, "").split("/");
  let current: unknown = doc;
  for (const part of parts) {
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

describe("OpenAPI", () => {
  it("expose un document OpenAPI 3.1 avec auth et serveur courant", () => {
    expect(openApiDocument.openapi).toBe("3.1.0");
    expect(openApiDocument.info.title).toBe("My Cellar API");
    expect(openApiDocument.components.securitySchemes).toHaveProperty("bearerAuth");
    expect(openApiDocument.components.securitySchemes).toHaveProperty("cookieAuth");
    expect(openApiDocument.servers?.[0]?.url).toBe("/");
  });

  it("déclare des operationId uniques et des paramètres de chemin valides", () => {
    const operationIds: string[] = [];
    for (const [path, item] of Object.entries(openApiDocument.paths)) {
      const templateParams = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
      for (const method of ["get", "post", "put", "patch", "delete"] as const) {
        const operation = (item as Record<string, unknown>)[method] as
          | {
              operationId?: string;
              parameters?: { name: string; in: string }[];
            }
          | undefined;
        if (!operation) continue;
        expect(operation.operationId).toBeTruthy();
        operationIds.push(operation.operationId as string);

        const declared = new Set<string>(
          [...((item as { parameters?: { name: string; in: string }[] }).parameters ?? []), ...(operation.parameters ?? [])]
            .filter((p) => p.in === "path")
            .map((p) => p.name),
        );
        for (const param of templateParams) {
          expect(declared, `${method.toUpperCase()} ${path} doit déclarer {${param}}`).toContain(param);
        }
      }
    }
    expect(new Set(operationIds).size).toBe(operationIds.length);
  });

  it("ne laisse aucune référence $ref non résolue", () => {
    const refs = collectRefs(openApiDocument);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(resolveRef(openApiDocument as unknown as Record<string, unknown>, ref), ref).toBeDefined();
    }
  });

  it("documente les routes publiques de découverte sans authentification", () => {
    const openapi = openApiDocument.paths["/openapi.json"].get;
    expect(openapi.security).toEqual([]);
    const docs = openApiDocument.paths["/docs"].get;
    expect(docs.security).toEqual([]);
    expect(openApiDocument.paths["/api/auth/login"].post.security).toEqual([]);
  });

  it("sert la spec sur /openapi.json et une page de doc sur /docs", async () => {
    const specRes = await getOpenApi();
    expect(specRes.status).toBe(200);
    expect(specRes.headers.get("content-type")).toContain("application/json");
    const body = await specRes.json();
    expect(body.openapi).toBe("3.1.0");
    expect(body.paths["/api/wines"]).toBeDefined();

    const docsRes = await getDocs();
    expect(docsRes.status).toBe(200);
    expect(docsRes.headers.get("content-type")).toContain("text/html");
    const html = await docsRes.text();
    expect(html).toContain("/openapi.json");
    expect(html).toContain("@scalar/api-reference");
  });
});
