import { fileURLToPath } from 'node:url';
import { Action } from '@navette-js/actions';
import { DatePicker, Select, TextInput, Toggle, ToggleButtons, fillSchema, getSchemaState, validateSchema } from '@navette-js/forms';
import { AlpineComponent, NavetteAsset, Notification, Page } from '@navette-js/panels';
import { Actions, Callout, EmbeddedSchema, Flex, Form, Html, Image, Section, Text, type Schema } from '@navette-js/schemas';
import { e, views } from '@navette-js/support';
import { db } from '../../database.ts';
import { Lieu, ModeScan, NutriScore, Unite } from '../../enums.ts';
import { Product } from '../../models/Product.ts';
import { chercherProduit, codeValide } from '../../services/openfoodfacts.ts';
import { enStock, entrer, formater, joursRestants, sortir } from '../../services/stock.ts';
import { couleurDate } from '../resources/StockItemResource.ts';

NavetteAsset.register([
    AlpineComponent.make('barcode-scanner', fileURLToPath(new URL('../../../resources/js/dist/components/barcode-scanner.js', import.meta.url))),
]);
const CAMERA = fileURLToPath(new URL('./camera.ejs', import.meta.url));

const NUTRIMENTS: [string, string, string][] = [
    ['energie_kcal', 'Énergie', 'kcal'], ['matieres_grasses', 'Matières grasses', 'g'], ['acides_gras_satures', 'dont saturées', 'g'],
    ['glucides', 'Glucides', 'g'], ['sucres', 'dont sucres', 'g'], ['fibres', 'Fibres', 'g'], ['proteines', 'Protéines', 'g'], ['sel', 'Sel', 'g'],
];
const NOMBRE = /^\d+([.,]\d+)?$/;
const dateFr = (date: string | null) => (date ? String(date).slice(0, 10).split('-').reverse().join('/') : 'sans date');

// Les closures des composants reçoivent la page (`livewire`) : on les type une fois ici.
const etape = (...etapes: string[]) => ({ livewire }: { livewire: unknown }) => etapes.includes((livewire as Scanner).step);

/** Entrées et sorties de stock en scannant un code-barres (caméra, douchette ou saisie) ou en cherchant un produit. */
export class Scanner extends Page {
    static slug = 'scanner';
    static title = 'Scanner';
    static navigationLabel = 'Scanner';
    static navigationIcon = 'o-qr-code';
    static navigationSort = 1;
    static callable = ['lookup', 'choose', 'submit', 'toutRetirer', 'cancel'];

    // Ces propriétés voyagent entre le navigateur et le serveur : tout est revérifié dans les méthodes.
    data: Record<string, unknown> = {};
    step = 'attente';   // attente | manuel | produit
    productId = 0;
    barcode = '';
    last = '';

    mount(): void {
        fillSchema(this.getSchema('form'), this.data);
    }

    // --- Contenu de la page : un seul formulaire, dont les sections changent avec l'étape -------------------------

    formSchema(schema: Schema): Schema {
        return schema.components([
            ToggleButtons.make('mode').label('Mode').options(ModeScan).inline().default('entrée').live()
                .afterStateUpdated(async ({ livewire }) => (livewire as Scanner).preparer()),

            Callout.make(({ livewire }) => (livewire as Scanner).last).success().visible(({ livewire }) => Boolean((livewire as Scanner).last)),

            // Étape 1 : on cherche un produit.
            Section.make('Scanner un code-barres').icon('o-qr-code').visible(etape('attente'))
                .description('Avec la caméra, une douchette USB, ou en tapant le numéro.')
                .schema([
                    Html.make(() => views.renderFileAsync(CAMERA, { src: NavetteAsset.getAlpineComponentSrc('barcode-scanner') })),
                    TextInput.make('code').label('Numéro du code-barres').inputMode('numeric').maxLength(14).prefixIcon('o-qr-code')
                        .regex(/^\d{8,14}$/).validationMessages({ regex: 'Il faut 8 à 14 chiffres.' })
                        .suffixAction(Action.make('valider').label('Valider').icon('o-magnifying-glass').submit('form')),
                ]),
            Section.make('Pas de code-barres ?').icon('o-magnifying-glass').visible(etape('attente'))
                .description('Cherche un produit déjà dans le catalogue.')
                .schema([
                    Select.make('recherche').label('Produit du catalogue').searchable().live()
                        .getSearchResultsUsing(async (recherche) => {
                            const lignes = await Product.query().where('name', 'like', `%${recherche}%`).orWhere('brand', 'like', `%${recherche}%`).orderBy('name').limit(15);
                            return Object.fromEntries(lignes.map((p) => [String(p.id), [p.name, p.brand].filter(Boolean).join(' · ')]));
                        })
                        .getOptionLabelUsing(async (valeur) => (await Product.query().findById(Number(valeur)))?.name ?? null)
                        .afterStateUpdated(async ({ state, livewire, set }) => {
                            if (!state) return;
                            await (livewire as Scanner).choose(Number(state));
                            set('recherche', null);
                        }),
                ]),

            // Étape 2 (produit inconnu partout) : on le saisit une fois.
            Section.make('Produit inconnu').icon('o-question-mark-circle').columns(2).visible(etape('manuel'))
                .description(({ livewire }) => `Code-barres ${(livewire as Scanner).barcode} : introuvable dans Open Food Facts. Saisis-le une fois.`)
                .schema([
                    TextInput.make('nom').label('Nom').required().maxLength(255),
                    TextInput.make('marque').label('Marque').maxLength(255),
                    TextInput.make('contenu').label('Contenu d\'un emballage').required().inputMode('decimal').regex(NOMBRE).default('1')
                        .helperText('Par exemple 500 pour un paquet de 500 g, ou 4 pour un pack de 4 yaourts.'),
                    Select.make('unite').label('Compté en').options(Unite).default('unité').required(),
                    Toggle.make('memoriser').label('Mémoriser ce produit pour ne plus le ressaisir').default(true).columnSpanFull(),
                    Actions.make([
                        Action.make('continuer').label('Continuer').icon('o-arrow-right').color('success').submit('form'),
                        Action.make('annuler-manuel').label('Annuler').color('gray').outlined().action('cancel'),
                    ]).columnSpanFull(),
                ]),

            // Étape 3 : la fiche du produit.
            Section.make().visible(etape('produit'))
                .heading(async ({ livewire }) => (await (livewire as Scanner).produit())?.name ?? '')
                .description(async ({ livewire }) => {
                    const p = await (livewire as Scanner).produit();
                    return [p?.brand, p?.package_label].filter(Boolean).join(' · ');
                })
                .schema([
                    Image.make(async ({ livewire }) => (await (livewire as Scanner).produit())?.image_url ?? '', 'Photo du produit')
                        .visible(async ({ livewire }) => Boolean((await (livewire as Scanner).produit())?.image_url)),
                    Flex.make([
                        Text.make(async ({ livewire }) => `Nutri-Score ${(await (livewire as Scanner).produit())?.nutriscore}`).badge()
                            .color(async ({ livewire }) => NutriScore.tryFrom(String((await (livewire as Scanner).produit())?.nutriscore))?.color ?? 'gray')
                            .visible(async ({ livewire }) => Boolean((await (livewire as Scanner).produit())?.nutriscore)),
                        Text.make(async ({ livewire }) => `NOVA ${(await (livewire as Scanner).produit())?.nova_group}`).badge().color('gray')
                            .visible(async ({ livewire }) => Boolean((await (livewire as Scanner).produit())?.nova_group)),
                        Text.make(async ({ livewire }) => `Éco-Score ${(await (livewire as Scanner).produit())?.ecoscore}`).badge()
                            .color(async ({ livewire }) => NutriScore.tryFrom(String((await (livewire as Scanner).produit())?.ecoscore))?.color ?? 'gray')
                            .visible(async ({ livewire }) => Boolean((await (livewire as Scanner).produit())?.ecoscore)),
                        Text.make(async ({ livewire }) => {
                            const p = await (livewire as Scanner).produit();
                            const total = p ? await enStock(p.id) : 0;
                            return `En stock : ${total > 0 && p ? formater(total, p.unit) : 'rien'}`;
                        }).badge().color('primary'),
                    ]),
                    Callout.make('Allergènes').warning()
                        .description(async ({ livewire }) => (await (livewire as Scanner).produit())?.allergens ?? '')
                        .visible(async ({ livewire }) => Boolean((await (livewire as Scanner).produit())?.allergens)),
                    Text.make(async ({ livewire }) => `Traces éventuelles : ${(await (livewire as Scanner).produit())?.traces}`).size('sm')
                        .visible(async ({ livewire }) => Boolean((await (livewire as Scanner).produit())?.traces)),
                    Section.make('Composition et valeurs nutritionnelles').collapsible().collapsed().secondary()
                        .visible(async ({ livewire }) => {
                            const p = await (livewire as Scanner).produit();
                            return Boolean(p?.ingredients || p?.nutriments);
                        })
                        .schema([Html.make(async ({ livewire }) => (livewire as Scanner).compositionHtml())]),
                ]),
            Section.make('Déjà en stock').icon('o-archive-box').secondary().visible(async ({ livewire }) => {
                return (livewire as Scanner).step === 'produit' && (await (livewire as Scanner).lots()).length > 0;
            }).schema([Html.make(async ({ livewire }) => (livewire as Scanner).lotsHtml())]),

            Section.make().visible(etape('produit'))
                .heading(({ get }) => (get('mode') === 'sortie' ? 'Retirer du stock' : 'Ajouter au stock'))
                .schema([
                    TextInput.make('quantite').label('Quantité').required().inputMode('decimal').regex(NOMBRE)
                        .validationMessages({ regex: 'Un nombre, par exemple 150 ou 1,5.' })
                        .suffix(async ({ livewire }) => (await (livewire as Scanner).produit())?.unit ?? ''),
                    DatePicker.make('expire').label('À consommer avant le (facultatif)').visible(({ get }) => get('mode') !== 'sortie'),
                    Select.make('lieu').label('Endroit').options(Lieu).default('frigo').required().visible(({ get }) => get('mode') !== 'sortie'),
                    Actions.make([
                        Action.make('ajouter').label('Ajouter au stock').icon('o-check').color('success')
                            .visible(({ livewire }) => (livewire as Scanner).data.mode !== 'sortie').submit('form'),
                        Action.make('retirer').label('Retirer').icon('o-check').color('warning')
                            .visible(({ livewire }) => (livewire as Scanner).data.mode === 'sortie').submit('form'),
                        Action.make('tout').label('Tout ce qu\'il reste').icon('o-arrow-up-tray').color('gray').outlined()
                            .visible(({ livewire }) => (livewire as Scanner).data.mode === 'sortie').action('toutRetirer'),
                        Action.make('annuler').label('Annuler').color('gray').outlined().action('cancel'),
                    ]),
                ]),
        ]);
    }

    contentSchema(schema: Schema): Schema {
        // « Entrée » dans un champ valide l'étape en cours.
        return schema.components([Form.make([EmbeddedSchema.make('form')]).id('form').livewireSubmitHandler('submit')]);
    }

    // --- Ce que fait chaque étape -----------------------------------------------------------------------------------

    /** Valide l'étape en cours (touche Entrée, bouton principal). */
    async submit(): Promise<void> {
        if (this.step === 'attente') return this.lookup(this.data.code);
        if (this.step === 'manuel') return this.saveManual();
        return this.data.mode === 'sortie' ? this.confirmOut() : this.confirmIn();
    }

    /** Un code-barres arrive (caméra, douchette, saisie) : catalogue, puis Open Food Facts, puis saisie manuelle. */
    async lookup(code: unknown): Promise<void> {
        const propre = typeof code === 'string' ? code.replace(/\s+/g, '') : '';
        if (!codeValide(propre)) {
            Notification.make().warning().title('Code-barres invalide').body('Il faut 8 à 14 chiffres.').send();
            return;
        }
        this.barcode = propre;
        let produit = await Product.query().findOne({ barcode: propre });
        if (!produit) {
            const trouve = await chercherProduit(propre);
            if (trouve) {
                produit = await Product.query().insertAndFetch(trouve);
                Notification.make().info().title(`Ajouté au catalogue : ${produit.name}`).body('Source : Open Food Facts').send();
            }
        }
        if (produit) return this.ouvrir(produit);
        this.step = 'manuel';
        this.productId = 0;
        Object.assign(this.data, { nom: '', marque: '', contenu: '1', unite: 'unité', memoriser: true });
        Notification.make().warning().title('Produit inconnu').body('Saisis-le une fois, il sera mémorisé.').send();
    }

    /** Choisit un produit du catalogue (recherche par nom, sans code-barres). */
    async choose(id: number): Promise<void> {
        const produit = Number.isInteger(id) ? await Product.query().findById(id) : undefined;
        if (produit) {
            this.barcode = produit.barcode ?? '';
            await this.ouvrir(produit);
        }
    }

    private async ouvrir(produit: Product): Promise<void> {
        this.productId = produit.id;
        this.step = 'produit';
        await this.preparer();
    }

    /** Valeurs proposées par défaut : un emballage entier en entrée, tout ce qui reste (au plus un emballage) en sortie. */
    async preparer(): Promise<void> {
        const produit = await this.produit();
        if (!produit) return;
        const total = await enStock(produit.id);
        const quantite = this.data.mode === 'sortie' && total > 0 ? Math.min(total, produit.package_size) : produit.package_size;
        Object.assign(this.data, { quantite: String(quantite).replace('.', ','), expire: null, lieu: 'frigo' });
    }

    async produit(): Promise<Product | undefined> {
        return Number.isInteger(this.productId) && this.productId > 0 ? Product.query().findById(this.productId) : undefined;
    }

    private nombre(texte: unknown): number {
        return Number(String(texte).replace(',', '.').trim());
    }

    /** Valide le formulaire côté serveur et renvoie les valeurs des champs visibles, ou null s'il y a des erreurs. */
    private async valider(): Promise<Record<string, unknown> | null> {
        const form = this.getSchema('form');
        this._errors = await validateSchema(form);
        return Object.keys(this._errors).length ? null : getSchemaState(form);
    }

    async confirmIn(): Promise<void> {
        const [produit, valeurs] = [await this.produit(), await this.valider()];
        if (!produit || !valeurs) return;
        const quantite = this.nombre(valeurs.quantite);
        if (!(quantite > 0)) return void Notification.make().danger().title('Quantité invalide').send();
        const lieu = Lieu.has(String(valeurs.lieu)) ? String(valeurs.lieu) : 'frigo';
        await entrer(produit.id, quantite, (valeurs.expire as string | null) || null, lieu);
        this.terminer(`+ ${formater(quantite, produit.unit)} de ${produit.name}`, 'Ajouté au stock');
    }

    async confirmOut(): Promise<void> {
        const [produit, valeurs] = [await this.produit(), await this.valider()];
        if (!produit || !valeurs) return;
        await this.retirer(produit, this.nombre(valeurs.quantite));
    }

    /** Retire tout ce qu'il reste du produit. */
    async toutRetirer(): Promise<void> {
        const produit = await this.produit();
        if (produit) await this.retirer(produit, await enStock(produit.id));
    }

    private async retirer(produit: Product, quantite: number): Promise<void> {
        if (!(quantite > 0)) return void Notification.make().warning().title('Rien en stock pour ce produit').send();
        const r = await sortir(produit.id, quantite);
        if (r.retire <= 0) return void Notification.make().warning().title('Rien en stock pour ce produit').send();
        const manque = r.manque > 0 ? ` (il en manquait ${formater(r.manque, produit.unit)})` : '';
        this.terminer(`− ${formater(r.retire, produit.unit)} de ${produit.name}${manque}`, 'Retiré du stock');
    }

    /** Produit inconnu de tous : on le crée à la main (et on le mémorise si demandé). */
    async saveManual(): Promise<void> {
        const valeurs = await this.valider();
        if (!valeurs) return;
        const taille = this.nombre(valeurs.contenu);
        if (!(taille > 0)) return void Notification.make().danger().title('Contenu invalide').send();
        const produit = await Product.query().insertAndFetch({
            name: String(valeurs.nom).trim(), brand: String(valeurs.marque ?? '').trim() || null,
            unit: Unite.has(String(valeurs.unite)) ? String(valeurs.unite) : 'unité', package_size: taille,
            // Mémorisé = retrouvé au prochain scan. Sinon le produit n'a pas de code-barres : il ne sera pas reconnu.
            barcode: valeurs.memoriser && codeValide(this.barcode) ? this.barcode : null, source: 'manuel',
        });
        if (valeurs.memoriser) Notification.make().success().title('Produit mémorisé').send();
        await this.ouvrir(produit);
    }

    private terminer(resume: string, titre: string): void {
        this.last = resume;
        Notification.make().success().title(titre).body(resume).send();
        this.cancel();
    }

    cancel(): void {
        const mode = this.data.mode;
        this.step = 'attente';
        this.productId = 0;
        this.barcode = '';
        this.data = {};
        fillSchema(this.getSchema('form'), this.data);
        if (mode) this.data.mode = mode;
    }

    // --- Morceaux d'affichage ------------------------------------------------------------------------------------------

    async lots() {
        return this.productId > 0
            ? db('stock_items').where('product_id', this.productId).where('quantity', '>', 0).orderByRaw('expires_on IS NULL, expires_on ASC')
            : [];
    }

    /** Les lots déjà en stock, avec une pastille de couleur selon la date limite. */
    async lotsHtml(): Promise<string> {
        const produit = await this.produit();
        const lignes = (await this.lots()).map((lot) => {
            const jours = joursRestants(lot.expires_on);
            const pastille = `<span class="nv-badge nv-color nv-color-${couleurDate(lot.expires_on)}">${e(dateFr(lot.expires_on))}${jours !== null && jours <= 3 ? ` (${jours < 0 ? 'périmé' : jours === 0 ? "aujourd'hui" : `dans ${jours} j`})` : ''}</span>`;
            return `<li>${pastille} ${e(formater(lot.quantity, produit?.unit ?? 'unité'))} · ${e(Lieu.tryFrom(lot.location)?.label ?? lot.location)}</li>`;
        });
        return `<ul class="flex flex-col gap-1">${lignes.join('')}</ul>`;
    }

    /** Composition et tableau nutritionnel (pour 100 g ou 100 ml). */
    async compositionHtml(): Promise<string> {
        const p = await this.produit();
        if (!p) return '';
        let valeurs: Record<string, number> = {};
        try { valeurs = p.nutriments ? JSON.parse(p.nutriments) : {}; } catch { /* données illisibles : rien à afficher */ }
        const lignes = NUTRIMENTS.filter(([cle]) => valeurs[cle] != null)
            .map(([cle, libelle, unite]) => `<tr><td style="padding-right:1.5rem">${e(libelle)}</td><td>${e(String(Math.round(valeurs[cle] * 10) / 10).replace('.', ','))} ${unite}</td></tr>`);
        return (p.ingredients ? `<p class="text-sm">${e(p.ingredients)}</p>` : '')
            + (lignes.length ? `<table class="mt-2 text-sm"><caption style="text-align:left">Pour 100 g ou 100 ml</caption>${lignes.join('')}</table>` : '');
    }
}
