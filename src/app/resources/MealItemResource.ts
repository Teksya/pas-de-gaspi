import { ObjectionAdapter } from '@navette-js/database';
import { Resource } from '@navette-js/panels';
import type { Schema } from '@navette-js/schemas';
import { Action } from '@navette-js/actions';
import { SelectColumn, SelectFilter, TernaryFilter, TextColumn, type Table } from '@navette-js/tables';
import { Moment, Preference } from '../../enums.ts';
import { MealItem } from '../../models/MealItem.ts';
import { RecettePage } from './MealItem/RecettePage.ts';

// Les plats préférés (ou à éviter) : on y retrouve les repas notés, et Claude Haiku s'en sert pour deviner tes goûts.
export class MealItemResource extends Resource {
    static slug = 'repas';
    static modelLabel = 'plat';
    static pluralModelLabel = 'plats';
    static navigationLabel = 'Plats préférés';
    static navigationIcon = 'o-heart';
    static navigationSort = 3;
    static recordTitleAttribute = 'titre';
    static adapter = new ObjectionAdapter(MealItem);
    static policy = { create: () => false, update: () => false, delete: () => false, deleteAny: () => false };
    static relatedPages = { recette: RecettePage };

    static form(schema: Schema): Schema {
        return schema.components([]);
    }

    static table(table: Table): Table {
        return table
            .columns([
                TextColumn.make<MealItem>('titre').label('Plat').searchable().wrap().toggleable(false),
                // `as never` : le type de SelectColumn (Navette beta 9) n'est pas assignable à Column dans la liste des colonnes.
                SelectColumn.make('preference').label('Ton avis').options(Preference) as never,
                TextColumn.make<MealItem>('moment').label('Moment').badge(),
                TextColumn.make<MealItem>('jour').label('Jour').toggleable(true, { isToggledHiddenByDefault: true }),
            ])
            // Par défaut, seuls les plats notés (favoris ou à éviter) : les autres restent accessibles via le filtre.
            .filters([TernaryFilter.make('avis').label('Plats avec un avis').placeholder('Tous les plats').trueLabel('Notés').falseLabel('Sans avis').default(true)
                .queries({ true: (q) => q.whereNotNull('meal_items.preference'), false: (q) => q.whereNull('meal_items.preference'), blank: (q) => q }),
                SelectFilter.make('preference').label('Ton avis').options(Preference), SelectFilter.make('moment').label('Moment').options(Moment)])
            .defaultSort('titre')
            .recordUrl(null)
            .recordActions([
                Action.make('recette').label('Recette').icon('m-book-open').color('primary')
                    .url(({ record }) => (record ? MealItemResource.getUrl('recette', (record as MealItem).id) : null)),
            ]);
    }
}
