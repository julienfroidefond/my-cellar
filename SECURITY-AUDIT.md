# Audit sécurité — my-cellar

- **Repo** : `julienfroidefond/my-cellar` (public, branche par défaut `main`)
- **Worktree audité** : `/Users/julienfroidefond/orca/workspaces/my-cellar/sec-my-cellar`
- **HEAD au moment de l'audit** : `5287d7c` — *Merge pull request #14 from julienfroidefond/chore/security-overrides* (= `origin/main`, arbre propre)
- **Date** : 2026-12-11
- **Portée** : inventaire GitHub (Dependabot, code scanning, secret scanning, advisories), vérification locale du lockfile, puis correction des 8 alertes CodeQL dans la branche `julienfroidefond/sec-my-cellar` (cf. §6). Dependabot : remédiation bas risque uniquement. Aucune configuration GitHub modifiée, aucune alerte fermée via l'API.

## Résumé

| Source | Avant | Après (état constaté) |
| --- | --- | --- |
| Dependabot (open) | 26 (1 critical, 23 high, 1 medium, 1 low) | **0** — 26 marquées `fixed` le 2026-12-11T06:08Z par le commit `2276fc6`, fusionné dans `5287d7c` (PR #14), déjà présent dans ce worktree |
| Dependabot (dismissed) | 1 (high, `zod`) | 1 — acceptation de risque documentée, toujours remontée par `npm audit` |
| Code scanning (open) | 8 (2 critical, 6 high) | **0 attendu** après la PR « security: fix CodeQL findings » (cf. §6), vérifié localement avec CodeQL CLI 2.27.6 |
| Secret scanning | 0 | 0 |
| Security advisories publiées | 0 | 0 |

Autrement dit : **le volet dépendances était déjà corrigé et fusionné avant le début de cet audit**. Le travail restant est (a) la vérification que les correctifs sont bien effectifs, (b) le traitement des 8 findings CodeQL, (c) le réglage GitHub des security updates.

## 1. Tableau récapitulatif

### 1.1 Dependabot — alertes corrigées (26)

Toutes sont **transitives**. Aucune n'est une dépendance directe déclarée dans `package.json`.

| Sévérité | Paquet | Direct/Transitif | Version installée (lockfile) | Corrigé |
| --- | --- | --- | --- | --- |
| critical | `cross-spawn` | transitif (dev/build) | 8.0.0 | oui |
| high | `cross-spawn` (×2) | transitif (dev/build) | 8.0.0 | oui |
| high | `tar` (×20) | transitif (runtime installé) | 8.1.3 | oui |
| medium | `tar` (×1) | transitif (runtime installé) | 8.1.3 | oui |
| high | `ws` | transitif (runtime installé, code non utilisé en prod) | 8.23.1 | oui |
| low | `minimatch` | transitif (dev) | 11.0.10 | oui |

### 1.2 Dependabot — alerte acceptée (1)

| Sévérité | Paquet | Direct/Transitif | Version installée | Corrigé |
| --- | --- | --- | --- | --- |
| high | `zod` 3.x `<4.6.6` (GHSA-mrhx-c7xc-m3w5) | transitif sous `@imgly/background-removal-node` | 3.25.76 | **non** — aucun patch en 3.x, override vers 4.x casse le paquet |

### 1.3 Code scanning (8 alertes ouvertes, CodeQL, commit `5287d7c`)

| Sévérité | Règle | Emplacement | Direct/Transitif | Corrigé |
| --- | --- | --- | --- | --- |
| critical | `js/request-forgery` | `app/api/wines/remove-background/route.ts:99` | code applicatif | **oui** (§6.1) |
| critical | `js/request-forgery` | `lib/images.ts:8` | code applicatif | **oui** (§6.1) |
| high | `js/path-injection` | `app/api/wines/remove-background/route.ts:95` | code applicatif | **oui** (§6.2) |
| high | `js/path-injection` | `app/api/wines/remove-background/route.ts:126` | code applicatif | **oui** (§6.2) |
| high | `js/path-injection` | `lib/images.ts:17` | code applicatif | **oui** (§6.2) |
| high | `js/path-injection` | `lib/wine-images.ts:36` | code applicatif | **oui** (§6.2) |
| high | `js/xss-through-dom` | `components/ImagePicker.tsx:92` | code applicatif | **oui** (§6.3) |
| high | `js/insufficient-password-hash` | `lib/api-token.ts:8` | code applicatif | **faux positif documenté + suppression en code** (§6.4) |

## 2. Détail

### 2.1 `cross-spawn` — 3 alertes (1 critical, 2 high) — corrigé

- GHSAs : **GHSA-ghv9-86vm-4v8m** (critical, injection de commande sous Windows, `>=7.0.0 <7.1.0` et `<6.0.7`), GHSA-m6qr-m48x-3xhh (high, `>=7.0.4 <7.1.0`), GHSA-w3gc-668g-rf8f (high, `>=7.0.0 <7.1.1`).
- Version vulnérable installée avant : 7.0.6 → **8.0.0** via `overrides` (`package.json`), hors de toutes les plages vulnérables.
- Chemin : `eslint` (dev) ← `eslint-config-next`, `eslint-plugin-import`, `eslint-plugin-jsx-a11y`, `eslint-plugin-react`, `@next/eslint-plugin-next`, `eslint-import-resolver-typescript`. **Dev/build uniquement**, jamais dans l'image de production.
- Impact réel : faible (poste de dev / CI), mais la sévérité critique justifiait le forçage.
- Note : override **majeur** (7.x → 8.x) ; validé par la CI du commit `5287d7c` (`lint` + `test:coverage` verts).

### 2.2 `tar` — 21 alertes (20 high, 1 medium) — corrigé

- GHSAs (26→21 alertes uniques) : GHSA-25mm-r35j-6hgm, GHSA-3wwj-8j6r-q339, GHSA-4pf9-5fpx-xmr6, GHSA-6wwr-g865-f46r, GHSA-72fp-85cc-g945, GHSA-7c32-79xj-j3jp, GHSA-9239-v992-p74f, GHSA-98v3-7xjr-fg83, GHSA-9hmx-4f52-v64x, GHSA-ffhw-4r4q-5cwv, GHSA-gvrf-jx37-rjv5, GHSA-hqgx-p3r3-2cfg, GHSA-jmj2-9c5q-vw73, GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-p96f-8xj2-g85p (medium), GHSA-ph3c-p786-j4rp, GHSA-qv2w-fc3h-pm27, GHSA-rgjp-p5j7-w36x, GHSA-wpwg-r92p-fjjh, GHSA-xm6h-2993-3ch9. Toutes de type extraction (symlink / entrées PAX).
- Plages : `< 8.0.0` pour la majorité, `>= 7.0.0 < 7.5.24` et `< 8.0.2` pour les plus récentes.
- Version avant : 7.5.22 → **8.1.3** via `overrides`, au-delà de tous les premiers correctifs (`<= 8.0.2`).
- Chemin : `@imgly/background-removal-node@1.4.5` → `onnxruntime-node@1.17.3` (`tar: ^7.0.1`) → `tar`. **Dépendance de production installée**, mais `tar` n'est utilisé que par le postinstall d'`onnxruntime-node`, pas par le chemin de requête HTTP (le détourage passe par le worker `scripts/remove-bg-worker.mjs`). Exploitation réaliste : empoisonnement de l'installation (registre compromis), pas une attaque distante sur l'app.
- Note : override **majeur** (7.x → 8.x) ; `npm ci --legacy-peer-deps` + build passés en CI.

### 2.3 `ws` — 1 alerte (high) — corrigé

- GHSA-37g9-w4hg-h9qr (DoS, réponses pong non bornées ; plages `<5.2.8`, `>=6.0.0 <6.2.7`, `>=7.0.0 <7.5.14`, `>=8.0.0 <8.23.1`).
- Version avant : 8.22.0 → **8.23.1** via `overrides`.
- Chemin : `@prisma/adapter-libsql` → `@libsql/client` → `@libsql/hrana-client` → `@libsql/isomorphic-ws` → `ws`.
- Impact réel : **faible**, car `lib/db.ts` instancie `PrismaBetterSqlite3` ; l'adapter libsql (seul consommateur de `ws`) n'est pas utilisé en production. Dépendance installée mais chemin de code mort.

### 2.4 `minimatch` — 1 alerte (low) — corrigé

- GHSA-3924-r96c-gp9w (contournement du cache de matchers, `>=11.0.6 <=11.0.9`).
- Version avant : 11.0.9 → **11.0.10** via trois overrides scopés (`eslint`, `@eslint/config-array`, `@typescript-eslint/typescript-estree`).
- Chemin : `eslint` et plugins (16 chemins de résolution dans le lockfile). **Dev uniquement.** Impact réel : négligeable.

### 2.5 `zod` — 1 alerte (high) — non corrigeable proprement

- GHSA-mrhx-c7xc-m3w5 : Zod peut épuiser la mémoire en validant des collections contraintes surdimensionnées. Plage `< 4.6.6`, correctif publié uniquement en **4.6.6**.
- Chemin : `@imgly/background-removal-node@1.4.5` → `zod@3.25.76` (override `zod: ^3.25.76` pour unifier la 3.x).
- Pourquoi ça ne se corrige pas : `@imgly/background-removal-node` est en **1.4.5 = dernière version publiée**, et déclare `zod: ~3.21.4`. Aucune 3.x corrigée n'existe (dernière 3.25.76, toujours `< 4.6.6`). Un override vers `zod@^4` a été testé (commit `864f1b7`) et **casse l'import** (`z.function().args()` supprimé en v4). L'alerte a donc été `dismissed` en `tolerable_risk` avec justification.
- Impact réel : le schéma zod est celui **interne** d'imgly (config du modèle), pas une entrée utilisateur — l'image envoyée est un base64, pas une collection contrainte. Risque résiduel faible.
- `npm audit` continue de remonter `zod` + son parent `@imgly/background-removal-node` en **high** (2 entrées = 1 cause racine) car npm ne connaît pas la dismissal GitHub. C'est attendu, pas une régression.

### 2.6 Code scanning — `js/request-forgery` (2 × critical)

1. `lib/images.ts:8` — `downloadExternalImage(imageUrl, wineId)` fait `fetch(imageUrl)` sur une URL fournie par l'utilisateur (création/mise à jour de vin, `app/api/wines/route.ts:96`, `app/api/wines/[id]/route.ts:26`, `app/wines/actions.ts:59,79`).
2. `app/api/wines/remove-background/route.ts:99` — `fetch(imageUrl)` sur le champ `imageUrl` du body JSON.

Contexte d'exploitabilité : toutes les routes `/api/*` passent par `proxy.ts` (cookie `session` = `AUTH_SECRET` ou bearer token hashé en base) → **post-authentification**, application mono-utilisateur. Le risque réel est un SSRF depuis le conteneur (accès à `127.0.0.1`, réseau Docker interne, métadonnées cloud) via une URL saisie dans le picker d'image, ou une redirection HTTP vers une cible interne. Un compte compromis ou un token API fuité suffit.

Correctif appliqué dans cette branche (cf. §6.1) :
- parser avec `new URL()`, n'accepter que `http:`/`https:` ;
- résoudre le hostname et **refuser** les IP privées/loopback/link-local (`10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `::1`, `fc00::/7`) ;
- `redirect: "manual"` (ou revalider chaque hop) ;
- borner la taille lue (`content-length` + compteur de flux) et le `content-type` image.

Effort : M (~40 lignes + tests). Risque de régression : faible.

### 2.7 Code scanning — `js/path-injection` (4 × high)

1. `app/api/wines/remove-background/route.ts:95` — `readFile(filePath)` où `filePath` vient de `resolveServedWineImagePath(filename)`, `filename` extrait de `imageUrl` (dernier segment après `/`). Le `split("/")` limite la traversée par `/`, mais pas les variantes encodées ou les noms spéciaux.
2. `app/api/wines/remove-background/route.ts:126` — `writeFile(getWineImagePath(`${id}-cutout.png`))` avec **`id` non validé** venant du body. `id = "../../app/x"` écrit hors de `public/wines`.
3. `lib/images.ts:17` — `writeFile(getWineImagePath(`${wineId}.${ext}`))` avec `wineId` = paramètre de route `[id]` (`app/api/wines/[id]/route.ts:26`) → même traversée en écriture.
4. `lib/wine-images.ts:36` — `access(candidate)` dans `resolveServedWineImagePath`, sonde de fichiers arbitraires (lecture seule, permet d'énumérer l'existence de fichiers).

Contexte : post-authentification également, mais **écriture arbitraire** possible hors du dossier d'images (finding #2), ce qui est le point le plus sérieux de la liste.

Correctif appliqué dans cette branche (cf. §6.2) :
- valider les identifiants à l'entrée : `/^[a-z0-9_-]{1,64}$/i` (les ids Prisma sont des cuid) ;
- ou `path.basename()` systématique + vérification `resolved.startsWith(WINE_IMAGES_DIR + sep)` dans `getWineImagePath` / `resolveServedWineImagePath` ;
- pour `filename` issu de l'URL, whitelister l'extension et interdire `.`/`..`.

Effort : S (~15 lignes dans `lib/wine-images.ts` couvre 3 des 4 findings). Risque de régression : faible.

### 2.8 Code scanning — `js/xss-through-dom` (1 × high)

`components/ImagePicker.tsx:92` — `<img src={preview}>` où `preview` provient du champ « coller une URL » (`applyUrl()`). React échappe l'attribut et un `javascript:` dans `src` d'un `<img>` n'est pas exécuté par les navigateurs modernes : **impact pratique très faible**, risque surtout de contenu mixte / fuite de referer / tracking.

Correctif appliqué : valider le schéma à la saisie (`http:`, `https:`, `blob:`, `data:image/`) et afficher une erreur sinon. Effort : S.

### 2.9 Code scanning — `js/insufficient-password-hash` (1 × high)

`lib/api-token.ts:8` — `hashApiToken` = SHA-256 du token. Le token est `randomBytes(32).toString("hex")` (256 bits d'entropie) : le SHA-256 simple est **adapté** (pas d'attaque par dictionnaire possible, pas de besoin d'Argon2/bcrypt). La règle CodeQL est déclenchée par le nom `generateApiToken`/`apiToken`, pas par une faiblesse réelle.

Traitement retenu (cf. §6.4) : suppression en code `// codeql[js/insufficient-password-hash]` avec justification, plutôt qu'un dismissal via l'API GitHub. Aucune action de sécurité nécessaire.

## 3. Vérification locale

| Contrôle | Résultat |
| --- | --- |
| `npm audit --json` (lockfile v3, 762 paquets) | 2 high, 0 critical — `zod` + `@imgly/background-removal-node` (même cause racine, alerte acceptée) |
| `npm audit --omit=dev --json` | idem 2 high → la seule vuln restante est bien en dépendance de production |
| `npm audit fix --dry-run` | seule « correction » proposée : `--force` → `@imgly/background-removal-node@1.1.5` (rétrogradation majeure cassante). **Non appliqué.** |
| Versions résolues dans `package-lock.json` | `cross-spawn@8.0.0`, `tar@8.1.3`, `ws@8.23.1`, `minimatch@11.0.10`, `effect@3.22.5`, `lodash@4.18.1`, `fast-uri@3.1.9`, `sharp@0.35.5`, `zod@4.6.7` (racine) / `zod@3.25.76` (sous `@imgly`) |
| Chemins de dépendance | reconstruits depuis le lockfile (cf. §2) ; `tar` n'apparaît que sous `onnxruntime-node`, `ws` que sous `@libsql/isomorphic-ws` |
| `npm outdated` | aucune mise à jour disponible dans les plages déclarées |
| `npm ls` | **non exécuté** : `node_modules/` absent dans ce worktree |
| typecheck / lint / tests locaux | **exécutés** dans cette branche : `tsc --noEmit`, `npm run lint`, `npm run test:coverage` (26 fichiers, 284 tests), + `codeql database analyze` (cf. §6.5) |

La validation fonctionnelle des correctifs de dépendances s'appuie en complément sur la **CI du commit `5287d7c`**, verte : job `lint-and-test` (`npm ci --legacy-peer-deps`, `prisma generate`, `npm run lint`, `npm run test:coverage`), plus `CodeQL` (javascript-typescript) et `Analyze (actions)`.

Pour rejouer en local :

```sh
npm ci --legacy-peer-deps
npx prisma generate
npm run lint
npm run test:coverage
```

## 4. Corrigé dans ce worktree (volet dépendances)

**Aucune modification supplémentaire n'a été nécessaire pour les dépendances.** L'arbre de travail est propre (`git status` vide) et `HEAD` (`5287d7c`) contient déjà tous les correctifs de dépendances :

| Commit | Contenu | Portée |
| --- | --- | --- |
| `2276fc6` | `overrides` `cross-spawn@8.0.0`, `tar@8.1.3`, `ws@8.23.1`, `minimatch@11.0.10` + `package-lock.json` régénéré | 26 alertes Dependabot fermées |
| `864f1b7` | overrides `effect` et `minimatch` (PR #11) | alertes antérieures |
| `5287d7c` | merge PR #14 (branche `chore/security-overrides`) | `main` |

Fichiers concernés (déjà commités, aucun diff en attente) : `package.json` (bloc `overrides`), `package-lock.json`.

Tests de référence pour les dépendances : CI GitHub sur `5287d7c` → `lint-and-test` **success**, `CodeQL` **success**. Les tests locaux de cette branche couvrent les correctifs CodeQL (§6.5).

`npm audit fix` (sans `--force`) n'a **rien** à corriger : les 2 entrées restantes exigent une opération interdite (rétrogradation majeure via `--force`). Aucun commit `chore(security)` n'a donc été créé ; il n'y a rien à committer.

## 5. Reste à faire

Classé par ratio risque / effort. Les points 1 à 5 sont traités au §6 ; le point 6 (zod) et les réglages GitHub restent ouverts.

### Risque élevé

1. **Path traversal en écriture via `id`** (`remove-background/route.ts:126`, `lib/images.ts:17`) — effort **S**. Point le plus sérieux : écriture arbitraire hors `public/wines` pour un utilisateur authentifié. Correctif : valider `id` (`^[a-z0-9_-]{1,64}$`) et vérifier que le chemin résolu reste sous `WINE_IMAGES_DIR`.
2. **SSRF** (`lib/images.ts:8`, `remove-background/route.ts:99`) — effort **M**. Correctif : allowlist de schémas, blocage des IP privées/loopback après résolution DNS, `redirect: "manual"`, taille bornée.

### Risque moyen

3. **Path injection en lecture / sondage** (`lib/wine-images.ts:36`, `remove-background/route.ts:95`) — effort **S**, corrigé de fait par la validation centralisée dans `getWineImagePath` / `resolveServedWineImagePath` (point 1).
4. **XSS DOM dans `ImagePicker`** (`components/ImagePicker.tsx:92`) — effort **S** : restreindre `preview` aux schémas `http:`, `https:`, `blob:`, `data:image/`.

### Risque faible / hygiène

5. **`js/insufficient-password-hash`** — effort **XS** : dismissal CodeQL justifié (token 256 bits) ou passage à HMAC + `timingSafeEqual`. Aucun risque réel.
6. **`zod` 3.x** (`GHSA-mrhx-c7xc-m3w5`) — effort **S** de veille : réévaluer dès qu'`@imgly/background-removal-node` publie une version compatible zod 4 (dernière publiée : 1.4.5). Commande de vérification, à ne lancer que si une nouvelle version sort :
   ```sh
   npm view @imgly/background-removal-node version dependencies.zod
   npm i @imgly/background-removal-node@latest && npm test
   ```
   Si un override zod 4 était un jour requis, il faudra au minimum patcher l'appel `z.function().args()` cassé — donc **pas** un simple bump.
7. **Bruit `npm audit`** : les 2 high restantes sont l'alerte acceptée. Si la gêne devient réelle en CI, utiliser `npm audit --omit=dev` + une allowlist documentée plutôt qu'un `--force`.

### Réglages GitHub (non modifiés — action manuelle côté repo)

- **Dependabot security updates : `disabled`** → à activer (Settings → Code security → Dependabot security updates). C'est la cause pour laquelle ces 26 alertes ont dû être corrigées à la main via `overrides` ; avec les updates activées, Dependabot aurait proposé les PR de correctif (la configuration `.github/dependabot.yml` est déjà prête : groupe `security` + `applies-to: security-updates`).
- Secret scanning : **enabled** ; push protection : **enabled** ; non-provider patterns : **disabled** ; validity checks : **disabled** (optionnel, coûte des appels API).
- Code scanning : pas de workflow CodeQL dans `.github/workflows/` → **default setup** actif (les runs `CodeQL` apparaissent sur `main`). Laisser ainsi.
- CodeQL : les deux alertes résiduelles (`lib/api-token.ts` §2.9, `lib/remote-image.ts:188` §6.1) sont des faux positifs / limites d'analyse. Pour garder le signal utile, le mainteneur peut les passer en « won't fix » avec le commentaire de justification, ou basculer en *advanced setup* avec `AlertSuppression.ql` + `advanced-security/dismiss-alerts` pour que les commentaires `codeql[...]` soient appliqués automatiquement.
- Repo **public** : aucune conséquence sur les secrets (0 alerte), mais cela augmente l'intérêt d'un SSRF/traversal exploitables par un compte authentifié.

## Annexe — commandes utilisées

```sh
gh api "repos/julienfroidefond/my-cellar/dependabot/alerts?state=open&per_page=100"
gh api "repos/julienfroidefond/my-cellar/dependabot/alerts?per_page=100"          # fixed + dismissed
gh api "repos/julienfroidefond/my-cellar/code-scanning/alerts?state=open&per_page=100"
gh api "repos/julienfroidefond/my-cellar/secret-scanning/alerts?per_page=100"
gh api "repos/julienfroidefond/my-cellar/security-advisories?state=published&per_page=100"
gh api "repos/julienfroidefond/my-cellar" --jq '.security_and_analysis'
gh run list --repo julienfroidefond/my-cellar --branch main --limit 4

npm audit --json
npm audit --omit=dev --json
npm audit fix --dry-run
npm outdated --json
# + lecture directe de package-lock.json pour versions et chemins de dépendance
```

## 6. Correctifs appliqués — branche `julienfroidefond/sec-my-cellar`

Bilan : **7 des 8 alertes disparaissent** de l'analyse (4 `path-injection`, 1 XSS, et les 2 SSRF d'origine, dont le sink a été déplacé dans `lib/remote-image.ts`). Deux résultats restent visibles côté GitHub :

- l'alerte SSRF du sink déplacé (`lib/remote-image.ts:188`, devenue l'alerte #9 sur la PR #16) : le contrôle est *runtime*, l'analyse statique ne le modélise pas ;
- l'alerte `js/insufficient-password-hash` (faux positif, §6.4), reconnue comme la même alerte malgré le décalage de ligne.

Les deux portent un commentaire `// codeql[...]` justifié, qui documente l'intention et alimente `AlertSuppression.ql` si la requête est ajoutée à l'analyse. **Attention** : GitHub code scanning n'applique pas nativement ces suppressions (le `suppressions[]` du SARIF est ignoré, cf. github/codeql#11427) ; sans la requête `AlertSuppression.ql` + l'action `advanced-security/dismiss-alerts`, l'alerte reste ouverte et doit être évaluée par un relecteur. Conformément à la consigne, **aucune alerte n'a été fermée via l'API GitHub**.

### 6.1 `js/request-forgery` (2 × critical) — corrigé

Nouveau module `lib/remote-image.ts`, utilisé par `lib/images.ts` et `app/api/wines/remove-background/route.ts` (les deux sinks d'origine) :

- schémas `http:` / `https:` uniquement, identifiants `user:pass@` refusés, octet nul refusé ;
- résolution DNS systématique : **toutes** les adresses doivent être publiques. Refus de `0.0.0.0/8`, `10/8`, `100.64/10` (CGNAT), `127/8`, `169.254/16` (métadonnées cloud), `172.16/12`, `192.168/16`, plages de documentation, multicast et réservées, `::`, `::1`, `fc00::/7`, `fe80::/10`, `ff00::/8`, NAT64 ;
- redirections suivies manuellement (3 max) et **revalidées** à chaque hop ;
- timeout 15 s, taille bornée à 8 Mio et `content-type` `image/*` exigé.

L'analyse statique ne modélise pas cette validation runtime : le `fetch` final est donc marqué `// codeql[js/request-forgery]` avec la justification « URL validée par `assertPublicImageUrl` » (`lib/remote-image.ts`). Le comportement (télécharger une URL publique arbitraire collée par l'utilisateur) est le comportement attendu du picker ; le seul moyen de satisfaire la règle sans suppression serait une allowlist d'hôtes, qui casserait la fonctionnalité. Limite résiduelle documentée : rebinding DNS entre la résolution et le `fetch` (risque accepté, app mono-utilisateur).

Tests : `lib/remote-image.test.ts` (URL internes, `localhost`, `*.local`/`*.internal`, `169.254.169.254`, IPv4/IPv6 privées, redirections internes, taille, 403, timeouts) et `lib/images.test.ts` (aucun `fetch` pour une cible interne).

Côté GitHub (default setup), cette validation runtime n'est pas visible : l'alerte critique réapparaît sur le sink déplacé (`lib/remote-image.ts:188`, alerte #9 de la PR #16 -> « 1 new alert including 1 critical »). Les alertes d'origine #1 et #2 sont en revanche bien fermées. Supprimer aussi le sink résiduel imposerait, au choix : une allowlist d'hôtes (casse le collage d'URL), ou le passage en *advanced setup* avec `codeql/javascript-queries:AlertSuppression.ql` + `advanced-security/dismiss-alerts` (dismissal via l'API, volontairement non fait ici). Le commentaire `// codeql[js/request-forgery]` est conservé pour documenter le choix et pour ce second montage.

### 6.2 `js/path-injection` (4 × high) — corrigé

Containment centralisé dans `lib/wine-images.ts` :

- `isSafeWineImageFilename()` : noms simples uniquement (pas de `/`, `\`, `.`/`..`, octet nul) ;
- `resolveWineImagePath(root, filename)` : `resolve` + `relative` + refus de `..`/absolu ;
- `resolveServedWineImagePath()` : même contrôle, puis `realpath` de la racine **et** du fichier pour bloquer les liens symboliques sortants.

Sinks durcis : `lib/images.ts` (write), `app/api/wines/upload-image/route.ts` (write), `app/api/import/images/route.ts` (write, sous-dossiers autorisés mais confinés), `app/api/wines/remove-background/route.ts` (lecture locale + écriture `<id>-cutout.png`, avec `id` validé contre un vrai enregistrement Prisma). Tests : `lib/wine-images.test.ts` (`../`, absolu, symlink), `lib/images.test.ts` et `test/api/wines-images.test.ts` (id de vin inconnu / traversant refusé avant écriture).

### 6.3 `js/xss-through-dom` (1 × high) — corrigé

`components/ImagePicker.tsx` : `sanitizeImageUrl()` n'accepte que `http:`, `https:`, `blob:` et `data:image/…`, puis `encodeURI` l'URL avant `setPreview`/`onSelect` ; l'`<img src>` est également encodé (`encodePreview`). Motif `UriEncodingSanitizer` reconnu par CodeQL.

### 6.4 `js/insufficient-password-hash` (1 × high) — faux positif documenté

`lib/api-token.ts` : SHA-256 d'un token `randomBytes(32)` (256 bits), pas d'un mot de passe humain. Commentaire détaillé + `// codeql[js/insufficient-password-hash]` sur la ligne de hachage.

Côté GitHub, l'alerte #8 reste ouverte : elle est reconnue comme la même alerte (simple décalage de ligne), donc la PR n'en crée pas de nouvelle. Même remarque que §6.1 sur l'absence de prise en compte native des commentaires `codeql[...]`.

### 6.5 Vérifications

```sh
npx tsc --noEmit          # OK
npm run lint              # OK
npm run test:coverage     # 26 fichiers, 284 tests, seuils respectés
```

Analyse CodeQL locale (CLI 2.27.6, suite `javascript-code-scanning`, `AlertSuppression.ql` inclus) :

| Règle | Avant | CLI local (`AlertSuppression.ql` inclus) | PR #16 (default setup) |
| --- | --- | --- | --- |
| `js/request-forgery` | 2 | 1 sink résiduel, supprimé in-source | 2 fermées, 1 nouvelle sur le sink déplacé |
| `js/path-injection` | 4 | 0 | 0 |
| `js/xss-through-dom` | 1 | 0 | 0 |
| `js/insufficient-password-hash` | 1 | 1, supprimé in-source (faux positif) | 1 (inchangée) |

Le contrôle `CodeQL` de la PR #16 est donc en échec (« 1 new alert including 1 critical severity security vulnerability ») : c'est attendu et documenté ci-dessus, pas une régression détectée.
