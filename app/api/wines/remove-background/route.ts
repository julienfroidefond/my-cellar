import { NextRequest, NextResponse } from "next/server";
import { access, mkdir, readFile, realpath, writeFile } from "fs/promises";
import { extname, isAbsolute, relative, resolve } from "path";
import { spawn } from "child_process";
import { prisma } from "@/lib/db";
import { RemoteImageError, fetchRemoteImage } from "@/lib/remote-image";
import {
  LEGACY_WINE_IMAGES_DIR,
  WINE_IMAGES_DIR,
  getWineImageUrl,
  isSafeWineImageFilename,
} from "@/lib/wine-images";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const WORKER = resolve(process.cwd(), "scripts/remove-bg-worker.mjs");
const TIMEOUT_MS = 120_000;
const WINE_IMAGE_ROOTS = [WINE_IMAGES_DIR, LEGACY_WINE_IMAGES_DIR];

function runWorker(imageBase64: string, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [WORKER], { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (fn: typeof resolve | typeof reject, value: string | Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value as never);
    };

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(reject, new Error("Timeout — détourage trop long (>2min)"));
    }, TIMEOUT_MS);

    child.stdout.on("data", (d: Buffer) => { stdout += d.toString(); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });
    child.on("error", (err) => {
      finish(reject, new Error(`Impossible de lancer le worker: ${err.message}`));
    });

    child.on("close", (code, signal) => {
      if (!stdout) {
        const suffix = stderr ? ` — ${stderr.slice(0, 300)}` : "";
        const reason = signal ? `signal ${signal}` : `exit ${code}`;
        finish(reject, new Error(`Worker crash (${reason})${suffix}`));
        return;
      }
      try {
        const result = JSON.parse(stdout);
        if (result.ok) finish(resolve, result.base64);
        else finish(reject, new Error(result.error));
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        const suffix = stderr ? ` — ${stderr.slice(0, 300)}` : "";
        finish(reject, new Error(`Réponse worker invalide (${signal ? `signal ${signal}` : `exit ${code}`}) — ${detail}${suffix}`));
      }
    });

    child.stdin.write(JSON.stringify({ imageBase64, mimeType }));
    child.stdin.end();
  });
}

/**
 * Lit une image locale en restant confiné dans les dossiers d'images servis.
 * La vérification `relative(...).startsWith("..")` et le `realpath` sont dans
 * la même fonction que `readFile` pour couvrir aussi les liens symboliques.
 */
async function readLocalWineImage(filename: string): Promise<Buffer | null> {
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

      return await readFile(realCandidate);
    } catch {
      continue;
    }
  }

  return null;
}

// POST /api/wines/remove-background — détoure automatiquement l'image d'un vin
// body JSON: { id: string, imageUrl: string }
export async function POST(req: NextRequest) {
  let id: string, imageUrl: string;
  try {
    ({ id, imageUrl } = await req.json());
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  if (!id || !imageUrl) {
    return NextResponse.json({ error: "id and imageUrl required" }, { status: 400 });
  }

  // L'`id` sert à construire le nom du fichier de sortie : on n'accepte que
  // l'identifiant d'un vin réellement présent en base.
  const wine = await prisma.wine.findUnique({ where: { id }, select: { id: true } });
  if (!wine) {
    return NextResponse.json({ error: "Vin introuvable" }, { status: 404 });
  }

  const outputName = `${wine.id}-cutout.png`;
  if (!isSafeWineImageFilename(outputName)) {
    return NextResponse.json({ error: "Identifiant de vin invalide" }, { status: 400 });
  }

  let imageBase64: string;
  let mimeType: string;

  try {
    if (imageUrl.startsWith("/")) {
      const filename = imageUrl.split("?")[0].split("/").pop();
      if (!filename || !isSafeWineImageFilename(filename)) {
        return NextResponse.json({ error: "URL d'image locale invalide" }, { status: 400 });
      }

      const buffer = await readLocalWineImage(filename);
      if (!buffer) {
        return NextResponse.json({ error: `Image introuvable sur le serveur: ${filename}` }, { status: 404 });
      }

      imageBase64 = buffer.toString("base64");
      mimeType = MIME_BY_EXT[extname(filename).toLowerCase()] ?? "image/jpeg";
    } else {
      const image = await fetchRemoteImage(imageUrl);
      imageBase64 = image.buffer.toString("base64");
      mimeType = image.contentType;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (err instanceof RemoteImageError) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: `Erreur lors du chargement de l'image : ${msg}` }, { status: 400 });
  }

  let base64Result: string;
  try {
    const t0 = Date.now();
    base64Result = await runWorker(imageBase64, mimeType);
    console.log(`remove-background worker OK in ${Date.now() - t0}ms, output size=${base64Result.length}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("remove-background worker failed:", msg);
    return NextResponse.json({ error: `Détourage échoué : ${msg}` }, { status: 500 });
  }

  try {
    const buffer = Buffer.from(base64Result, "base64");
    const resolvedRoot = resolve(WINE_IMAGES_DIR);
    const target = resolve(resolvedRoot, outputName);
    const rel = relative(resolvedRoot, target);
    if (!rel || isAbsolute(rel) || rel.startsWith("..")) {
      return NextResponse.json({ error: "Nom de fichier invalide" }, { status: 400 });
    }

    await mkdir(WINE_IMAGES_DIR, { recursive: true });
    await writeFile(target, buffer);
    return NextResponse.json({ url: getWineImageUrl(outputName) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Erreur lors de la sauvegarde : ${msg}` }, { status: 500 });
  }
}
