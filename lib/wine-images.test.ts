import { beforeEach, describe, expect, it, vi } from "vitest";
import { access, realpath } from "fs/promises";
import { join } from "path";

vi.mock("fs/promises", () => ({ access: vi.fn(), realpath: vi.fn() }));

import {
  LEGACY_WINE_IMAGES_DIR,
  WINE_IMAGES_DIR,
  getLegacyWineImagePath,
  getWineImageContentType,
  getWineImagePath,
  getWineImageUrl,
  isSafeWineImageFilename,
  normalizeWineImageUrl,
  resolveServedWineImagePath,
  resolveWineImagePath,
} from "./wine-images";

const accessMock = vi.mocked(access);
const realpathMock = vi.mocked(realpath);

describe("getWineImageUrl / chemins", () => {
  it("préfixe les URL servies", () => {
    expect(getWineImageUrl("abc.jpg")).toBe("/wine-images/abc.jpg");
  });

  it("résout les chemins disque (actuel et legacy)", () => {
    expect(getWineImagePath("abc.jpg")).toBe(join(WINE_IMAGES_DIR, "abc.jpg"));
    expect(getLegacyWineImagePath("abc.jpg")).toBe(join(LEGACY_WINE_IMAGES_DIR, "abc.jpg"));
  });
});

describe("isSafeWineImageFilename", () => {
  it("accepte un simple nom de fichier", () => {
    expect(isSafeWineImageFilename("abc.jpg")).toBe(true);
    expect(isSafeWineImageFilename("w1-cutout.png")).toBe(true);
  });

  it("refuse les séparateurs, les segments spéciaux et l'octet nul", () => {
    expect(isSafeWineImageFilename("")).toBe(false);
    expect(isSafeWineImageFilename(".")).toBe(false);
    expect(isSafeWineImageFilename("..")).toBe(false);
    expect(isSafeWineImageFilename("../cellar.db")).toBe(false);
    expect(isSafeWineImageFilename("sous-dossier/abc.png")).toBe(false);
    expect(isSafeWineImageFilename("sous-dossier\\abc.png")).toBe(false);
    expect(isSafeWineImageFilename("abc\0.png")).toBe(false);
    expect(isSafeWineImageFilename("a".repeat(256))).toBe(false);
  });
});

describe("resolveWineImagePath", () => {
  it("résout un fichier sous la racine", () => {
    expect(resolveWineImagePath(WINE_IMAGES_DIR, "abc.jpg")).toBe(join(WINE_IMAGES_DIR, "abc.jpg"));
  });

  it("accepte un sous-dossier relatif", () => {
    expect(resolveWineImagePath(WINE_IMAGES_DIR, "2015/abc.jpg")).toBe(
      join(WINE_IMAGES_DIR, "2015", "abc.jpg"),
    );
  });

  it("refuse la remontée de répertoire et les chemins absolus", () => {
    expect(resolveWineImagePath(WINE_IMAGES_DIR, "../cellar.db")).toBeNull();
    expect(resolveWineImagePath(WINE_IMAGES_DIR, "../../etc/passwd")).toBeNull();
    expect(resolveWineImagePath(WINE_IMAGES_DIR, "/etc/passwd")).toBeNull();
    expect(resolveWineImagePath(WINE_IMAGES_DIR, "")).toBeNull();
  });

  it("refuse une racine elle-même", () => {
    expect(resolveWineImagePath(WINE_IMAGES_DIR, ".")).toBeNull();
  });
});

describe("getWineImageContentType", () => {
  it.each([
    ["a.jpg", "image/jpeg"],
    ["a.jpeg", "image/jpeg"],
    ["a.png", "image/png"],
    ["a.webp", "image/webp"],
    ["a.avif", "image/avif"],
    ["a.gif", "image/gif"],
    ["a.heic", "image/heic"],
    ["a.heif", "image/heif"],
  ])("associe %s au bon type MIME", (filename, expected) => {
    expect(getWineImageContentType(filename)).toBe(expected);
  });

  it("ignore la casse de l'extension", () => {
    expect(getWineImageContentType("PHOTO.JPG")).toBe("image/jpeg");
  });

  it("retombe sur un type générique pour une extension inconnue ou absente", () => {
    expect(getWineImageContentType("archive.zip")).toBe("application/octet-stream");
    expect(getWineImageContentType("sans-extension")).toBe("application/octet-stream");
  });
});

describe("normalizeWineImageUrl", () => {
  it("convertit l'ancien préfixe /wines/", () => {
    expect(normalizeWineImageUrl("/wines/abc.jpg")).toBe("/wine-images/abc.jpg");
  });

  it("conserve le query string", () => {
    expect(normalizeWineImageUrl("/wines/abc.jpg?v=2")).toBe("/wine-images/abc.jpg?v=2");
  });

  it("gère les sous-dossiers", () => {
    expect(normalizeWineImageUrl("/wines/2015/abc.png")).toBe("/wine-images/2015/abc.png");
  });

  it("laisse intactes les URL déjà normalisées ou externes", () => {
    expect(normalizeWineImageUrl("/wine-images/abc.jpg")).toBe("/wine-images/abc.jpg");
    expect(normalizeWineImageUrl("https://exemple.com/abc.jpg")).toBe("https://exemple.com/abc.jpg");
    expect(normalizeWineImageUrl("/wines")).toBe("/wines");
  });

  it("renvoie null pour une valeur absente", () => {
    expect(normalizeWineImageUrl(null)).toBeNull();
    expect(normalizeWineImageUrl(undefined)).toBeNull();
    expect(normalizeWineImageUrl("")).toBe("");
  });
});

describe("resolveServedWineImagePath", () => {
  beforeEach(() => {
    accessMock.mockReset();
    realpathMock.mockReset();
    realpathMock.mockImplementation(async (path) => String(path));
  });

  it("renvoie le chemin actuel quand il existe", async () => {
    accessMock.mockResolvedValue(undefined);

    expect(await resolveServedWineImagePath("abc.jpg")).toBe(getWineImagePath("abc.jpg"));
    expect(accessMock).toHaveBeenCalledTimes(1);
    expect(accessMock).toHaveBeenCalledWith(getWineImagePath("abc.jpg"));
  });

  it("bascule sur le dossier legacy si le fichier actuel est absent", async () => {
    accessMock.mockRejectedValueOnce(new Error("absent")).mockResolvedValueOnce(undefined);

    expect(await resolveServedWineImagePath("abc.jpg")).toBe(getLegacyWineImagePath("abc.jpg"));
    expect(accessMock).toHaveBeenNthCalledWith(2, getLegacyWineImagePath("abc.jpg"));
  });

  it("renvoie null si aucun candidat n'existe", async () => {
    accessMock.mockRejectedValue(new Error("absent"));

    expect(await resolveServedWineImagePath("abc.jpg")).toBeNull();
  });

  it("accepte un sous-dossier", async () => {
    accessMock.mockResolvedValue(undefined);

    expect(await resolveServedWineImagePath("2015/abc.jpg")).toBe(
      join(WINE_IMAGES_DIR, "2015", "abc.jpg"),
    );
  });

  it("refuse la remontée de répertoire et les chemins absolus", async () => {
    accessMock.mockResolvedValue(undefined);

    expect(await resolveServedWineImagePath("../cellar.db")).toBeNull();
    expect(await resolveServedWineImagePath("../../etc/passwd")).toBeNull();
    expect(await resolveServedWineImagePath("/etc/passwd")).toBeNull();
    expect(accessMock).not.toHaveBeenCalled();
  });

  it("refuse un lien symbolique qui pointe hors du dossier", async () => {
    accessMock.mockResolvedValue(undefined);
    realpathMock.mockImplementation(async (path) =>
      String(path) === WINE_IMAGES_DIR ? WINE_IMAGES_DIR : "/etc/passwd",
    );

    expect(await resolveServedWineImagePath("lien.png")).toBeNull();
  });
});
