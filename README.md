# liut.me

Site vitrine statique, léger et prêt au déploiement sur Cloudflare Pages.

## Stack

- HTML statique avec classes Tailwind
- Tailwind CSS v3 compilé (~24 KB minifié)
- JavaScript vanilla (~8 KB)
- Fonts auto-hébergées (IBM Plex Sans, Plus Jakarta Sans, JetBrains Mono)
- Aucun framework client

## Structure

```
index.html              ← page principale (Home)
comment-ca-se-passe/    ← page dédiée au rendez-vous de 45 minutes
script.js               ← menu mobile, navbar au scroll, compteurs, micro-motion, scrollspy
dist/styles.css         ← CSS compilé (output Tailwind)
_headers                ← cache et headers Cloudflare Pages
src/input.css           ← CSS source (directives Tailwind + custom)
tailwind.config.js      ← config Tailwind (fonts, safelist)
assets/books/           ← couvertures des livres + ebook
logo-liut.webp          ← favicon / logo
profile-avatar-2027.jpg ← photo de profil
og-image.jpg            ← image de partage Open Graph (1200 × 630)
robots.txt              ← règles SEO
sitemap.xml             ← sitemap
sources/                ← fichiers source de référence
```

## Dev local

```
npm install
npm run dev          # watch mode : recompile le CSS à chaque modif
# Dans un autre terminal :
python3 -m http.server 4173
```

Puis ouvrir http://localhost:4173.

## Build production

```
npm run build
```

Génère `dist/styles.css` minifié et prépare `_site/` pour Cloudflare Pages.

> Le build génère automatiquement des noms de fichiers CSS/JS avec empreinte SHA-256 et les référence dans les pages publiées. Le cache immutable de Cloudflare reste sûr sans ajuster manuellement les versions. Il prépare aussi un EPUB téléchargeable directement à partir des fragments versionnés ; en mode dev, le lien Notion reste disponible.

## Déploiement Cloudflare Pages

| Paramètre | Valeur |
| --- | --- |
| Framework preset | `None` |
| Build command | `npm run build` |
| Build output directory | `_site` |

### Étapes

1. Connecter le dépôt GitHub `fabriceliut/liut.me`
2. Créer un projet Cloudflare Pages avec les paramètres ci-dessus
3. Associer le domaine `liut.me`
4. HTTPS est activé automatiquement par Cloudflare

## À faire / noter

- Les images de profil source sont conservées dans `sources/`
- La QA utilise Playwright ; elle détecte automatiquement Chromium système si disponible, sinon installer un navigateur Playwright. `npm run qa` exécute la suite existante et les tests de finition ; `QA_OFFLINE_FAVICONS=1 npm run qa` isole les favicons tiers quand le réseau de test ne permet pas de joindre Google.
