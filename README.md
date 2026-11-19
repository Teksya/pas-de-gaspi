# 🥕 Pas de gaspi

Bienvenue sur le dépôt de **Pas de gaspi**, une application pour gérer le stock de sa cuisine sans rien jeter : on scanne un code-barres, l'application retrouve le produit, on note la date limite, et Claude Haiku propose les menus de la semaine en commençant par ce qui périme en premier.

> 🧭 Construite avec [Navette](https://navettejs.github.io/navette), des panneaux d'administration pour Node.js. Elle sert aussi d'exemple d'application complète : scanner, services externes, pages personnalisées, tests.

| Où ? | Quoi ? |
| --- | --- |
| [Ce dépôt](https://github.com/Teksya/pas-de-gaspi) | Le code de l'application |
| [Open Food Facts](https://fr.openfoodfacts.org) | La base qui fournit les produits (nutri-score, composition, allergènes) |
| [Navette](https://navettejs.github.io/navette) | Le framework sur lequel l'application est construite |
| [Issues](https://github.com/Teksya/pas-de-gaspi/issues) | Les bugs et les idées |

### 📚 Concept du projet

On jette beaucoup de nourriture parce qu'on oublie ce qu'il y a dans le frigo. **Pas de gaspi** tient l'inventaire à ta place : chaque produit entre par un scan, chaque lot a sa date limite, et l'application te dit quoi cuisiner avant que ça périme.

### 🚀 Fonctionnalités

- **Scanner** : un code-barres (caméra, douchette USB ou saisie) ajoute ou retire un produit du stock. Le produit est cherché dans Open Food Facts ; s'il n'y est pas, tu le saisis une fois et il est mémorisé.
- **Stock par lots** : chaque lot a sa date limite, son endroit (frigo, congélateur, placard, cave) et sa quantité restante. Les sorties sont **partielles** : retirer 150 g d'un paquet de pâtes de 500 g en laisse 350 g, en commençant par le lot qui périme en premier.
- **Fiche produit** : Nutri-Score, NOVA, Éco-Score, composition, allergènes, traces et valeurs nutritionnelles quand Open Food Facts les connaît.
- **Recettes** : Claude Haiku cherche de vraies recettes sur des sites de cuisine de confiance (750g, Journal des Femmes, Jow, Chef Simon...) avec ton stock, pour 1 à 7 jours. « Cuisiné » retire du stock ce que le repas a utilisé.
- **Matériel** : la liste de tes ustensiles, pour ne proposer que des recettes réalisables.
- **Tableau de bord** : ce qui est périmé, ce qui périme sous 3 jours, et le gaspillage des 30 derniers jours.

## 🛠️ Installation

Il faut Node.js 24 ou plus.

```bash
git clone https://github.com/Teksya/pas-de-gaspi.git
cd pas-de-gaspi
npm install
cp .env.example .env              # puis renseigne APP_KEY (une chaîne aléatoire)
npx navette make:user --admin     # crée ton compte
npm run dev
```

Puis ouvre http://127.0.0.1:3000/app. `npm run seed` ajoute des produits de démonstration.

### 🔑 Configuration

Tout passe par le fichier `.env` :

| Variable | Rôle |
| --- | --- |
| `APP_KEY` | **Obligatoire.** Clé secrète de l'application (sessions, chiffrement) |
| `APP_NAME`, `APP_URL`, `PORT` | Le nom affiché, l'adresse publique et le port |
| `DB_DATABASE` | Le fichier SQLite (par défaut `database/database.sqlite`) |
| `ANTHROPIC_API_KEY` | Pour les menus. Elle s'obtient sur [console.anthropic.com](https://console.anthropic.com) |
| `ANTHROPIC_WORKSPACE_ID` | Seulement si l'API répond « This API key is not scoped to a workspace » |
| `PEXELS_API_KEY` | Facultatif : photos des ustensiles et des ingrédients rares ([pexels.com/api](https://www.pexels.com/api/)). Sans elle, TheMealDB et Wikipédia, puis un dessin |

> 📷 Les navigateurs n'autorisent la caméra que sur `localhost` ou en `https`. Pour scanner avec un téléphone, sers l'application en https (un tunnel ou un reverse proxy suffit).

### 💻 Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance le serveur et le relance à chaque modification |
| `npm start` | Lance le serveur, pour la production |
| `npm test` | Lance les tests, sans navigateur, sur une base temporaire |
| `npm run build:js` | Recompile le lecteur de code-barres |
| `npx tsc` | Vérifie les types |

### 🗂️ Structure du projet

```
src/
├── enums.ts                  # les listes de valeurs : lieux, unités, Nutri-Score, mouvements...
├── panels/app.ts             # le panneau /app (sans barre du haut)
├── app/
│   ├── pages/                # Scanner, Dashboard
│   ├── resources/            # Stock, Catalogue, Historique, Menus, Matériel, Utilisateurs
│   └── widgets/              # StockStats : les chiffres du tableau de bord
├── services/
│   ├── openfoodfacts.ts      # recherche d'un produit par code-barres
│   ├── stock.ts              # entrées, sorties partielles, historique
│   ├── recettes.ts           # menus avec Claude Haiku et recherche web
│   └── images.ts             # photos des ingrédients et des ustensiles
├── models/                   # modèles Objection (cast vers les enums)
└── migrations/               # base SQLite
resources/js/                 # lecteur de code-barres (ZXing, compilé avec esbuild)
tests/                        # tests du stock, du scanner, des recettes
```

## 🔒 Données et vie privée

- Ta base SQLite reste sur ta machine.
- Open Food Facts reçoit uniquement le code-barres scanné.
- Claude reçoit uniquement la liste de ton stock (noms, quantités, dates, allergènes) et tes envies : jamais tes comptes ni ton historique.
- Les liens de recettes ne sont affichés que s'ils sont en https et sur un site de la liste de confiance. Marmiton et CuisineAZ bloquent le robot d'Anthropic : l'API refuse de les interroger.

> ⚠️ Règle d'or : **ne publie jamais ton `.env`**. Il contient ta clé Anthropic. Il est déjà dans le `.gitignore`, comme la base de données.

## 📝 Contribution

1. **Forke** le dépôt (bouton "Fork" en haut à droite).

> Un **fork** est une copie du dépôt sur ton propre compte GitHub. Tu peux y travailler sans risque : l'original n'est pas touché. Quand ta modification est prête, tu demandes à l'intégrer au projet principal avec une pull request.

2. **Clone** ton fork sur ta machine :
    ```bash
    git clone https://github.com/<ton-pseudo>/pas-de-gaspi.git
    ```
3. **Crée** une nouvelle branche pour ta modification :
    ```bash
    git checkout -b <branche>
    ```
4. **Fais** ta modification, vérifie les types et les tests, puis **commite** :
    ```bash
    npx tsc
    npm test
    git add .
    git commit -m "Décris ta modification en une phrase"
    ```
5. **Pousse** vers ton fork :
    ```bash
    git push -u origin <branche>
    ```
6. **Ouvre** une pull request vers le dépôt principal.

## 📦 Déploiement

L'application est un simple serveur Node.js avec une base SQLite. Après avoir récupéré `main` et rempli le `.env` :

```bash
npm ci
npm start
```

Les migrations s'appliquent au démarrage. Le HTTPS et le nom de domaine sont à gérer avec un reverse proxy (nécessaire pour la caméra).

## 📄 Licence

[MIT](LICENSE)
