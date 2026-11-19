import { Action } from '@navette-js/actions';
import { ObjectionAdapter, type DataAdapter } from '@navette-js/database';
import { Notification, RelationManager } from '@navette-js/panels';
import type { Schema } from '@navette-js/schemas';
import { IconColumn, SelectColumn, SelectFilter, TernaryFilter, TextColumn, type Table } from '@navette-js/tables';
import { Moment, Preference } from '../../../../enums.ts';
import { MealItem } from '../../../../models/MealItem.ts';
import { MealItemResource } from '../../MealItemResource.ts';
import { cuisiner } from '../../../../services/recettes.ts';
import { formater } from '../../../../services/stock.ts';

const liste = (json: string | null): any[] => { try { return JSON.parse(json ?? '[]'); } catch { return []; } };

// Les repas du menu, un par ligne.
export class MealsRelationManager extends RelationManager {
    static relationship = 'meals';
    static modelLabel = 'repas';
    static pluralModelLabel = 'repas';
    static title = 'Repas';
    static icon = 'o-cake';
    static recordTitleAttribute = 'titre';

    static adapterFor(ownerKey: string): DataAdapter {
        return new ObjectionAdapter(MealItem, { modify: (query) => { query.where('meal_items.meal_plan_id', ownerKey); } });
    }

    static form(schema: Schema): Schema {
        return schema.components([]);
    }

    static table(table: Table): Table {
        return table
            .columns([
                TextColumn.make<MealItem>('jour').label('Jour'),
                TextColumn.make<MealItem>('moment').label('Moment').badge(),
                TextColumn.make<MealItem>('titre').label('Repas').limit(48).tooltip((r) => [r.titre, r.pourquoi].filter(Boolean).join(' - ')).toggleable(false),
                TextColumn.make<MealItem>('duree_min').label('Durée').getStateUsing(({ record }) => (record.duree_min ? `${record.duree_min} min` : ''))
                    .toggleable(true, { isToggledHiddenByDefault: true }),
                TextColumn.make<MealItem>('stock').label('Dans ton stock').limit(32)
                    .getStateUsing(({ record }) => liste(record.stock).map((i) => i.nom).join(', '))
                    .tooltip((r) => liste(r.stock).map((i) => `${i.nom} (${formater(i.quantite, i.unite)})`).join(', ') || null)
                    .toggleable(true, { isToggledHiddenByDefault: true }),
                TextColumn.make<MealItem>('a_acheter').label('À acheter').limit(32)
                    .getStateUsing(({ record }) => liste(record.a_acheter).join(', '))
                    .tooltip((r) => liste(r.a_acheter).join(', ') || null)
                    .toggleable(true, { isToggledHiddenByDefault: true }),
                IconColumn.make<MealItem>('fait').label('Cuisiné').boolean(),
                // `as never` : le type de SelectColumn (Navette beta 9) n'est pas assignable à Column dans la liste des colonnes.
                SelectColumn.make('preference').label('Ton avis').options(Preference).placeholder('Neutre').toggleable(true, { isToggledHiddenByDefault: true }) as never,
            ])
            .filters([
                SelectFilter.make('moment').label('Moment').options(Moment),
                TernaryFilter.make('fait').label('Cuisiné').placeholder('Tous').trueLabel('Déjà cuisinés').falseLabel('À cuisiner'),
                SelectFilter.make('preference').label('Ton avis').options(Preference),
            ])
            .defaultSort('position')
            .paginated(false)
            .recordActions([
                Action.make('recette').label('Recette').icon('m-book-open').color('primary')
                    .url(({ record }) => (record ? MealItemResource.getUrl('recette', (record as MealItem).id) : null)),
                Action.make('source').label("Page d'origine").icon('m-arrow-top-right-on-square').color('gray').openUrlInNewTab()
                    .url(({ record }) => ((record as MealItem | undefined)?.url ?? null)),
                Action.make('cuisine').label('Cuisiné').icon('m-check').color('success')
                    .visible(({ record }) => !(record as MealItem | undefined)?.fait)
                    .requiresConfirmation().modalHeading('Retirer du stock ce que ce repas utilise ?')
                    .modalDescription('Les ingrédients de ton stock cités dans la recette sont retirés, une seule fois.')
                    .action(async ({ record }) => {
                        const repas = record as MealItem;
                        const resultat = await cuisiner({ titre: repas.titre, ingredients_du_stock: liste(repas.stock) });
                        await MealItem.query().findById(repas.id).patch({ fait: true } as any);
                        Notification.make().success().title('Bon appétit !')
                            .body(resultat.retires.length ? `Retiré du stock : ${resultat.retires.join(', ')}` : 'Rien à retirer du stock.').send();
                        if (resultat.absents.length) Notification.make().warning().title('Pas dans le stock').body(resultat.absents.join(', ')).send();
                    }),
            ]);
    }
}
