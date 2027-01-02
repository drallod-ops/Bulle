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

Sur le téléphone, un bandeau « Nouvelle version de Bulle » apparaît quand le serveur a changé (vérifié au lancement et à chaque retour dans l'appli). La date de la version et un bouton « Vérifier » sont dans « Vous deux ».

**Pétunia** (icône en haut de l'accueil) : palmier d'Arec. Le calendrier (arrosage selon la saison et vos réponses, toilette, engrais d'avril à septembre, rempotage au printemps, photo tous les six mois) est dans `server/plante.js`, partagé par l'appli et le serveur. Rappel à 18 h 30 à vous deux, sur la vraie Bulle.

Confort : pas de texte sous 13 px, zones à toucher d'environ 44 px (bloc « Confort » de `src/styles/modules.css`), ponctuation jamais seule à la ligne (`src/services/typo.ts`). Les jeux s'ouvrent en plein écran avec `Ecran` : action principale en bas (classe `bas`), règles sous le « ? », confirmation avant de quitter une partie (`enCours`), écran gardé allumé (`src/services/ecranAllume.ts`). La fiche d'un jeu ne s'affiche que la première fois sur chaque téléphone.

Gestes (`src/services/tape.ts`) : comme dans une story, une tape à gauche revient et une tape à droite avance (moment du jour, soirée, À propos de toi, Cozy, temps de prière, photos). Le zoom, l'appui long et la sélection de texte sont coupés, sauf dans les champs et les récits (classe `copiable`).

Le dossier `server/` remplace l'Apps Script sur le serveur maison : même API (`ping`, `bootstrap`, `batch`, `uploadPhoto`…), données dans `db.json`, photos sur disque. Les parties et les scores ne sont plus enregistrés.

Installation : voir [INSTALL.md](./INSTALL.md).

## Fonctionnement

- **Copie locale + synchro** : l'app affiche tout de suite la dernière copie connue, puis se met à jour depuis le Sheets (au démarrage, au retour sur l'app et toutes les 2 minutes). Chaque modification s'affiche immédiatement et part en arrière-plan ; sans réseau, elle attend et repart toute seule. L'indicateur en haut à droite montre ce qui est en attente.
- **Accès** : un code secret commun, demandé une fois par téléphone, puis « Qui utilise ce téléphone ? ».
- **Partagé entre vous deux** : thème (Salon, Bord de mer, Papier, Soirée, Sous-bois ; palettes dans `src/index.css` et `src/theme.ts`), couleurs, date « ensemble depuis », prénoms.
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

- `tupreferes.txt` : `# Famille`, puis `## Thème | icône`, puis une question par ligne = `question pour soi | question sur l'autre ({X} = son prénom) | 4 réponses`. Six questions par thème.
- `chronomots.txt` : les mots de « Time's Up » (et de « Dessine, je devine ») ; une ligne = un mot ; `# Catégorie` commence une nouvelle catégorie.
- `versets.txt` : une ligne = `référence | texte | mot caché | 3 mots leurres | 3 références leurres` (Louis Segond 1910). Le mot doit apparaître une seule fois dans le texte, et les leurres doivent être crédibles.
- `jepense.txt` : idées pour « Je pense à… », une par ligne ; `# Catégorie` commence une nouvelle catégorie.
- `soiree.txt` : cartes de « Une soirée à deux » ; `## Chapitre`, puis `type | texte` (types : question, geste, jeu, merci, choix, photo, secret ; `{A}` commence, `{B}` est l'autre). Une carte dont le texte change revient au tri.
- `idees.txt` : idées d'envies ; `# Catégorie`, puis une idée par ligne.
- `codes.txt` : « Codename », un nom de 8 lettres au plus par ligne, si possible à plusieurs sens.
- `ondes.txt` : « L'aiguille », `un extrême | l'autre`.
- `patate.txt` : thèmes de « La patate chaude ». `debuts.txt` : premières phrases de l'histoire à quatre mains.
- `personnages.txt` : « Time's Up », `# Catégorie` puis un personnage par ligne. Vos proches s'ajoutent dans le jeu (`perso:<id>`), jamais dans ce fichier public.
- `gages.txt` : gages de fin de partie, un par ligne.
- `questions.txt` : `## Thème` commence un thème, puis une question par ligne.

La question du jour et le défi de la semaine sont rangés dans l'onglet `settings` du Sheets (lignes `qdj:…` et `defi:…`). La question du jour peut changer tant que personne n'a répondu ; la ligne `qdj:<jour>` la fige ensuite.

## Banque de questions (« Sélectionne tes questions »)

Les questions à trier sont collées dans le jeu (À deux → Sélectionne tes questions → « + Ajouter des questions »), jamais dans le code, qui est public. Format : `## Légère` ou `## Profonde`, puis une question par ligne.

- À trier : `custom_questions`, thème `__tri:Légère` ou `__tri:Profonde`.
- Gardée par l'un de vous : thème `Légères` ou `Profondes`. Elle sort alors dans la question du jour et dans « À propos de toi ». À partir de 20 questions gardées, la question du jour ne pioche plus que dans vos questions.
- Écartée : ligne `tri:<id>:<prénom>` dans `settings` ; l'autre peut encore la garder.

Les défis de la semaine se trient de la même façon (onglet « Défis » du jeu) : à trier = `custom_defis` avec `status` à `tri` ; gardé = sans statut. À partir de 10 défis gardés, le défi de la semaine ne pioche plus que dans les vôtres.

Les cartes de « Une soirée à deux » aussi (onglet « Soirée ») : aucune carte ne sort sans avoir été gardée par l'un de vous. `carte:<id>` = carte ajoutée, `cartetri:<id>` = gardée ou écartée (`src/services/cartes.ts`). Les questions gardées sortent aussi en soirée.

## La bulle du jour

Au centre de l'accueil, une bulle se remplit à deux : la météo de chacun et la réponse de chacun à la question du jour. « Commencer notre moment » enchaîne tout, un écran à la fois (météo, question, une envie de l'autre, un souvenir, un petit mot) ; chaque étape se passe, et ce qui est déjà fait n'est pas redemandé.

- **Petits mots** : remis tout de suite, le soir (20 h) ou au réveil (7 h), dans une enveloppe à ouvrir. Un mot programmé n'est pas affiché chez l'autre avant l'heure, mais il est déjà dans la copie des données de son téléphone, comme les brouillons.
- **Je pense à toi** : un signe en un geste, au plus toutes les 10 minutes.
- **Nos dernières bulles** (accueil) : les six dernières journées vécues, sans date ni jour vide. Choix assumé : Bulle n'affiche ni série ni jour manqué.
- **Nos jours** (Instants) : le calendrier, calculé à partir de tout ce qui existe déjà (instants, réponses, envies réalisées, prières exaucées, photos de l'album). Les journées d'avant y sont donc aussi.
- **Rétrospectives** : le mois écoulé (proposé du 1er au 4) et l'année (du 15 décembre au 31 janvier), et à tout moment depuis le calendrier.
- **Envies** : un cœur dit « moi aussi ». Celui qui ajoute une envie en a envie d'office ; celles que vous voulez tous les deux passent en tête. « On fait quoi ? » en tire une au hasard.

Tout est rangé dans `settings`, sans nouvelle colonne (`meteo:…`, `mot:…`, `motlu:…`, `pense:…`, `coeur:…`) : rien à recoller dans l'Apps Script.

## Dans chaque rubrique

- **Instants** : des albums se font tout seuls (coups de cœur, fous rires, collections, années, lieux) et se feuillettent en plein écran. Trois réactions possibles sur un souvenir. Un souvenir raconté par l'autre sans ta version est proposé chaque jour. À l'écriture, date, lieu et lien sont repliés.
- **À deux** : ce qui t'attend passe en premier. « Dessine, je devine » se joue chacun quand il veut (l'autre voit le dessin se refaire, indice au bout de deux essais). « Une soirée à deux » enchaîne des cartes selon le temps et l'humeur, avec vos questions gardées ; elle se reprend pendant 12 h. Les parties à points finissent sur un résultat et un gage facultatif, jamais enregistrés.
- **Jeux au tour par tour** (`src/services/parties.ts`) : Codename (`code:…`, règles en tête de `src/services/codes.ts`), histoire à quatre mains (`hist:…`). Notification au plus toutes les 5 minutes par jeu, sur la vraie Bulle seulement. **Sur le canapé** : Time's Up (sur le front : vers le haut = trouvé, vers le bas = passer ; en main, ou à défaut de capteur : deux boutons), L'aiguille, la patate chaude, sans rien enregistrer.
- **Envies** : « Des idées ? » se trie chacun de son côté ; seules celles qui tentent les deux deviennent des envies. Une envie s'ouvre pour lui donner une date et des petites étapes.
- **Prière** : geste « j'ai prié pour ça » (visible chez l'autre aujourd'hui et hier seulement), nouvelles d'un sujet, et un temps guidé : parole, mercis, sujets, silence.

Rangé dans `settings` : `emu:…`, `idees:…`, `ideesok`, `etapes:…`, `prie:…`, `nouv:…`, `dessin:…`, `dessinvu:…` (détail en tête de `src/services/ensemble.ts`). Comme pour les mots programmés, le mot d'un dessin et les choix de l'autre sont dans la copie des données du téléphone, sans y être affichés.

## Brouillons

« Garder en brouillon » enregistre un instant visible seulement par son auteur (colonne `draft` des moments), sans notification. L'accueil rappelle les brouillons pas finis ; « Publier » le rend visible et prévient l'autre si c'est un récit. Le brouillon est filtré dans l'app : il part quand même dans la copie des données de l'autre téléphone, sans y être affiché. Version de test : recoller `apps-script/Code.gs` pour avoir la colonne.

## Histoire

Un récit est un instant avec un titre, des photos de l'album Immich « TS » (`immich_ids`, affichées en direct, jamais copiées) et la version de l'autre (`voices`). Le Sofa propose de raconter chaque journée d'au moins 6 photos (date de prise de vue) et rappelle les dates clés la veille (réglées dans « Vous deux »).

## Cozy (identifiant `tu-preferes`)

Chacun joue quand il veut, sans notification : ses réponses d'abord, puis celles qu'il devine chez l'autre. Les réponses sont rangées dans `settings` (`tp:<thème>:<prénom>`), et le résultat s'ouvre quand les deux ont joué. L'accueil et la vignette du jeu signalent ce qui attend. Si l'autre est dans un thème au même moment, un bandeau « Rejoindre » apparaît (action `tpHere`, serveur maison uniquement). Les thèmes perso s'ajoutent dans le jeu (« Ajouter des thèmes perso », même format que `tupreferes.txt`) et restent dans les données (`perso_quiz`), jamais dans le code.

## Jouer en direct (serveur maison uniquement)

« Nos souvenirs » se joue en direct, chacun sur son téléphone : l'un invite, l'autre reçoit une notification et un bandeau « Rejoindre ». Sans réponse au bout de 5 minutes, la partie s'annule. Les réponses se dévoilent quand les deux ont répondu. Dans Chronologie et « Où était-ce ? », une bonne réponse vaut 2 points, et le plus rapide en gagne 1 de plus si les deux ont juste. La manche suivante démarre seulement quand les deux ont appuyé, et la partie ne s'arrête qu'avec « Arrêter la partie », après confirmation.

La partie est gardée en mémoire par le serveur (actions `liveStart`, `liveJoin`, `liveAnswer`, `liveNext`, `liveEnd`, `liveGet`) : un redémarrage l'efface. Ce jeu n'est pas disponible sur la version de test.

## Notifications (serveur maison uniquement)

Le serveur envoie lui-même les notifications (Web Push, sans dépendance) :

- journée d'au moins 6 photos dans l'album TS, pas encore racontée : vers 20 h ;
- date clé : la veille, vers 19 h ;
- l'autre a répondu à la question du jour, a raconté une journée ou a ajouté sa version : tout de suite.
- l'autre a ajouté une envie ou un sujet de prière : tout de suite, sans en dévoiler le contenu.
- l'autre t'a écrit un petit mot : tout de suite, ou à l'heure choisie, sans dévoiler le texte ;
- l'autre t'a fait un dessin : tout de suite, sans dévoiler le mot ;
- l'autre pense à toi : tout de suite.
- l'autre t'invite à une partie à distance : tout de suite (et si personne ne rejoint, l'invité est prévenu de l'annulation).

Seul celui qui n'a pas encore écrit est prévenu. Sur la question du jour, « Relancer » envoie une notification à l'autre (une fois toutes les 3 heures au plus).

Lieux : Immich donne les villes en anglais ; le serveur retrouve le nom français grâce aux coordonnées GPS (OpenStreetMap, une demande par seconde en arrière-plan) et le garde dans `places.json`. Les récits sans lieu saisi prennent le lieu de leurs photos (filtre, recherche). Fichiers créés tout seuls dans le dossier de données : `vapid.json` (clés du serveur, à ne pas supprimer, sinon il faut réactiver les notifications sur chaque téléphone) et `push.json` (téléphones abonnés). Variable facultative : `PUSH_CONTACT` (ex. `mailto:vous@exemple.fr`).

Sur chaque iPhone : ouvrir Bulle depuis l'écran d'accueil, puis « Activer » sur le Sofa (ou dans « Vous deux »).

La version de test (Google) n'a ni album ni notifications. Pour qu'elle garde les photos et les versions des récits, recoller `apps-script/Code.gs` et publier une nouvelle version du déploiement.
