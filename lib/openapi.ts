/**
 * Spécification OpenAPI de l'API My Cellar.
 *
 * Source de vérité : ce fichier est rédigé à la main à partir des handlers
 * `app/api/**\/route.ts`. Toute modification d'une route doit être reportée ici.
 * Le document est servi publiquement sur `/openapi.json` (voir
 * `app/openapi.json/route.ts`) et rendu sur `/docs`.
 */

const dateTime = { type: "string", format: "date-time" } as const;
const dateTimeOrNull = { type: ["string", "null"], format: "date-time" } as const;
const stringOrNull = { type: ["string", "null"] } as const;
const intOrNull = { type: ["integer", "null"] } as const;
const numberOrNull = { type: ["number", "null"] } as const;

function jsonError(description: string, example = "Error message") {
  return {
    description,
    content: {
      "application/json": {
        schema: { $ref: "#/components/schemas/Error" },
        example: { error: example },
      },
    },
  };
}

const unauthorizedResponse = {
  $ref: "#/components/responses/Unauthorized",
};

const notFoundResponse = {
  $ref: "#/components/responses/NotFound",
};

const serverErrorResponse = {
  $ref: "#/components/responses/InternalError",
};

const wineVintageRef = {
  $ref: "#/components/schemas/WineVintage",
};

const wineSchema = {
  $ref: "#/components/schemas/Wine",
};

const jsonBody = (schema: unknown, description?: string) => ({
  required: true,
  ...(description ? { description } : {}),
  content: {
    "application/json": { schema },
  },
});

const jsonResponse = (description: string, schema: unknown) => ({
  description,
  content: {
    "application/json": { schema },
  },
});

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "My Cellar API",
    version: "1.0.0",
    description:
      "Personal wine cellar management API. All endpoints except `POST /api/auth/login` and `POST /api/auth/logout` require authentication: either a session cookie set by the login endpoint, or an API token sent as `Authorization: Bearer <token>`. " +
      "API tokens are managed through `/api/settings/api-token`. Error responses are JSON objects with an `error` string (messages are usually in French). " +
      "Dates are ISO 8601 strings. `quantity` on a wine vintage is the total stock; `WineVintageSlot` rows only track bottles physically placed in a rack, and the sum of slot quantities never exceeds the vintage quantity.",
  },
  servers: [{ url: "/", description: "Current instance" }],
  tags: [
    { name: "Auth", description: "Session login and logout" },
    { name: "Wines", description: "Wines and their vintages" },
    { name: "Vintages", description: "Wine vintage updates and deletion" },
    { name: "Stock", description: "Add, drink, remove and rack bottles" },
    { name: "Racks", description: "Cellar racks and their layout" },
    { name: "History", description: "Bottle history" },
    { name: "Stats", description: "Cellar statistics" },
    { name: "Import/Export", description: "Full cellar export and import" },
    { name: "Images", description: "Wine bottle images" },
    { name: "Settings", description: "API token management" },
    { name: "Discovery", description: "API discovery endpoints" },
  ],
  security: [{ bearerAuth: [] }, { cookieAuth: [] }],
  paths: {
    "/openapi.json": {
      get: {
        tags: ["Discovery"],
        operationId: "getOpenApiDocument",
        summary: "OpenAPI specification",
        description: "Public machine-readable description of this API. No authentication required.",
        security: [],
        responses: {
          "200": jsonResponse("OpenAPI 3.1 document", {
            type: "object",
            additionalProperties: true,
          }),
        },
      },
    },
    "/docs": {
      get: {
        tags: ["Discovery"],
        operationId: "getApiDocs",
        summary: "Interactive API documentation",
        description: "Public HTML page rendering this specification (Scalar UI). No authentication required.",
        security: [],
        responses: {
          "200": {
            description: "HTML documentation page",
            content: { "text/html": { schema: { type: "string" } } },
          },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        operationId: "login",
        summary: "Log in with the application password",
        description: "Sets an HttpOnly `session` cookie valid for 30 days. Public (no authentication required).",
        security: [],
        requestBody: jsonBody({
          type: "object",
          required: ["password"],
          properties: {
            password: { type: "string" },
          },
        }),
        responses: {
          "200": jsonResponse("Logged in; session cookie set", {
            type: "object",
            required: ["ok"],
            properties: { ok: { type: "boolean", enum: [true] } },
          }),
          "401": jsonError("Incorrect password", "Mot de passe incorrect"),
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Auth"],
        operationId: "logout",
        summary: "Log out",
        description: "Clears the `session` cookie. Public (no authentication required).",
        security: [],
        responses: {
          "200": jsonResponse("Logged out", {
            type: "object",
            required: ["ok"],
            properties: { ok: { type: "boolean", enum: [true] } },
          }),
        },
      },
    },
    "/api/wines": {
      get: {
        tags: ["Wines"],
        operationId: "listWines",
        summary: "List wines with their vintages",
        description:
          "Returns all matching wines sorted by name ascending, each with its vintages sorted by vintage descending. Each vintage includes a `slots` array containing only slot ids.",
        parameters: [
          {
            name: "color",
            in: "query",
            required: false,
            description: "Exact match on wine color (e.g. `rouge`, `blanc`, `rosé`).",
            schema: { type: "string" },
          },
          {
            name: "region",
            in: "query",
            required: false,
            description: "Exact match on region.",
            schema: { type: "string" },
          },
          {
            name: "search",
            in: "query",
            required: false,
            description: "Case-sensitive substring match on name, producer, appellation or region.",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": jsonResponse("Wines", {
            type: "array",
            items: wineSchema,
          }),
          "401": unauthorizedResponse,
        },
      },
      post: {
        tags: ["Wines"],
        operationId: "createWine",
        summary: "Create a wine and its first vintage",
        description:
          "Creates a wine and an initial vintage in one call. If `imageUrl` is provided, remote images are downloaded and stored locally; the returned `imageUrl` is the local `/wine-images/...` path. Prices are per bottle; volume is in centiliters (default 75).",
        requestBody: jsonBody({ $ref: "#/components/schemas/WineCreateInput" }),
        responses: {
          "201": jsonResponse("Created wine with its vintages", wineSchema),
          "401": unauthorizedResponse,
          "500": serverErrorResponse,
        },
      },
    },
    "/api/wines/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Wine id (NOT a vintage id).",
          schema: { type: "string" },
        },
      ],
      get: {
        tags: ["Wines"],
        operationId: "getWine",
        summary: "Get a wine with its vintages",
        description: "Returns the wine and its vintages sorted by vintage descending (no slots included).",
        responses: {
          "200": jsonResponse("Wine", wineSchema),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
      put: {
        tags: ["Wines"],
        operationId: "updateWine",
        summary: "Update wine metadata",
        description:
          "Updates wine fields (not vintages). This is effectively a partial update for provided fields, but note that omitting `imageUrl` clears the image (`imageUrl` becomes null). Providing a remote `imageUrl` downloads it locally.",
        requestBody: jsonBody({ $ref: "#/components/schemas/WineUpdateInput" }),
        responses: {
          "200": jsonResponse("Updated wine with its vintages", wineSchema),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
      delete: {
        tags: ["Wines"],
        operationId: "deleteWine",
        summary: "Delete a wine and all its vintages",
        description:
          "Deletes the wine and cascades to vintages and rack slots. For each vintage with remaining quantity, a history entry (`action: \"retiré\"`, `reason: \"suppression\"`) is created first.",
        responses: {
          "200": jsonResponse("Deleted", {
            type: "object",
            required: ["success"],
            properties: { success: { type: "boolean", enum: [true] } },
          }),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
    },
    "/api/wines/{id}/add": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Wine id (NOT a vintage id).",
          schema: { type: "string" },
        },
      ],
      post: {
        tags: ["Stock"],
        operationId: "addVintageToWine",
        summary: "Add bottles to a wine (existing or new vintage)",
        description:
          "Adds stock for the matching vintage year (existing vintage row is incremented, otherwise a new vintage is created with the provided attributes). An `ajout` history entry is recorded. `id` is the wine id.",
        requestBody: jsonBody({ $ref: "#/components/schemas/VintageAddInput" }),
        responses: {
          "200": jsonResponse("Updated wine with its vintages", wineSchema),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
    },
    "/api/wines/{id}/drink": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "WineVintage id (NOT a wine id).",
          schema: { type: "string" },
        },
      ],
      post: {
        tags: ["Stock"],
        operationId: "drinkVintage",
        summary: "Drink one bottle from a vintage",
        description:
          "Decrements the vintage quantity by 1, removes one bottle from `slotId` (or from the first slot found when `slotId` is omitted) to preserve `racked <= stock`, and logs a `bu` history entry with the optional rating. `id` is the vintage id.",
        requestBody: jsonBody({
          type: "object",
          properties: {
            slotId: {
              type: "string",
              description: "WineVintageSlot id to decrement in priority.",
            },
            rating: {
              ...numberOrNull,
              description: "Optional rating for the consumed bottle.",
            },
          },
        }),
        responses: {
          "200": jsonResponse("Bottle consumed", {
            type: "object",
            required: ["ok"],
            properties: { ok: { type: "boolean", enum: [true] } },
          }),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
    },
    "/api/wines/{id}/remove": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "WineVintage id (NOT a wine id).",
          schema: { type: "string" },
        },
      ],
      post: {
        tags: ["Stock"],
        operationId: "removeBottles",
        summary: "Remove bottles from stock",
        description:
          "Removes up to `quantity` bottles from the vintage (clamped to available stock), unracks them starting with `slotId` then other slots, and logs a `retiré` history entry with `reason` and optional `note`. `id` is the vintage id.",
        requestBody: jsonBody({ $ref: "#/components/schemas/RemoveInput" }),
        responses: {
          "200": jsonResponse("Bottles removed", {
            type: "object",
            required: ["ok", "removed", "remaining"],
            properties: {
              ok: { type: "boolean", enum: [true] },
              removed: { type: "integer" },
              remaining: { type: "integer" },
            },
          }),
          "400": jsonError("Invalid reason or no bottle to remove"),
          "401": unauthorizedResponse,
          "404": jsonError("Vintage not found", "Millésime introuvable"),
        },
      },
    },
    "/api/wines/{id}/rack": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "WineVintage id (NOT a wine id).",
          schema: { type: "string" },
        },
      ],
      post: {
        tags: ["Stock"],
        operationId: "rackVintage",
        summary: "Place bottles of a vintage in a rack slot",
        description:
          "Creates a rack slot at the exact position `(rackId, rackRow, rackCol)`. `rackRow` and `rackCol` are 0-based coordinates in the rack's flattened layout. Quantity is capped to available unracked stock (`vintage.quantity - sum(slot quantities)`). `id` is the vintage id.",
        requestBody: jsonBody({ $ref: "#/components/schemas/RackPlacementInput" }),
        responses: {
          "200": jsonResponse("Created slot", { $ref: "#/components/schemas/WineVintageSlot" }),
          "400": jsonError("No bottles available to rack", "No bottles available to rack"),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
          "409": jsonError("Rack slot already occupied", "Emplacement déjà occupé"),
        },
      },
    },
    "/api/wines/{id}/unrack": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "WineVintageSlot id (NOT a wine id or vintage id).",
          schema: { type: "string" },
        },
      ],
      post: {
        tags: ["Stock"],
        operationId: "unrackSlot",
        summary: "Remove one bottle from a rack slot",
        description:
          "Decrements the slot quantity by 1 and deletes the slot when it reaches 0. Does not change the vintage stock (the bottle returns to unracked inventory). `id` is the slot id. No request body.",
        responses: {
          "200": jsonResponse("Bottle unracked", {
            type: "object",
            required: ["ok"],
            properties: { ok: { type: "boolean", enum: [true] } },
          }),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
    },
    "/api/vintages/{vintageId}": {
      parameters: [
        {
          name: "vintageId",
          in: "path",
          required: true,
          description: "WineVintage id.",
          schema: { type: "string" },
        },
      ],
      put: {
        tags: ["Vintages"],
        operationId: "updateVintage",
        summary: "Update a vintage",
        description:
          "Updates allowed scalar fields of a vintage (year, quantity, volume, prices, drinking window). Omitted fields are left unchanged.",
        requestBody: jsonBody({ $ref: "#/components/schemas/VintageUpdateInput" }),
        responses: {
          "200": jsonResponse("Updated vintage", wineVintageRef),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
      delete: {
        tags: ["Vintages"],
        operationId: "deleteVintage",
        summary: "Delete a vintage",
        description:
          "Logs a `retiré` history entry (`reason: \"suppression\"`) with the vintage quantity, then deletes the vintage and its slots.",
        responses: {
          "200": jsonResponse("Deleted", {
            type: "object",
            required: ["success"],
            properties: { success: { type: "boolean", enum: [true] } },
          }),
          "401": unauthorizedResponse,
          "404": notFoundResponse,
        },
      },
    },
    "/api/racks": {
      get: {
        tags: ["Racks"],
        operationId: "listRacks",
        summary: "List racks with levels and slots",
        description:
          "Returns racks sorted by name, with their `levels` (sorted by position ascending) and `slots` (sorted by row then column). `rows` equals the number of levels and `cols` is the widest row.",
        responses: {
          "200": jsonResponse("Racks", {
            type: "array",
            items: { $ref: "#/components/schemas/Rack" },
          }),
          "401": unauthorizedResponse,
        },
      },
      post: {
        tags: ["Racks"],
        operationId: "createRack",
        summary: "Create a rack",
        description:
          "Creates a rack and its shelves. Either provide `layout` (one `{ front, back }` object per shelf, allowing irregular racks) or the legacy regular form `{ name, levels, cols, depth }`. Returns the rack with its levels (201).",
        requestBody: jsonBody({ $ref: "#/components/schemas/RackInput" }),
        responses: {
          "201": jsonResponse("Created rack", { $ref: "#/components/schemas/Rack" }),
          "400": jsonError("Invalid rack input"),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/racks/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "Rack id.",
          schema: { type: "string" },
        },
      ],
      patch: {
        tags: ["Racks"],
        operationId: "updateRack",
        summary: "Rename or resize a rack",
        description:
          "Replaces the rack name and shelf layout (same input as creation, plus optional `unrackOverflow`). Existing bottles are remapped to their new coordinates. If bottles occupy removed slots and `unrackOverflow` is not `true`, the request fails with 409 and the total bottle count in `overflow`.",
        requestBody: jsonBody({ $ref: "#/components/schemas/RackInput" }),
        responses: {
          "200": jsonResponse("Updated rack with levels", { $ref: "#/components/schemas/Rack" }),
          "400": jsonError("Invalid rack input"),
          "401": unauthorizedResponse,
          "404": jsonError("Rack not found", "Casier introuvable"),
          "409": {
            description: "Bottles occupy removed slots and `unrackOverflow` is not true",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["error", "overflow"],
                  properties: {
                    error: { type: "string" },
                    overflow: { type: "integer", description: "Number of bottles in removed slots." },
                  },
                },
                example: { error: "Des bouteilles occupent les emplacements retirés", overflow: 2 },
              },
            },
          },
        },
      },
      delete: {
        tags: ["Racks"],
        operationId: "deleteRack",
        summary: "Delete a rack",
        description:
          "Deletes the rack and its slots. Bottles that were in the rack return to unracked stock (stock quantities are unchanged). `unracked` is the number of bottles that were racked there.",
        responses: {
          "200": jsonResponse("Rack deleted", {
            type: "object",
            required: ["ok", "unracked"],
            properties: {
              ok: { type: "boolean", enum: [true] },
              unracked: { type: "integer" },
            },
          }),
          "401": unauthorizedResponse,
          "404": jsonError("Rack not found", "Casier introuvable"),
        },
      },
    },
    "/api/history": {
      get: {
        tags: ["History"],
        operationId: "listHistory",
        summary: "List consumed bottles",
        description: "Returns history entries with `action: \"bu\"`, most recent first (`consumedAt` descending).",
        responses: {
          "200": jsonResponse("Consumed history entries", {
            type: "array",
            items: { $ref: "#/components/schemas/WineHistory" },
          }),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/history/{id}": {
      parameters: [
        {
          name: "id",
          in: "path",
          required: true,
          description: "WineHistory id.",
          schema: { type: "string" },
        },
      ],
      patch: {
        tags: ["History"],
        operationId: "rateHistoryEntry",
        summary: "Rate a history entry",
        description: "Sets the rating of a history entry. Passing `null` or omitting `rating` clears it.",
        requestBody: jsonBody({
          type: "object",
          properties: {
            rating: { ...numberOrNull, description: "Rating value, or null to clear." },
          },
        }),
        responses: {
          "200": jsonResponse("Updated history entry", { $ref: "#/components/schemas/WineHistory" }),
          "401": unauthorizedResponse,
          "500": serverErrorResponse,
        },
      },
    },
    "/api/stats": {
      get: {
        tags: ["Stats"],
        operationId: "getStats",
        summary: "Cellar statistics",
        description:
          "Aggregates over in-stock vintages (`quantity > 0`): total bottles, distinct wines, total market value, bottle counts by color and region, and the oldest/newest vintage years (null if none).",
        responses: {
          "200": jsonResponse("Cellar statistics", { $ref: "#/components/schemas/Stats" }),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/export": {
      get: {
        tags: ["Import/Export"],
        operationId: "exportCellar",
        summary: "Export the whole cellar as JSON",
        description:
          "Returns all database rows as raw Prisma records plus all stored images encoded in base64 in `images` (filename -> base64, including legacy wine-images). Sent with `Content-Disposition: attachment`. Read-only.",
        responses: {
          "200": {
            description: "Complete cellar export",
            headers: {
              "Content-Disposition": {
                description: "attachment; filename=\"cellar-export-YYYY-MM-DD.json\"",
                schema: { type: "string" },
              },
            },
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ExportData" },
              },
            },
          },
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/import": {
      post: {
        tags: ["Import/Export"],
        operationId: "importCellar",
        summary: "Replace the whole cellar from an export (destructive)",
        description:
          "DESTRUCTIVE: deletes all existing slots, vintages, wines, racks and history in a transaction, then inserts the provided export records in dependency order. Duplicate slot positions in the payload are skipped. `images` is ignored here (use `POST /api/import/images` for images). Requires `version` and `wines`; at least `version` must be truthy and `wines` an array.",
        requestBody: jsonBody({ $ref: "#/components/schemas/ImportPayload" }),
        responses: {
          "200": jsonResponse("Import completed", {
            type: "object",
            required: ["ok", "imported"],
            properties: {
              ok: { type: "boolean", enum: [true] },
              imported: {
                type: "object",
                required: ["wines", "vintages", "slots", "racks", "history"],
                properties: {
                  wines: { type: "integer" },
                  vintages: { type: "integer" },
                  slots: { type: "integer" },
                  racks: { type: "integer" },
                  history: { type: "integer" },
                },
              },
            },
          }),
          "400": jsonError("Invalid JSON or export format"),
          "401": unauthorizedResponse,
          "500": serverErrorResponse,
        },
      },
    },
    "/api/import/images": {
      post: {
        tags: ["Import/Export"],
        operationId: "importImages",
        summary: "Write exported images to disk",
        description:
          "Writes base64-encoded images into the served wine images directory (`/wine-images/<filename>`). Filenames must not escape that directory. Returns the number of written images and per-file errors.",
        requestBody: jsonBody({
          type: "object",
          required: ["images"],
          properties: {
            images: {
              type: "object",
              description: "Map of filename to base64-encoded image data.",
              additionalProperties: { type: "string", contentEncoding: "base64" },
            },
          },
        }),
        responses: {
          "200": jsonResponse("Images processed", {
            type: "object",
            required: ["ok", "images", "errors"],
            properties: {
              ok: { type: "boolean", enum: [true] },
              images: { type: "integer", description: "Number of files written." },
              errors: { type: "array", items: { type: "string" } },
            },
          }),
          "400": jsonError("Invalid JSON or missing images field"),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/wines/upload-image": {
      post: {
        tags: ["Images"],
        operationId: "uploadWineImage",
        summary: "Upload a wine bottle image",
        description:
          "Stores the uploaded image in the served images directory as `<id>.<ext>` (extension derived from filename or MIME type) and returns its public URL.",
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file", "id"],
                properties: {
                  file: { type: "string", format: "binary", description: "Image file." },
                  id: { type: "string", description: "Wine id used as the filename." },
                },
              },
            },
          },
        },
        responses: {
          "200": jsonResponse("Image stored", {
            type: "object",
            required: ["url"],
            properties: {
              url: { type: "string", description: "Public URL, e.g. `/wine-images/<id>.png`." },
            },
          }),
          "400": jsonError("Missing file/id or invalid id"),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/wines/remove-background": {
      post: {
        tags: ["Images"],
        operationId: "removeWineImageBackground",
        summary: "Remove the background of a wine image",
        description:
          "Runs background removal on a remote URL or a local `/wine-images/...` file and saves the cutout as `<wineId>-cutout.png`. May take up to 120 seconds; returns the new public image URL.",
        requestBody: jsonBody({
          type: "object",
          required: ["id", "imageUrl"],
          properties: {
            id: { type: "string", description: "Wine id that must exist." },
            imageUrl: {
              type: "string",
              description: "Either an absolute http(s) image URL or a local path beginning with `/`.",
            },
          },
        }),
        responses: {
          "200": jsonResponse("Cutout created", {
            type: "object",
            required: ["url"],
            properties: {
              url: { type: "string", description: "Public URL, e.g. `/wine-images/<id>-cutout.png`." },
            },
          }),
          "400": jsonError("Invalid request or image could not be loaded"),
          "401": unauthorizedResponse,
          "404": jsonError("Wine or local image not found"),
          "500": jsonError("Background removal failed"),
        },
      },
    },
    "/api/wines/image-search": {
      get: {
        tags: ["Images"],
        operationId: "searchWineImages",
        summary: "Search bottle images by wine name",
        description:
          "Queries an external wine catalogue (Vivino) and returns up to 6 matching wines with bottle image URLs. Returns an empty result list when `q` is missing or the upstream call fails.",
        parameters: [
          {
            name: "q",
            in: "query",
            required: false,
            description: "Wine name query, e.g. `Château Margaux`.",
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": jsonResponse("Search results", {
            type: "object",
            required: ["results"],
            properties: {
              results: {
                type: "array",
                maxItems: 6,
                items: { $ref: "#/components/schemas/ImageSearchResult" },
              },
            },
          }),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/wines/premium": {
      get: {
        tags: ["Wines"],
        operationId: "listPremiumWines",
        summary: "List the most expensive wines in stock",
        description:
          "Returns in-stock vintages that have a market price, sorted by market price descending. Pagination is bounded: `take` is clamped to 1..6 and only the first 18 results are reachable (`total` is capped at 18).",
        parameters: [
          {
            name: "skip",
            in: "query",
            required: false,
            description: "Offset (default 0, negative values become 0).",
            schema: { type: "integer", default: 0, minimum: 0 },
          },
          {
            name: "take",
            in: "query",
            required: false,
            description: "Page size (default 6, clamped to 1..6).",
            schema: { type: "integer", default: 6, minimum: 1, maximum: 6 },
          },
        ],
        responses: {
          "200": jsonResponse("Premium wines page", {
            type: "object",
            required: ["wines", "total"],
            properties: {
              wines: {
                type: "array",
                items: { $ref: "#/components/schemas/PremiumWine" },
              },
              total: { type: "integer", description: "Total matching rows, capped at 18." },
            },
          }),
          "401": unauthorizedResponse,
        },
      },
    },
    "/api/settings/api-token": {
      get: {
        tags: ["Settings"],
        operationId: "getApiTokenInfo",
        summary: "Get API token metadata",
        description: "Returns whether an API token exists and its creation/last-use dates. The token itself is never returned here.",
        responses: {
          "200": jsonResponse("Token metadata", { $ref: "#/components/schemas/ApiTokenInfo" }),
          "401": unauthorizedResponse,
        },
      },
      post: {
        tags: ["Settings"],
        operationId: "createApiToken",
        summary: "Generate a new API token",
        description:
          "Generates a new API token and invalidates any previous token (only one token can exist). The plaintext `token` is returned only in this response; only its hash is stored.",
        responses: {
          "200": jsonResponse("New token (shown once)", {
            type: "object",
            required: ["token", "createdAt"],
            properties: {
              token: { type: "string", description: "Plaintext Bearer token; store it securely." },
              createdAt: dateTime,
            },
          }),
          "401": unauthorizedResponse,
        },
      },
      delete: {
        tags: ["Settings"],
        operationId: "revokeApiToken",
        summary: "Revoke the API token",
        description: "Deletes all API tokens. Existing Bearer tokens stop working immediately.",
        responses: {
          "200": jsonResponse("Token revoked", {
            type: "object",
            required: ["ok"],
            properties: { ok: { type: "boolean", enum: [true] } },
          }),
          "401": unauthorizedResponse,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        description:
          "API token generated via `POST /api/settings/api-token`. Send as `Authorization: Bearer <token>`. A valid token grants full access to the API.",
      },
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "session",
        description: "Session cookie set by `POST /api/auth/login` (valid for 30 days).",
      },
    },
    responses: {
      Unauthorized: jsonError("Missing or invalid session/API token", "Unauthorized"),
      BadRequest: jsonError("Invalid request"),
      NotFound: jsonError("Resource not found"),
      Conflict: jsonError("Conflict with existing data"),
      InternalError: jsonError("Unexpected server error"),
    },
    schemas: {
      Error: {
        type: "object",
        required: ["error"],
        properties: {
          error: { type: "string" },
        },
      },
      Wine: {
        type: "object",
        required: [
          "id",
          "name",
          "producer",
          "color",
          "region",
          "appellation",
          "grapeVarieties",
          "country",
          "description",
          "notes",
          "foodPairing",
          "imageUrl",
          "createdAt",
          "updatedAt",
        ],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          producer: stringOrNull,
          color: { ...stringOrNull, description: "Wine color, e.g. `rouge`, `blanc`, `rosé`." },
          region: stringOrNull,
          appellation: stringOrNull,
          grapeVarieties: { ...stringOrNull, description: "Free-text grape varieties." },
          country: { ...stringOrNull, description: "Defaults to `France`." },
          description: stringOrNull,
          notes: stringOrNull,
          foodPairing: stringOrNull,
          imageUrl: { ...stringOrNull, description: "Local image URL such as `/wine-images/<file>` or an external URL." },
          createdAt: dateTime,
          updatedAt: dateTime,
          vintages: {
            type: "array",
            description: "Present on wine endpoints, sorted by vintage descending.",
            items: wineVintageRef,
          },
        },
      },
      WineVintage: {
        type: "object",
        required: [
          "id",
          "wineId",
          "vintage",
          "quantity",
          "volume",
          "purchasePrice",
          "marketPrice",
          "drinkFrom",
          "drinkUntil",
          "createdAt",
          "updatedAt",
        ],
        properties: {
          id: { type: "string" },
          wineId: { type: "string" },
          vintage: { ...intOrNull, description: "Vintage year, or null for non-vintage wines." },
          quantity: { type: "integer", description: "Total bottles in stock." },
          volume: { type: "integer", description: "Bottle volume in centiliters (default 75)." },
          purchasePrice: { ...numberOrNull, description: "Purchase price per bottle." },
          marketPrice: { ...numberOrNull, description: "Estimated market price per bottle." },
          drinkFrom: { ...intOrNull, description: "Start year of the drinking window." },
          drinkUntil: { ...intOrNull, description: "End year of the drinking window." },
          createdAt: dateTime,
          updatedAt: dateTime,
          slots: {
            type: "array",
            description:
              "On `GET /api/wines` list results, each item only contains `id`. Full slot objects are returned by rack endpoints.",
            items: {
              type: "object",
              required: ["id"],
              properties: {
                id: { type: "string" },
                vintageId: { type: "string" },
                rackId: { type: "string" },
                rackRow: { type: "integer" },
                rackCol: { type: "integer" },
                quantity: { type: "integer" },
                createdAt: dateTime,
              },
            },
          },
        },
      },
      WineVintageSlot: {
        type: "object",
        required: ["id", "vintageId", "rackId", "rackRow", "rackCol", "quantity", "createdAt"],
        properties: {
          id: { type: "string" },
          vintageId: { type: "string" },
          rackId: { type: "string" },
          rackRow: { type: "integer", description: "0-based row index." },
          rackCol: { type: "integer", description: "0-based column index." },
          quantity: { type: "integer", description: "Bottles stored in this slot." },
          createdAt: dateTime,
        },
      },
      RackLevel: {
        type: "object",
        required: ["id", "rackId", "position", "front", "back"],
        properties: {
          id: { type: "string" },
          rackId: { type: "string" },
          position: { type: "integer", description: "0 = top shelf." },
          front: { type: "integer", description: "Bottles in the front row." },
          back: { type: "integer", description: "Bottles in the back row (0 when single depth)." },
        },
      },
      Rack: {
        type: "object",
        required: ["id", "name", "rows", "cols", "levels"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          rows: { type: "integer", description: "Derived: number of shelves (height)." },
          cols: { type: "integer", description: "Derived: widest row (width)." },
          levels: {
            type: "array",
            description: "Shelves sorted by position ascending. Order: position, then front row, then back row, each left to right.",
            items: { $ref: "#/components/schemas/RackLevel" },
          },
          slots: {
            type: "array",
            description: "Present on `GET /api/racks` only, sorted by row then column.",
            items: { $ref: "#/components/schemas/WineVintageSlot" },
          },
        },
      },
      WineHistory: {
        type: "object",
        required: [
          "id",
          "action",
          "reason",
          "note",
          "wineName",
          "producer",
          "vintage",
          "color",
          "appellation",
          "region",
          "country",
          "volume",
          "quantity",
          "rating",
          "imageUrl",
          "consumedAt",
          "createdAt",
        ],
        properties: {
          id: { type: "string" },
          action: { type: "string", description: "`bu`, `retiré` or `ajout`." },
          reason: {
            ...stringOrNull,
            description: "Removal reason: `offert`, `regul` or `suppression`; null for tastings/additions.",
          },
          note: stringOrNull,
          wineName: { type: "string" },
          producer: stringOrNull,
          vintage: intOrNull,
          color: stringOrNull,
          appellation: stringOrNull,
          region: stringOrNull,
          country: stringOrNull,
          volume: { type: "integer" },
          quantity: { type: "integer" },
          rating: numberOrNull,
          imageUrl: stringOrNull,
          consumedAt: dateTime,
          createdAt: dateTime,
        },
      },
      WineCreateInput: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string" },
          producer: stringOrNull,
          color: stringOrNull,
          region: stringOrNull,
          appellation: stringOrNull,
          grapeVarieties: stringOrNull,
          country: stringOrNull,
          description: stringOrNull,
          notes: stringOrNull,
          foodPairing: stringOrNull,
          imageUrl: {
            ...stringOrNull,
            description: "Image URL; remote URLs are downloaded and stored locally.",
          },
          vintage: intOrNull,
          quantity: { type: "integer", default: 1 },
          volume: { type: "integer", default: 75 },
          purchasePrice: numberOrNull,
          marketPrice: numberOrNull,
          drinkFrom: intOrNull,
          drinkUntil: intOrNull,
        },
      },
      WineUpdateInput: {
        type: "object",
        description:
          "Omitted fields are left unchanged, except `imageUrl`: omitting it clears the image.",
        properties: {
          name: { type: "string" },
          producer: stringOrNull,
          color: stringOrNull,
          region: stringOrNull,
          appellation: stringOrNull,
          grapeVarieties: stringOrNull,
          country: stringOrNull,
          description: stringOrNull,
          notes: stringOrNull,
          foodPairing: stringOrNull,
          imageUrl: { ...stringOrNull, description: "Image URL; remote URLs are downloaded and stored locally." },
        },
      },
      VintageUpdateInput: {
        type: "object",
        properties: {
          vintage: intOrNull,
          quantity: { type: "integer" },
          volume: { type: "integer" },
          purchasePrice: numberOrNull,
          marketPrice: numberOrNull,
          drinkFrom: intOrNull,
          drinkUntil: intOrNull,
        },
      },
      VintageAddInput: {
        type: "object",
        properties: {
          vintage: { ...intOrNull, description: "Vintage year to increment or create." },
          quantity: { type: "integer", default: 1, description: "Bottles to add." },
          volume: { type: "integer", description: "Only used when creating a new vintage; default 75." },
          purchasePrice: numberOrNull,
          marketPrice: numberOrNull,
          drinkFrom: intOrNull,
          drinkUntil: intOrNull,
        },
      },
      RemoveInput: {
        type: "object",
        properties: {
          quantity: { type: "integer", default: 1 },
          reason: {
            type: "string",
            enum: ["offert", "regul", "suppression"],
            default: "regul",
          },
          note: { type: "string", maxLength: 500 },
          slotId: { type: "string", description: "Slot to decrement in priority." },
        },
      },
      RackPlacementInput: {
        type: "object",
        required: ["rackId", "rackRow", "rackCol"],
        properties: {
          rackId: { type: "string" },
          rackRow: { type: "integer", minimum: 0 },
          rackCol: { type: "integer", minimum: 0 },
          quantity: { type: "integer", default: 1, minimum: 1 },
        },
      },
      RackInput: {
        oneOf: [
          {
            type: "object",
            required: ["name", "layout"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 30 },
              layout: {
                type: "array",
                minItems: 1,
                maxItems: 12,
                items: {
                  type: "object",
                  required: ["front", "back"],
                  properties: {
                    front: { type: "integer", minimum: 1, maximum: 20 },
                    back: { type: "integer", minimum: 0, maximum: 20 },
                  },
                },
              },
              unrackOverflow: {
                type: "boolean",
                default: false,
                description: "PATCH only: allow removing occupied slots (bottles become unracked).",
              },
            },
          },
          {
            type: "object",
            required: ["name", "levels", "cols", "depth"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 30 },
              levels: { type: "integer", minimum: 1, maximum: 12, description: "Number of shelves." },
              cols: { type: "integer", minimum: 1, maximum: 20, description: "Bottles per row." },
              depth: { type: "integer", enum: [1, 2], description: "1 or 2 rows deep." },
              unrackOverflow: {
                type: "boolean",
                default: false,
                description: "PATCH only: allow removing occupied slots (bottles become unracked).",
              },
            },
          },
        ],
      },
      Stats: {
        type: "object",
        required: [
          "totalBottles",
          "totalWines",
          "totalMarketValue",
          "byColor",
          "byRegion",
          "oldestVintage",
          "newestVintage",
        ],
        properties: {
          totalBottles: { type: "integer" },
          totalWines: { type: "integer", description: "Distinct wines with at least one bottle in stock." },
          totalMarketValue: { type: "number" },
          byColor: {
            type: "object",
            additionalProperties: { type: "integer" },
            description: "Bottle count keyed by color (`inconnu` when null).",
          },
          byRegion: {
            type: "object",
            additionalProperties: { type: "integer" },
            description: "Bottle count keyed by region (`inconnu` when null).",
          },
          oldestVintage: intOrNull,
          newestVintage: intOrNull,
        },
      },
      ImageSearchResult: {
        type: "object",
        required: ["id", "name", "image", "winery", "vintage"],
        properties: {
          id: { type: "integer" },
          name: { type: "string" },
          image: { type: "string", description: "Bottle image URL." },
          winery: { type: "string" },
          vintage: intOrNull,
        },
      },
      PremiumWine: {
        type: "object",
        required: ["id", "name", "producer", "vintage", "color", "appellation", "marketPrice", "imageUrl"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          producer: stringOrNull,
          vintage: intOrNull,
          color: stringOrNull,
          appellation: stringOrNull,
          marketPrice: { type: "number" },
          imageUrl: stringOrNull,
        },
      },
      ExportData: {
        type: "object",
        required: [
          "version",
          "exportedAt",
          "wines",
          "wineVintages",
          "wineVintageSlots",
          "racks",
          "wineHistory",
          "images",
        ],
        properties: {
          version: { type: "integer", enum: [1] },
          exportedAt: dateTime,
          wines: { type: "array", items: { $ref: "#/components/schemas/Wine" } },
          wineVintages: { type: "array", items: { $ref: "#/components/schemas/WineVintage" } },
          wineVintageSlots: { type: "array", items: { $ref: "#/components/schemas/WineVintageSlot" } },
          racks: { type: "array", items: { $ref: "#/components/schemas/Rack" } },
          wineHistory: { type: "array", items: { $ref: "#/components/schemas/WineHistory" } },
          images: {
            type: "object",
            description: "Map of image filename to base64 content.",
            additionalProperties: { type: "string", contentEncoding: "base64" },
          },
        },
      },
      ImportPayload: {
        type: "object",
        required: ["version", "wines"],
        properties: {
          version: { type: "integer", description: "Export format version (required, truthy)." },
          exportedAt: dateTime,
          wines: { type: "array", items: { $ref: "#/components/schemas/Wine" } },
          wineVintages: { type: "array", items: { $ref: "#/components/schemas/WineVintage" } },
          wineVintageSlots: { type: "array", items: { $ref: "#/components/schemas/WineVintageSlot" } },
          racks: { type: "array", items: { $ref: "#/components/schemas/Rack" } },
          wineHistory: { type: "array", items: { $ref: "#/components/schemas/WineHistory" } },
          images: {
            type: "object",
            description: "Ignored by this endpoint; use POST /api/import/images.",
            additionalProperties: { type: "string" },
          },
        },
      },
      ApiTokenInfo: {
        type: "object",
        required: ["exists", "createdAt", "lastUsedAt"],
        properties: {
          exists: { type: "boolean" },
          createdAt: dateTimeOrNull,
          lastUsedAt: dateTimeOrNull,
        },
      },
    },
  },
};
