import { Action } from '@navette-js/actions';
import { ObjectionAdapter } from '@navette-js/database';
import { Select, Textarea, TextInput } from '@navette-js/forms';
import { TextEntry } from '@navette-js/infolists';
import { Notification, Resource } from '@navette-js/panels';
import { Section, type Schema } from '@navette-js/schemas';
import { TextColumn, type Table } from '@navette-js/tables';
import { NombreDeJours, RepasParJour } from '../../enums.ts';
import { MealPlan } from '../../models/MealPlan.ts';
import { enregistrerMenu, expliquer, MODELE, proposerMenu, SITES_DE_CONFIANCE, type Demande } from '../../services/recettes.ts';
import { periode } from '../filtres.ts';
import { ViewMealPlan } from './MealPlan/ViewMealPlan.ts';
import { MealsRelationManager } from './MealPlan/RelationManagers/MealsRelationManager.ts';
import { ShoppingRelationManager } from './MealPlan/RelationManagers/ShoppingRelationManager.ts';

const resume = (menu: MealPlan) => {
    try {
        const d = JSON.parse(menu.request);
        return `${d.jours} jour${d.jours > 1 ? 's' : ''} · ${d.personnes} personne${d.personnes > 1 ? 's' : ''} · ${d.repas}`;
    } catch { return ''; }
};

// Les menus de la semaine, composés par Claude Haiku avec ce qu'il y a dans le stock.
export class MealPlanResource extends Resource {
    static slug = 'recettes';
    static modelLabel = 'menu';
    static pluralModelLabel = 'menus';
    static navigationLabel = 'Recettes';
    static navigationIcon = 'o-book-open';
    static navigationSort = 2;
    static recordTitleAttribute = 'title';
    static hasViewPage = true;
    static adapter = new ObjectionAdapter(MealPlan);
    static policy = { create: () => false, update: () => false };
    static pages = { view: ViewMealPlan };
    static relations = [MealsRelationManager, ShoppingRelationManager];

    static listHeaderActions = () => [
        Action.make('proposer').label('Proposer un menu').icon('o-sparkles').color('primary')
            .modalHeading('Proposer un menu')
            .modalDescription(`${MODELE} cherche de vraies recettes (${SITES_DE_CONFIANCE.slice(0, 3).join(', ')}...) avec ton stock, en commençant par ce qui périme. Compte une à deux minutes.`)
            .modalSubmitActionLabel('Chercher des recettes')
            .schema([
                Select.make('jours').label('Pour combien de jours ?').options(NombreDeJours).default('5').required(),
                TextInput.make('personnes').label('Pour combien de personnes ?').default('2').required().inputMode('numeric')
                    .regex(/^[1-9]\d?$/).validationMessages({ regex: 'Un nombre entre 1 et 99.' }),
                Select.make('repas').label('Quels repas ?').options(RepasParJour).default('midi et soir').required(),
                Textarea.make('contraintes').label('Envies ou contraintes (facultatif)').rows(2).maxLength(400)
                    .placeholder('Sans porc, plutôt léger, 30 minutes maximum...'),
            ])
            .action(async ({ data, livewire }) => {
                if (!process.env.ANTHROPIC_API_KEY) {
                    return void Notification.make().danger().title('Clé API manquante').body('Ajoute ANTHROPIC_API_KEY dans .env.').send();
                }
                const demande: Demande = {
                    jours: Math.min(7, Math.max(1, Number(data.jours) || 5)), personnes: Number(data.personnes) || 2,
                    repas: RepasParJour.has(String(data.repas)) ? (String(data.repas) as Demande['repas']) : 'midi et soir',
                    contraintes: String(data.contraintes ?? '').slice(0, 400),
                };
                try {
                    const id = await enregistrerMenu(await proposerMenu(demande), demande);
                    Notification.make().success().title('Menu prêt').send();
                    (livewire as any).redirect(MealPlanResource.getUrl('view', id));
                } catch (erreur) {
                    Notification.make().danger().title(`Menu impossible (${MODELE})`).body(expliquer(erreur)).send();
                }
            }),
    ];

    static form(schema: Schema): Schema {
        return schema.components([]);
    }

    static infolist(schema: Schema): Schema {
        return schema.components([
            Section.make('Ce menu').icon('o-calendar-days').columns(3).columnSpanFull().schema([
                TextEntry.make('title').label('Titre'),
                TextEntry.make('request').label('Demande').state(({ record }) => resume(record as MealPlan)),
                TextEntry.make('created_at').label('Créé le').dateTime('d/m/Y H:i').timezone('Europe/Paris'),
                TextEntry.make('result').label('Conseils').columnSpanFull().icon('o-light-bulb')
                    .state(({ record }) => { try { return JSON.parse((record as MealPlan).result).conseils || null; } catch { return null; } })
                    .placeholder('Aucun conseil'),
            ]),
        ]);
    }

    static table(table: Table<MealPlan>): Table<MealPlan> {
        return table
            .columns([
                TextColumn.make<MealPlan>('title').label('Menu').searchable().sortable().toggleable(false),
                TextColumn.make<MealPlan>('request').label('Demande').getStateUsing(({ record }) => resume(record)),
                TextColumn.make<MealPlan>('created_at').label('Créé le').dateTime('d/m/Y H:i').timezone('Europe/Paris').sortable(),
            ])
            .filters([periode('meal_plans.created_at', 'Créé')])
            .defaultSort('created_at', 'desc');
    }
}
