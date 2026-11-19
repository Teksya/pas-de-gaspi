import { Action } from '@navette-js/actions';
import { Step, Wizard } from '@navette-js/forms';
import { InteractsWithRecord, Notification, Page } from '@navette-js/panels';
import { Actions, Callout, Flex, Grid, Html, Section, Text, type Schema } from '@navette-js/schemas';
import { normaliser } from '../../icones.ts';
import { photos, type Demande as DemandePhoto } from '../../../services/images.ts';
import { pastillesEtape, tuilesIngredients, tuilesUstensiles, type Image } from './visuel.ts';
import { MealItem } from '../../../models/MealItem.ts';
import { cuisiner, decouperConseils, detaillerRecette, expliquer, MODELE, type Recette } from '../../../services/recettes.ts';
import { db } from '../../../database.ts';

const liste = (json: string | null): any[] => { try { return JSON.parse(json ?? '[]'); } catch { return []; } };

/** Lit un texte à voix haute avec la synthèse vocale du navigateur (en français). */
const parler = (texte: string) =>
    `window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(${JSON.stringify(texte)}); u.lang = 'fr-FR'; u.rate = 0.95; window.speechSynthesis.speak(u);`;
const MINUTEUR = (minutes: number) =>
    `window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(${JSON.stringify(`Minuteur de ${minutes} minutes lancé.`)}));`
    + ` setTimeout(() => { const u = new SpeechSynthesisUtterance(${JSON.stringify(`Le minuteur de ${minutes} minutes est terminé.`)}); u.lang = 'fr-FR'; window.speechSynthesis.speak(u); }, ${minutes * 60_000});`;
const ICONES: Record<string, string> = { preparation: 'o-scissors', cuisson: 'o-fire', finition: 'o-sparkles' };

/** Regroupe les étapes en phases : celles que Claude a nommées, sinon des paquets de trois. */
export function grouper(etapes: Recette['etapes']) {
    const numerotees = etapes.map((e, i) => ({ ...e, numero: i + 1 }));
    const nommees = numerotees.every((e) => e.phase);
    const groupes: { titre: string; icone: string; etapes: typeof numerotees; minutes: number }[] = [];
    numerotees.forEach((e, i) => {
        const titre = nommees ? e.phase! : `Étapes ${Math.floor(i / 3) * 3 + 1} à ${Math.min(Math.floor(i / 3) * 3 + 3, numerotees.length)}`;
        const dernier = groupes[groupes.length - 1];
        if (dernier && dernier.titre === titre) { dernier.etapes.push(e); dernier.minutes += e.duree_min ?? 0; }
        else groupes.push({ titre, icone: ICONES[titre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')] ?? 'o-list-bullet', etapes: [e], minutes: e.duree_min ?? 0 });
    });
    return groupes;
}

const minutes = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? String(n % 60).padStart(2, '0') : ''}` : `${n} min`);

/** La recette d'un repas, pas à pas : matériel, ingrédients, étapes lues à voix haute, minuteurs. */
export class RecettePage extends InteractsWithRecord(Page) {
    static title = 'Recette';
    static navigationIcon = 'o-book-open';
    static callable = ['preparer', 'cuisine', 'mettreFavori', 'retirerFavori', 'eviter'];

    private repas(): MealItem {
        return this.getRecord() as MealItem;
    }

    /** Les photos des produits du catalogue (pour montrer l'ingrédient tel qu'on l'a dans son stock). */
    private async images(): Promise<Image[]> {
        const lignes = await db('products').whereNotNull('image_url').select('name', 'image_url');
        return lignes.map((l: any) => ({ nom: normaliser(String(l.name).replace(/\(.*?\)/g, ' ')).trim(), url: String(l.image_url) }));
    }

    /** Les vraies photos de la recette (ingrédients et ustensiles), cherchées sur Wikipédia une seule fois puis gardées. */
    private _photos?: ReturnType<typeof photos>;

    private photosDeLaRecette() {
        return (this._photos ??= this.chercherLesPhotos());
    }

    private chercherLesPhotos() {
        const r = this.recette();
        const demandes: DemandePhoto[] = r ? [...r.ingredients.map((i) => ({ nom: i.nom, en: i.nom_en, genre: 'ingredient' as const })), ...r.ustensiles.map((u) => ({ nom: u, genre: 'ustensile' as const }))] : [];
        return photos(demandes);
    }

    /** Le matériel de cuisine enregistré. */
    private async materiel(): Promise<string[]> {
        return (await db('equipments').pluck('name')) as string[];
    }

    private recette(): Recette | null {
        try { return this.repas().recette ? (JSON.parse(this.repas().recette!) as Recette) : null; } catch { return null; }
    }

    getHeading(): string {
        return this.repas().titre;
    }

    getSubheading(): string | null {
        const r = this.recette();
        return r ? `Pour ${r.personnes} personne${r.personnes > 1 ? 's' : ''}` : null;
    }

    getHeaderActions(): Action[] {
        const avis = () => this.repas().preference;
        return [
            Action.make('favori').label('Ajouter aux favoris').icon('m-heart').color('success').visible(() => avis() !== 'favori').action('mettreFavori'),
            Action.make('plus-favori').label('Retirer des favoris').icon('m-heart').color('gray').visible(() => avis() === 'favori').action('retirerFavori'),
            Action.make('evite').label('À éviter').icon('m-no-symbol').color('danger').outlined().visible(() => avis() !== 'evite').action('eviter'),
            Action.make('source').label('Page de la recette').icon('m-arrow-top-right-on-square').color('gray').openUrlInNewTab()
                .url(() => this.repas().url ?? null),
        ];
    }

    contentSchema(schema: Schema): Schema {
        const recette = this.recette();
        if (!recette) {
            return schema.components([
                Callout.make('Pas encore de recette détaillée').info().description(
                    `${MODELE} prépare le matériel, les ingrédients et les étapes. Compte une minute, il lit la page de la recette quand c'est possible.`),
                Actions.make([Action.make('preparer').label('Préparer la recette').icon('o-sparkles').color('primary').action('preparer')]),
            ]);
        }

        // Quelques grandes phases plutôt qu'une étape de l'assistant par instruction : tout se lit sans défiler.
        const phases = grouper(recette.etapes).map((g) => Step.make(g.titre.replace(/^Étapes? /, 'Étapes ')).icon(g.icone).completedIcon('o-check')
            .schema([
                Text.make(`${g.etapes.length} étape${g.etapes.length > 1 ? 's' : ''}${g.minutes ? ` · environ ${minutes(g.minutes)}` : ''}`).size('sm'),
                ...g.etapes.map((e) => Section.make(`${e.numero}. ${e.titre || 'Étape ' + e.numero}`).compact()
                    .description(e.duree_min ? minutes(e.duree_min) : null)
                    .schema([
                        Text.make(e.texte).size('lg'),
                        Html.make(async () => pastillesEtape(e.texte, recette, await this.images(), await this.photosDeLaRecette())),
                        Actions.make([
                            Action.make(`lire-${e.numero}`).label('Lire').icon('o-speaker-wave').color('gray').size('sm').actionJs(parler(`${e.titre ? e.titre + '. ' : ''}${e.texte}`)),
                            ...(e.duree_min ? [Action.make(`minuteur-${e.numero}`).label(`Minuteur ${minutes(e.duree_min)}`).icon('o-clock').color('warning').size('sm').actionJs(MINUTEUR(e.duree_min))] : []),
                        ]),
                    ])),
                Actions.make([
                    Action.make(`lire-phase-${g.titre}`).label(`Lire toute la phase`).icon('o-speaker-wave').color('gray').outlined()
                        .actionJs(parler(g.etapes.map((e) => `Étape ${e.numero}. ${e.texte}`).join(' '))),
                    Action.make(`stop-${g.titre}`).label('Arrêter la lecture').icon('o-stop').color('gray').outlined().actionJs('window.speechSynthesis.cancel();'),
                ]),
            ]));

        const couleur = { stock: 'success', a_acheter: 'warning', placard: 'gray' } as const;
        const astuces = decouperConseils(recette.astuces).slice(0, 3);
        const preparation = Step.make('Matériel').icon('o-clipboard-document-list').completedIcon('o-check')
            .schema([
                Flex.make([
                    Text.make(`${recette.personnes} personne${recette.personnes > 1 ? 's' : ''}`).badge().color('gray').icon('o-users'),
                    ...(recette.preparation_min ? [Text.make(`Préparation ${minutes(recette.preparation_min)}`).badge().color('info').icon('o-clock')] : []),
                    ...(recette.cuisson_min ? [Text.make(`Cuisson ${minutes(recette.cuisson_min)}`).badge().color('warning').icon('o-fire')] : []),
                ]),
                Section.make('Ustensiles').icon('o-wrench-screwdriver').compact()
                    .description(async () => ((await this.materiel()).length ? "Vert : tu l'as · Orange : il te manque (ajoute-le dans « Matériel »)" : 'Renseigne ton matériel pour voir ce qui te manque'))
                    .schema([Html.make(async () => tuilesUstensiles(recette.ustensiles, await this.materiel(), await this.photosDeLaRecette()))]),
                Section.make('Ingrédients').icon('o-shopping-bag').compact()
                    .description('Vert : dans ton stock · Orange : à acheter · Gris : dans ton placard · Photos : TheMealDB, Pexels')
                    .schema([Html.make(async () => tuilesIngredients(recette.ingredients, await this.images(), await this.photosDeLaRecette()))]),
                ...(astuces.length ? [Grid.make({ default: 1, md: Math.min(astuces.length, 2) }).schema(astuces.map((a) => Callout.make('Astuce').description(a).icon('o-light-bulb').color('info')))] : []),
                Actions.make([
                    Action.make('lire-liste').label('Lire matériel et ingrédients').icon('o-speaker-wave').color('gray').outlined().actionJs(parler(
                        `Matériel : ${recette.ustensiles.join(', ')}. Ingrédients : ${recette.ingredients.map((i) => `${i.quantite} ${i.nom}`.trim()).join(', ')}.`)),
                    Action.make('ecran').label("Garder l'écran allumé").icon('o-sun').color('gray').outlined()
                        .actionJs("navigator.wakeLock && navigator.wakeLock.request('screen');"),
                ]),
            ]);

        const fin = Step.make('Bon appétit').icon('o-face-smile').schema([
            Callout.make('C\'est prêt !').success().description('Quand tu as fini, retire du stock ce que la recette a utilisé.'),
        ]);

        return schema.components([
            Wizard.make([preparation, ...phases, fin]).skippable().persistStepInQueryString('etape')
                .submitAction(Action.make('cuisine').label('Cuisiné : retirer du stock').icon('o-check').color('success').action('cuisine')),
        ]);
    }

    mettreFavori(): Promise<void> { return this.definirAvis('favori'); }
    retirerFavori(): Promise<void> { return this.definirAvis(null); }
    eviter(): Promise<void> { return this.definirAvis('evite'); }

    /** Garde ton avis sur ce plat : il guide les prochains menus de Claude Haiku. */
    private async definirAvis(valeur: 'favori' | 'evite' | null): Promise<void> {
        const repas = this.repas();
        await db('meal_items').where('id', repas.id).update({ preference: valeur });
        Notification.make().success().title(valeur === 'favori' ? 'Ajouté aux favoris' : valeur === 'evite' ? 'Noté : à éviter' : 'Retiré des favoris')
            .body('Claude en tiendra compte pour les prochains menus.').send();
        const { MealItemResource } = await import('../MealItemResource.ts');
        this.redirect(MealItemResource.getUrl('recette', repas.id));
    }

    /** Demande la recette détaillée à Claude Haiku, la garde, puis recharge la page. */
    async preparer(): Promise<void> {
        if (!process.env.ANTHROPIC_API_KEY) return void Notification.make().danger().title('Clé API manquante').body('Ajoute ANTHROPIC_API_KEY dans .env.').send();
        const repas = this.repas();
        const plan = await db('meal_plans').where('id', repas.meal_plan_id).first();
        let personnes = 2;
        try { personnes = Number(JSON.parse(plan?.request ?? '{}').personnes) || 2; } catch { /* demande illisible : 2 personnes */ }
        try {
            const recette = await detaillerRecette(repas, personnes);
            await db('meal_items').where('id', repas.id).update({ recette: JSON.stringify(recette) });
            void photos([...recette.ingredients.map((i) => ({ nom: i.nom, en: i.nom_en, genre: 'ingredient' as const })), ...recette.ustensiles.map((u) => ({ nom: u, genre: 'ustensile' as const }))], 0); // les photos se préparent déjà
            const { MealItemResource } = await import('../MealItemResource.ts');
            this.redirect(MealItemResource.getUrl('recette', repas.id));
        } catch (erreur) {
            Notification.make().danger().title(`Recette impossible (${MODELE})`).body(expliquer(erreur)).send();
        }
    }

    /** « Cuisiné » : retire du stock ce que le repas utilise, une seule fois, et revient au menu. */
    async cuisine(): Promise<void> {
        const repas = this.repas();
        if (!repas.fait) {
            const resultat = await cuisiner({ titre: repas.titre, ingredients_du_stock: liste(repas.stock) });
            await db('meal_items').where('id', repas.id).update({ fait: 1 });
            Notification.make().success().title('Bon appétit !')
                .body(resultat.retires.length ? `Retiré du stock : ${resultat.retires.join(', ')}` : 'Rien à retirer du stock.').send();
            if (resultat.absents.length) Notification.make().warning().title('Pas dans le stock').body(resultat.absents.join(', ')).send();
        }
        const { MealPlanResource } = await import('../MealPlanResource.ts');
        this.redirect(MealPlanResource.getUrl('view', repas.meal_plan_id));
    }
}
