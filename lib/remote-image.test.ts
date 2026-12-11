import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  RemoteImageError,
  assertPublicImageUrl,
  fetchRemoteImage,
  isBlockedIpAddress,
  parseRemoteImageUrl,
} from "./remote-image";

const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateLookup = async () => [{ address: "10.0.0.5", family: 4 }];

function imageResponse(
  body: string | Uint8Array = new Uint8Array([1, 2, 3]),
  headers: Record<string, string> = {},
) {
  return new Response(body as BodyInit, {
    status: 200,
    headers: { "content-type": "image/png", ...headers },
  });
}

describe("isBlockedIpAddress", () => {
  it("bloque les plages internes et réservées", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fe80::1",
      "fc00::1",
      "::ffff:127.0.0.1",
      "2001:db8::1",
    ]) {
      expect(isBlockedIpAddress(address), address).toBe(true);
    }
  });

  it("laisse passer les adresses publiques", () => {
    expect(isBlockedIpAddress("93.184.216.34")).toBe(false);
    expect(isBlockedIpAddress("2606:2800:220:1:248:1893:25c8:1946")).toBe(false);
  });

  it("refuse une valeur qui n'est pas une IP", () => {
    expect(isBlockedIpAddress("exemple.com")).toBe(true);
    expect(isBlockedIpAddress("")).toBe(true);
  });
});

describe("parseRemoteImageUrl", () => {
  it("accepte http et https", () => {
    expect(parseRemoteImageUrl("http://exemple.com/a.png").hostname).toBe("exemple.com");
    expect(parseRemoteImageUrl("https://exemple.com/a.png").protocol).toBe("https:");
  });

  it("refuse les autres schémas et les URL invalides", () => {
    expect(() => parseRemoteImageUrl("file:///etc/passwd")).toThrow(RemoteImageError);
    expect(() => parseRemoteImageUrl("ftp://exemple.com/a.png")).toThrow(RemoteImageError);
    expect(() => parseRemoteImageUrl("javascript:alert(1)")).toThrow(RemoteImageError);
    expect(() => parseRemoteImageUrl("pas une url")).toThrow(RemoteImageError);
  });

  it("refuse les identifiants embarqués", () => {
    expect(() => parseRemoteImageUrl("https://user:pass@exemple.com/a.png")).toThrow(RemoteImageError);
  });
});

describe("assertPublicImageUrl", () => {
  it("refuse localhost et les suffixes internes", async () => {
    await expect(assertPublicImageUrl("http://localhost/a.png", publicLookup)).rejects.toThrow(
      "Hôte interne refusé",
    );
    await expect(assertPublicImageUrl("http://serveur.local/a.png", publicLookup)).rejects.toThrow(
      "Hôte interne refusé",
    );
    await expect(assertPublicImageUrl("http://db.internal/a.png", publicLookup)).rejects.toThrow(
      "Hôte interne refusé",
    );
  });

  it("refuse une IP littérale interne sans résolution DNS", async () => {
    await expect(assertPublicImageUrl("http://192.168.0.10/a.png", publicLookup)).rejects.toThrow(
      "Adresse interne refusée",
    );
    await expect(assertPublicImageUrl("http://[::1]/a.png", publicLookup)).rejects.toThrow(
      "Adresse interne refusée",
    );
    await expect(assertPublicImageUrl("http://169.254.169.254/latest/meta-data", publicLookup)).rejects.toThrow(
      "Adresse interne refusée",
    );
  });

  it("refuse un nom qui résout vers une adresse interne", async () => {
    await expect(assertPublicImageUrl("https://exemple.com/a.png", privateLookup)).rejects.toThrow(
      "Hôte interne refusé",
    );
  });

  it("refuse un nom introuvable", async () => {
    const failingLookup = async () => {
      throw new Error("ENOTFOUND");
    };
    await expect(assertPublicImageUrl("https://inconnu.test/a.png", failingLookup)).rejects.toThrow(
      "Nom d'hôte introuvable",
    );
    await expect(assertPublicImageUrl("https://vide.test/a.png", async () => [])).rejects.toThrow(
      "Nom d'hôte introuvable",
    );
  });

  it("accepte un hôte public", async () => {
    const url = await assertPublicImageUrl("https://exemple.com/a.png", publicLookup);
    expect(url.toString()).toBe("https://exemple.com/a.png");
  });
});

describe("fetchRemoteImage", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  it("télécharge une image publique", async () => {
    fetchMock.mockResolvedValue(imageResponse());

    const image = await fetchRemoteImage("https://exemple.com/a.png", { lookup: publicLookup });

    expect(image.contentType).toBe("image/png");
    expect(image.buffer.byteLength).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuse une cible interne avant tout appel réseau", async () => {
    await expect(
      fetchRemoteImage("http://127.0.0.1:8080/a.png", { lookup: publicLookup }),
    ).rejects.toThrow("Adresse interne refusée");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuse un contenu qui n'est pas une image", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } }),
    );

    await expect(fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup })).rejects.toThrow(
      "n'est pas une image",
    );
  });

  it("refuse une image trop volumineuse (content-length)", async () => {
    fetchMock.mockResolvedValue(
      imageResponse(new Uint8Array([1, 2, 3]), { "content-length": String(10 * 1024 * 1024) }),
    );

    await expect(
      fetchRemoteImage("https://exemple.com/a.png", { lookup: publicLookup, maxBytes: 1024 }),
    ).rejects.toThrow("trop volumineuse");
  });

  it("refuse une image trop volumineuse (corps réel)", async () => {
    fetchMock.mockResolvedValue(imageResponse(new Uint8Array(2048)));

    await expect(
      fetchRemoteImage("https://exemple.com/a.png", { lookup: publicLookup, maxBytes: 1024 }),
    ).rejects.toThrow("trop volumineuse");
  });

  it("refuse une image vide", async () => {
    fetchMock.mockResolvedValue(imageResponse(new Uint8Array(0)));

    await expect(fetchRemoteImage("https://exemple.com/a.png", { lookup: publicLookup })).rejects.toThrow(
      "Image vide",
    );
  });

  it("refuse une réponse HTTP en erreur", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 403 }));

    await expect(fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup })).rejects.toThrow(
      "Impossible de récupérer l'image (403)",
    );
  });

  it("refuse une redirection vers une cible interne", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } }),
    );

    await expect(fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup })).rejects.toThrow(
      "Adresse interne refusée",
    );
  });

  it("suit une redirection publique en la revalidant", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "/final.png" } }))
      .mockResolvedValueOnce(imageResponse());

    const image = await fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup });

    expect(image.buffer.byteLength).toBe(3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("borne le nombre de redirections", async () => {
    fetchMock.mockImplementation(
      async () => new Response(null, { status: 302, headers: { location: "https://exemple.com/encore" } }),
    );

    await expect(fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup })).rejects.toThrow(
      "Trop de redirections",
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("refuse une redirection sans destination", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302 }));

    await expect(fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup })).rejects.toThrow(
      "Redirection sans destination",
    );
  });

  it("enveloppe une erreur réseau", async () => {
    fetchMock.mockRejectedValue(new Error("connexion refusée"));

    await expect(fetchRemoteImage("https://exemple.com/a", { lookup: publicLookup })).rejects.toThrow(
      "Impossible de récupérer l'image : connexion refusée",
    );
  });
});
