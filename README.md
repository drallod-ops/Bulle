# Bulle

Application à deux : Le Sofa, Instants, À deux (jeux et scores), Envies, Prière.
React + Vite + TypeScript.

## Deux versions

| | Vraie Bulle | Version de test |
|---|---|---|
| Adresse | https://serveur-maison.tail050d9f.ts.net/bulle/ (Tailscale) | GitHub Pages |
| Données | serveur maison (`server/`) | Google Sheets + Drive (Apps Script) |
| Mise à jour | branche **prod** (vérifiée toutes les 5 min) | branche **main** (à chaque push) |

Mettre en prod = amener `main` sur `prod`, une fois la version de test vérifiée.

Le dossier `server/` remplace l'Apps Script sur le serveur maison : même API (`ping`, `bootstrap`, `batch`, `uploadPhoto`…), données dans `db.json`, photos sur disque. Les parties et les scores ne sont plus enregistrés.

Installation : voir [INSTALL.md](./INSTALL.md).

## Fonctionnement

- **Copie locale + synchro** : l'app affiche tout de suite la dernière copie connue, puis se met à jour depuis le Sheets (au démarrage, au retour sur l'app et toutes les 2 minutes). Chaque modification s'affiche immédiatement et part en arrière-plan ; sans réseau, elle attend et repart toute seule. L'indicateur en haut à droite montre ce qui est en attente.
- **Accès** : un code secret commun, demandé une fois par téléphone, puis « Qui utilise ce téléphone ? ».
- **Partagé entre vous deux** : thème, couleurs, date « ensemble depuis », prénoms.
- **Photos** : rangées dans `Bulle/Photos` sur Drive, en lien non listé.

## Structure

```
apps-script/Code.gs    API Google Apps Script (à coller dans script.google.com)
content/               Banques de questions et de mots des jeux (une ligne = une entrée)
public/                Icônes, manifest et service worker (PWA)
src/
├── App.tsx            Navigation, synchro, création d'instant
├── components/        UI, écran de connexion, indicateur de synchro
├── pages/             Le Sofa, Instants, À deux, Envies, Prière
├── stores/            Zustand
├── services/
│   ├── api.ts         Client générique : copie locale, file d'attente, appels
│   ├── db.ts          Fonctions métier par table
│   └── settings.ts    Réglages partagés et prénoms
└── styles/ui.css      Classes communes basées sur les variables du thème
```

## Modifier le contenu des jeux

Éditer les fichiers de `content/` puis pousser sur GitHub : le site se redéploie tout seul.

- `tupreferes.txt` : une ligne = `option A | option B`.
- `chronomots.txt` : une ligne = un mot ; `# Catégorie` commence une nouvelle catégorie.
- `versets.txt` : une ligne = `référence | texte | mot caché | 3 mots leurres | 3 références leurres` (Louis Segond 1910). Le mot doit apparaître une seule fois dans le texte, et les leurres doivent être crédibles.
- `jepense.txt` : idées pour « Je pense à… », une par ligne ; `# Catégorie` commence une nouvelle catégorie.
- `questions.txt` : `## Thème` commence un thème, puis une question par ligne.

La question du jour et le défi de la semaine sont rangés dans l'onglet `settings` du Sheets (lignes `qdj:…` et `defi:…`).
