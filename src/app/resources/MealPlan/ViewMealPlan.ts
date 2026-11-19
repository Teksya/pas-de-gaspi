import { TextEntry } from '@navette-js/infolists';
import { ViewRecord } from '@navette-js/panels';
import { Callout, Grid, Section, type Schema } from '@navette-js/schemas';
import { MealPlan } from '../../../models/MealPlan.ts';
import { decouperConseils } from '../../../services/recettes.ts';

/** Chaque conseil devient une carte avec son icône et sa couleur, selon ce dont il parle. */
const CATEGORIES: { motif: RegExp; titre: string; icone: string; couleur: string }[] = [
    { motif: /p[ée]rim|jeter|jet[ée]|aujourd|demain|date limite|rapidement|vite/i, titre: 'À consommer vite', icone: 'o-clock', couleur: 'warning' },
    { motif: /cong[éèe]l|surgel/i, titre: 'À congeler', icone: 'o-cube', couleur: 'info' },
    { motif: /course|acheter|achat|manque/i, titre: 'Courses', icone: 'o-shopping-cart', couleur: 'primary' },
    { motif: /sant[ée]|l[ée]ger|[ée]quilibr|prot[ée]ine|l[ée]gume|sel|sucre|gras/i, titre: 'Équilibre', icone: 'o-heart', couleur: 'success' },
];
export const categorie = (conseil: string) => CATEGORIES.find((c) => c.motif.test(conseil)) ?? { titre: 'Astuce', icone: 'o-light-bulb', couleur: 'gray' };

const resume = (plan: MealPlan) => {
    try {
        const d = JSON.parse(plan.request);
        return `${d.jours} jour${d.jours > 1 ? 's' : ''} · ${d.personnes} personne${d.personnes > 1 ? 's' : ''} · ${d.repas}`;
    } catch { return ''; }
};

/** La page d'un menu : ses infos, puis les conseils en cartes colorées. */
export class ViewMealPlan extends ViewRecord {
    getHeading(): string {
        return (this._record as MealPlan).title;
    }

    infolistSchema(schema: Schema): Schema {
        const plan = this._record as MealPlan;
        let conseils: string[] = [];
        try { conseils = decouperConseils(JSON.parse(plan.result).conseils); } catch { /* aucun conseil lisible */ }
        return schema.components([
            Section.make('Ce menu').icon('o-calendar-days').columns(3).columnSpanFull().schema([
                TextEntry.make('title').label('Menu').state(() => plan.title),
                TextEntry.make('request').label('Demande').state(() => resume(plan)),
                TextEntry.make('created_at').label('Créé le').state(() => plan.created_at).dateTime('d/m/Y H:i').timezone('Europe/Paris'),
            ]),
            ...(conseils.length ? [Section.make('Conseils').icon('o-light-bulb').columnSpanFull().schema([
                Grid.make({ default: 1, md: 2, xl: 3 }).schema(conseils.map((texte) => {
                    const c = categorie(texte);
                    return Callout.make(c.titre).description(texte).icon(c.icone).color(c.couleur);
                })),
            ])] : []),
        ]);
    }
}
