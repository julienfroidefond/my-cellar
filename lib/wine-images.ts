import { access, realpath } from "fs/promises";
import { isAbsolute, join, relative, resolve } from "path";

export const WINE_IMAGES_DIR = resolve(process.cwd(), "public", "wines");
export const LEGACY_WINE_IMAGES_DIR = resolve(process.cwd(), "public", "wine-images");
export const WINE_IMAGES_URL_PREFIX = "/wine-images";

const WINE_IMAGE_ROOTS = [WINE_IMAGES_DIR, LEGACY_WINE_IMAGES_DIR];

const MIME_BY_EXT: Record<string, string> = {
  avif: "image/avif",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function getWineImageUrl(filename: string) {
  return `${WINE_IMAGES_URL_PREFIX}/${filename}`;
}

export function getWineImagePath(filename: string) {
  return join(WINE_IMAGES_DIR, filename);
}

export function getLegacyWineImagePath(filename: string) {
  return join(LEGACY_WINE_IMAGES_DIR, filename);
}

/**
 * Vérifie qu'un nom de fichier est un simple nom de fichier (pas de
 * séparateur, pas de segment `.`/`..`, pas d'octet nul). Utilisé pour les
 * noms que l'on génère nous-mêmes (`<id>.png`, `<id>-cutout.png`, …).
 */
export function isSafeWineImageFilename(filename: string): boolean {
  if (!filename || filename.length > 255) return false;
  if (filename === "." || filename === "..") return false;
  if (filename.includes("/") || filename.includes("\\") || filename.includes("\0")) return false;
  return true;
}

/**
 * Résout un chemin sous `root` en garantissant qu'il reste confiné dans ce
 * dossier. Retourne `null` si le chemin s'en échappe (traversée `../`, chemin
 * absolu, changement de lecteur sous Windows, octet nul).
 *
 * Le garde `relative(...).startsWith("..")` est volontairement écrit dans la
 * même fonction que l'accès disque : c'est le motif reconnu par CodeQL
 * (`js/path-injection`) comme validation de confinement.
 */
export function resolveWineImagePath(root: string, filename: string): string | null {
  if (!filename || filename.includes("\0")) return null;

  const resolvedRoot = resolve(root);
  const target = resolve(resolvedRoot, filename);
  const rel = relative(resolvedRoot, target);
  if (!rel || isAbsolute(rel) || rel.startsWith("..")) return null;

  return target;
}

/**
 * Cherche une image servie dans le dossier actuel puis l'ancien dossier.
 * Chaque candidat est résolu, confiné, puis vérifié via `realpath` pour
 * empêcher qu'un lien symbolique ne fasse sortir du dossier autorisé.
 */
export async function resolveServedWineImagePath(filename: string) {
  for (const root of WINE_IMAGE_ROOTS) {
    const resolvedRoot = resolve(root);
    const candidate = resolve(resolvedRoot, filename);
    const rel = relative(resolvedRoot, candidate);
    if (!rel || isAbsolute(rel) || rel.startsWith("..")) continue;

    try {
      await access(candidate);
      const realRoot = await realpath(resolvedRoot);
      const realCandidate = await realpath(candidate);
      const realRel = relative(realRoot, realCandidate);
      if (!realRel || isAbsolute(realRel) || realRel.startsWith("..")) continue;
      return realCandidate;
    } catch {
      continue;
    }
  }

  return null;
}

export function getWineImageContentType(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

export function normalizeWineImageUrl(imageUrl: string | null | undefined) {
  if (!imageUrl) return imageUrl ?? null;

  const [pathname, search = ""] = imageUrl.split("?");
  if (!pathname.startsWith("/wines/")) {
    return imageUrl;
  }

  return `${WINE_IMAGES_URL_PREFIX}${pathname.slice("/wines".length)}${search ? `?${search}` : ""}`;
}
