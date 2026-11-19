import { ObjectionAdapter, type DataAdapter } from '@navette-js/database';
import { RelationManager } from '@navette-js/panels';
import type { Schema } from '@navette-js/schemas';
import { TernaryFilter, TextColumn, ToggleColumn, type Table } from '@navette-js/tables';
import { ShoppingItem } from '../../../../models/ShoppingItem.ts';

// La liste de courses du menu : on coche ce qui est acheté.
export class ShoppingRelationManager extends RelationManager {
    static relationship = 'courses';
    static modelLabel = 'article';
    static pluralModelLabel = 'articles';
    static title = 'Liste de courses';
    static icon = 'o-shopping-cart';
    static recordTitleAttribute = 'libelle';

    static adapterFor(ownerKey: string): DataAdapter {
        return new ObjectionAdapter(ShoppingItem, { modify: (query) => { query.where('shopping_items.meal_plan_id', ownerKey); } });
    }

    static form(schema: Schema): Schema {
        return schema.components([]);
    }

    static table(table: Table): Table {
        return table
            .columns([
                TextColumn.make<ShoppingItem>('libelle').label('À acheter').searchable().toggleable(false),
                ToggleColumn.make<ShoppingItem>('achete').label('Acheté').onColor('success'),
            ])
            .filters([TernaryFilter.make('achete').label('Acheté').placeholder('Tous').trueLabel('Déjà acheté').falseLabel('Reste à acheter')])
            .defaultSort('achete')
            .paginated(false);
    }
}
