import { lookup as dnsLookup } from "node:dns/promises";
import { isIP, BlockList } from "node:net";

/**
 * Téléchargement d'images distantes avec confinement SSRF.
 *
 * Une image est fournie par l'utilisateur (URL collée dans le picker ou champ
 * `imageUrl` d'un vin). Avant tout `fetch`, on impose :
 *   - les schémas `http:` / `https:` uniquement ;
 *   - aucun identifiant dans l'URL (`user:pass@host`) ;
 *   - une résolution DNS dont **aucune** adresse n'est privée, loopback,
 *     link-local, CGNAT, multicast ou réservée ;
 *   - les redirections suivies manuellement (3 max), chacune revalidée ;
 *   - une taille maximale et un délai.
 *
 * Limite connue : la résolution DNS est faite avant `fetch`, donc un DNS
 * rebinding entre les deux appels reste théoriquement possible. Le risque est
 * accepté (application mono-utilisateur, cible interne sans secret exposé) et
 * documenté dans `SECURITY-AUDIT.md`.
 */

export const MAX_REMOTE_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 15_000;
const USER_AGENT = "Mozilla/5.0 (compatible; MyCellar/1.0)";
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const INTERNAL_HOSTNAMES = /(^|\.)(localhost|local|internal|home\.arpa)$/i;

export type DnsLookup = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultLookup: DnsLookup = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

export class RemoteImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RemoteImageError";
  }
}

/**
 * Plages non routables publiquement : loopback, réseaux privés, link-local
 * (dont 169.254.169.254 des métadonnées cloud), CGNAT, multicast et réservés.
 */
const BLOCKED_ADDRESSES = new BlockList();
const BLOCKED_IPV4_SUBNETS: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];
const BLOCKED_IPV6_SUBNETS: Array<[string, number]> = [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96], // NAT64
  ["2001:db8::", 32],
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
];

// `BlockList` convertit toute IPv4 en IPv4-mapped IPv6 avant comparaison :
// inutile (et nuisible) d'ajouter `::ffff:0:0/96`, qui bloquerait alors toutes
// les IPv4. Une IPv4-mapped (`::ffff:127.0.0.1`) est bien filtrée par la règle
// IPv4 correspondante.

for (const [network, prefix] of BLOCKED_IPV4_SUBNETS) {
  BLOCKED_ADDRESSES.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of BLOCKED_IPV6_SUBNETS) {
  BLOCKED_ADDRESSES.addSubnet(network, prefix, "ipv6");
}

/** Indique si une adresse IP ne doit jamais être contactée par le serveur. */
export function isBlockedIpAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return BLOCKED_ADDRESSES.check(address, "ipv4");
  if (family !== 6) return true;
  return BLOCKED_ADDRESSES.check(address, "ipv6");
}

function normalizeHostname(hostname: string): string {
  return hostname.replace(/^\[/, "").replace(/\]$/, "").toLowerCase();
}

/** Valide le schéma et la forme de l'URL, sans résolution DNS. */
export function parseRemoteImageUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new RemoteImageError("URL d'image invalide");
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new RemoteImageError(`Protocole non autorisé pour une image distante : ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new RemoteImageError("URL d'image avec identifiants non autorisée");
  }
  return url;
}

/**
 * Valide l'URL puis vérifie que l'hôte (ou toutes ses adresses DNS) est
 * public. Lève une `RemoteImageError` sinon.
 */
export async function assertPublicImageUrl(
  rawUrl: string,
  lookup: DnsLookup = defaultLookup,
): Promise<URL> {
  const url = parseRemoteImageUrl(rawUrl);
  const hostname = normalizeHostname(url.hostname);

  if (!hostname) {
    throw new RemoteImageError("URL d'image sans hôte");
  }
  if (INTERNAL_HOSTNAMES.test(hostname)) {
    throw new RemoteImageError(`Hôte interne refusé : ${hostname}`);
  }

  if (isIP(hostname)) {
    if (isBlockedIpAddress(hostname)) {
      throw new RemoteImageError(`Adresse interne refusée : ${hostname}`);
    }
    return url;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(hostname);
  } catch {
    throw new RemoteImageError(`Nom d'hôte introuvable : ${hostname}`);
  }

  if (addresses.length === 0) {
    throw new RemoteImageError(`Nom d'hôte introuvable : ${hostname}`);
  }
  for (const { address } of addresses) {
    if (isBlockedIpAddress(address)) {
      throw new RemoteImageError(`Hôte interne refusé : ${hostname}`);
    }
  }

  return url;
}

export interface RemoteImage {
  buffer: Buffer;
  contentType: string;
}

/**
 * Télécharge une image distante en appliquant le confinement SSRF.
 * Lève une `RemoteImageError` si l'URL, la réponse ou la taille sont refusées.
 */
export async function fetchRemoteImage(
  rawUrl: string,
  options: { lookup?: DnsLookup; maxBytes?: number; timeoutMs?: number } = {},
): Promise<RemoteImage> {
  const maxBytes = options.maxBytes ?? MAX_REMOTE_IMAGE_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const url = await assertPublicImageUrl(currentUrl, options.lookup);

    let res: Response;
    try {
      // URL validée juste avant par `assertPublicImageUrl` : schéma http(s)
      // uniquement, identifiants interdits, hôte résolu et toutes ses adresses
      // vérifiées publiques (loopback, RFC1918, link-local/métadonnées, CGNAT,
      // multicast, IPv6 locales refusées), redirections rejouées et
      // revalidées à chaque hop. L'analyse statique ne modélise pas ce
      // contrôle runtime : le fetch d'URL publiques arbitraires est le
      // comportement attendu du picker.
      // codeql[js/request-forgery] -- URL validée à l'exécution par `assertPublicImageUrl` (cf. SECURITY-AUDIT.md §6.1).
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { "User-Agent": USER_AGENT, Accept: "image/*" },
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new RemoteImageError(`Impossible de récupérer l'image : ${detail}`);
    }

    if (REDIRECT_STATUSES.has(res.status)) {
      const location = res.headers.get("location");
      if (!location) {
        throw new RemoteImageError("Redirection sans destination");
      }
      currentUrl = new URL(location, url).toString();
      continue;
    }

    if (!res.ok) {
      throw new RemoteImageError(`Impossible de récupérer l'image (${res.status})`);
    }

    const contentType = res.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (contentType && !contentType.startsWith("image/")) {
      throw new RemoteImageError(`Le contenu récupéré n'est pas une image (${contentType})`);
    }

    const declaredLength = Number(res.headers.get("content-length") ?? "");
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new RemoteImageError("Image trop volumineuse");
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength === 0) {
      throw new RemoteImageError("Image vide");
    }
    if (buffer.byteLength > maxBytes) {
      throw new RemoteImageError("Image trop volumineuse");
    }

    return { buffer, contentType: contentType || "image/jpeg" };
  }

  throw new RemoteImageError("Trop de redirections");
}
