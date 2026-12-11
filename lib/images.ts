import { mkdir, writeFile } from "fs/promises";
import { isAbsolute, relative, resolve } from "path";
import { fetchRemoteImage } from "@/lib/remote-image";
import { WINE_IMAGES_DIR, getWineImageUrl, isSafeWineImageFilename } from "@/lib/wine-images";

/**
 * Télécharge une image externe dans `public/wines`.
 *
 * L'URL passe par `fetchRemoteImage` (allowlist de schémas, refus des hôtes
 * internes, redirections revalidées, taille bornée) et le nom de fichier est
 * confiné dans `WINE_IMAGES_DIR` : une URL ou un `wineId` malveillant ne peut
 * donc ni atteindre le réseau interne ni écrire hors du dossier d'images.
 */
export async function downloadExternalImage(imageUrl: string, wineId: string): Promise<string> {
  if (!imageUrl || !imageUrl.startsWith("http")) return imageUrl;

  try {
    const image = await fetchRemoteImage(imageUrl);

    const ext = image.contentType.includes("png") ? "png" : "jpg";
    const filename = `${wineId}.${ext}`;
    if (!isSafeWineImageFilename(filename)) return imageUrl;

    const resolvedRoot = resolve(WINE_IMAGES_DIR);
    const target = resolve(resolvedRoot, filename);
    const rel = relative(resolvedRoot, target);
    if (!rel || isAbsolute(rel) || rel.startsWith("..")) return imageUrl;

    await mkdir(WINE_IMAGES_DIR, { recursive: true });
    await writeFile(target, image.buffer);

    return getWineImageUrl(filename);
  } catch {
    return imageUrl;
  }
}
