# Bulle

Application à deux : Le Sofa, Instants (avec Histoire), À deux (jeux et scores), Envies, Prière.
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
- **Hors connexion** : l'app s'ouvre quoi qu'il arrive (au bout de 3 s sans réponse, elle prend sa copie). Un bandeau « Hors connexion » s'affiche et tout part à la prochaine connexion. Seul le texte est gardé sur le téléphone : les photos ne sont jamais copiées par l'app.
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

La question du jour et le défi de la semaine sont rangés dans l'onglet `settings` du Sheets (lignes `qdj:…` et `defi:…`). La question du jour peut changer tant que personne n'a répondu ; la ligne `qdj:<jour>` la fige ensuite.

## Banque de questions (« Sélectionne tes questions »)

Les questions à trier sont collées dans le jeu (À deux → Sélectionne tes questions → « + Ajouter des questions »), jamais dans le code, qui est public. Format : `## Légère` ou `## Profonde`, puis une question par ligne.

- À trier : `custom_questions`, thème `__tri:Légère` ou `__tri:Profonde`.
- Gardée par l'un de vous : thème `Légères` ou `Profondes`. Elle sort alors dans la question du jour et dans « À propos de toi ». À partir de 20 questions gardées, la question du jour ne pioche plus que dans vos questions.
- Écartée : ligne `tri:<id>:<prénom>` dans `settings` ; l'autre peut encore la garder.

Les défis de la semaine se trient de la même façon (onglet « Défis » du jeu) : à trier = `custom_defis` avec `status` à `tri` ; gardé = sans statut. À partir de 10 défis gardés, le défi de la semaine ne pioche plus que dans les vôtres.

## Brouillons

« Garder en brouillon » enregistre un instant visible seulement par son auteur (colonne `draft` des moments), sans notification. L'accueil rappelle les brouillons pas finis ; « Publier » le rend visible et prévient l'autre si c'est un récit. Le brouillon est filtré dans l'app : il part quand même dans la copie des données de l'autre téléphone, sans y être affiché. Version de test : recoller `apps-script/Code.gs` pour avoir la colonne.

## Histoire

Un récit est un instant avec un titre, des photos de l'album Immich « TS » (`immich_ids`, affichées en direct, jamais copiées) et la version de l'autre (`voices`). Le Sofa propose de raconter chaque journée d'au moins 6 photos (date de prise de vue) et rappelle les dates clés la veille (réglées dans « Vous deux »).

## Jouer à distance (serveur maison uniquement)

« Tu préfères » et « Nos souvenirs » se jouent sur un seul téléphone (on se le passe) ou à distance, chacun sur le sien. À distance : l'un lance la partie, l'autre reçoit une notification et un bandeau « Rejoindre » dans l'app. Sans réponse au bout de 5 minutes, la partie s'annule. Vous répondez en même temps ; les réponses se dévoilent quand les deux ont répondu. Dans « Tu préfères », chacun donne son choix et devine celui de l'autre (1 point par bonne devinette).

La partie est gardée en mémoire par le serveur (actions `liveStart`, `liveJoin`, `liveAnswer`, `liveNext`, `liveEnd`, `liveGet`) : un redémarrage l'efface. Sur la version de test, le choix « à distance » n'apparaît pas.

## Notifications (serveur maison uniquement)

Le serveur envoie lui-même les notifications (Web Push, sans dépendance) :

- journée d'au moins 6 photos dans l'album TS, pas encore racontée : vers 20 h ;
- date clé : la veille, vers 19 h ;
- l'autre a répondu à la question du jour, a raconté une journée ou a ajouté sa version : tout de suite.
- l'autre a ajouté une envie ou un sujet de prière : tout de suite, sans en dévoiler le contenu.
- l'autre t'invite à une partie à distance : tout de suite (et si personne ne rejoint, l'invité est prévenu de l'annulation).

Seul celui qui n'a pas encore écrit est prévenu. Sur la question du jour, « Relancer » envoie une notification à l'autre (une fois toutes les 3 heures au plus).

Lieux : Immich donne les villes en anglais ; le serveur retrouve le nom français grâce aux coordonnées GPS (OpenStreetMap, une demande par seconde en arrière-plan) et le garde dans `places.json`. Les récits sans lieu saisi prennent le lieu de leurs photos (filtre, recherche). Fichiers créés tout seuls dans le dossier de données : `vapid.json` (clés du serveur, à ne pas supprimer, sinon il faut réactiver les notifications sur chaque téléphone) et `push.json` (téléphones abonnés). Variable facultative : `PUSH_CONTACT` (ex. `mailto:vous@exemple.fr`).

Sur chaque iPhone : ouvrir Bulle depuis l'écran d'accueil, puis « Activer » sur le Sofa (ou dans « Vous deux »).

La version de test (Google) n'a ni album ni notifications. Pour qu'elle garde les photos et les versions des récits, recoller `apps-script/Code.gs` et publier une nouvelle version du déploiement.
