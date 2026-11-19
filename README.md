Pas de gaspi
============

Le stock de ta cuisine, sans gaspillage : tu scannes un code-barres, Pas de gaspi retrouve le produit (nutri-score, composition, allergènes), tu notes la date limite, et Claude Haiku te propose les menus de la semaine avec ce qui périme en premier.

Construit avec [Navette](https://navettejs.github.io/navette), des panneaux d'administration pour Node.js.

### Ce que fait Pas de gaspi

- **Scanner** : un code-barres (caméra, douchette USB ou saisie) ajoute ou retire un produit du stock. Le produit est cherché dans [Open Food Facts](https://fr.openfoodfacts.org) ; s'il n'y est pas, tu le saisis une fois et il est mémorisé pour les prochains scans.
- **Stock par lots** : chaque lot a sa date limite, son endroit (frigo, congélateur, placard, cave) et sa quantité restante. Les sorties sont **partielles** : retirer 150 g d'un paquet de pâtes de 500 g laisse 350 g, en commençant par le lot qui périme en premier.
- **Fiche produit** : Nutri-Score, NOVA, Éco-Score, composition, allergènes, traces et valeurs nutritionnelles quand Open Food Facts les connaît.
- **Recettes** : Claude Haiku cherche de vraies recettes sur des sites de cuisine de confiance (750g, Journal des Femmes, Jow, Chef Simon...) avec ton stock, pour 1 à 7 jours. « Cuisiné » retire du stock ce que le repas a utilisé.
- **Tableau de bord** : ce qui est périmé, ce qui périme sous 3 jours, et le gaspillage des 30 derniers jours.

### Lancer l'application

Il faut Node.js 24 ou plus.

```bash
npm install
npx navette make:user --admin     # crée ton compte
npm run dev
```

Puis ouvre http://127.0.0.1:3000/app

Pour les menus, ajoute ta clé dans `.env` (elle s'obtient sur [console.anthropic.com](https://console.anthropic.com)) :

```
ANTHROPIC_API_KEY=sk-ant-...
```

**Photos des recettes :** les ingrédients ont de vraies photos grâce à TheMealDB, sans rien configurer. Pour les ustensiles (et les ingrédients rares), crée une clé gratuite sur [pexels.com/api](https://www.pexels.com/api/) et ajoute-la dans `.env` : `PEXELS_API_KEY=...`. Sans elle, un dessin remplace la photo manquante.

Si l'API répond « This API key is not scoped to a workspace », crée la clé dans un espace de travail (Console, Settings, API keys), ou renseigne `ANTHROPIC_WORKSPACE_ID=wrkspc_...` dans `.env`.

> La caméra n'est autorisée par les navigateurs que sur `localhost` ou en `https`. Pour scanner avec ton téléphone, il faut servir l'application en https (un tunnel ou un reverse proxy suffit).

### Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance le serveur et le relance à chaque modification |
| `npm test` | Lance les tests, sans navigateur, sur une base temporaire |
| `npm run build:js` | Recompile le lecteur de code-barres (`resources/js/components/barcode-scanner.js`) |
| `npx tsc` | Vérifie les types |

### Structure du projet

```
src/
├── enums.ts                  # les listes de valeurs : lieux, unités, Nutri-Score, mouvements...
├── panels/app.ts             # le panneau /app (sans barre du haut)
├── app/
│   ├── pages/                # Scanner, Recettes, Dashboard
│   ├── resources/            # Mon stock, Catalogue, Historique, Utilisateurs
│   └── widgets/              # StockStats : les chiffres du tableau de bord
├── services/
│   ├── openfoodfacts.ts      # recherche d'un produit par code-barres
│   ├── stock.ts              # entrées, sorties partielles, historique
│   └── recettes.ts           # menus avec Claude Haiku et recherche web
├── models/                   # modèles Objection (cast vers les enums)
└── migrations/               # base SQLite : produits, lots, mouvements, menus
resources/js/                 # lecteur de code-barres (ZXing, compilé avec esbuild)
tests/                        # tests du stock, du scanner, des recettes
```

### Données et vie privée

- Ta base SQLite reste sur ta machine (`database/database.sqlite`).
- Open Food Facts reçoit uniquement le code-barres scanné.
- Claude reçoit uniquement la liste de ton stock (noms, quantités, dates, allergènes) et tes envies : jamais tes comptes ni ton historique.
- Les liens de recettes ne sont affichés que s'ils sont en https et sur l'un de ces sites. Marmiton et CuisineAZ bloquent le robot d'Anthropic : l'API refuse de les interroger.
