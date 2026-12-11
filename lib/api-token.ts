import { createHash, randomBytes } from "crypto";

export function generateApiToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Empreinte d'un token d'API.
 *
 * Le token est généré par `generateApiToken` : 32 octets aléatoires
 * cryptographiquement sûrs (256 bits), encodés en hexadécimal. Il ne s'agit
 * pas d'un mot de passe choisi par un humain : il n'existe ni dictionnaire ni
 * attaque par force brute réaliste sur un espace de 2^256. Un simple SHA-256
 * est donc approprié (et rapide à vérifier à chaque requête) — il évite de
 * stocker le token en clair en base. Utiliser Argon2/bcrypt n'apporterait
 * aucune sécurité supplémentaire ici.
 *
 * `js/insufficient-password-hash` (CWE-916) est donc un faux positif : la
 * règle se déclenche sur les noms `generateApiToken`/`apiToken`. Ne pas
 * remplacer par un KDF lent sans revoir ce raisonnement.
 */
export function hashApiToken(token: string): string {
  // codeql[js/insufficient-password-hash] -- SHA-256 d'un token aléatoire de 256 bits, pas d'un mot de passe humain (cf. SECURITY-AUDIT.md §6.4).
  return createHash("sha256").update(token).digest("hex");
}
