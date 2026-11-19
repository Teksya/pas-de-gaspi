import { ObjectionAdapter } from '@navette-js/database';
import { Resource } from '@navette-js/panels';
import { type Schema } from '@navette-js/schemas';
import { SelectFilter, TextColumn, type Table } from '@navette-js/tables';
import { TypeMouvement } from '../../enums.ts';
import { StockMovement } from '../../models/StockMovement.ts';
import { periode } from '../filtres.ts';
import { formater } from '../../services/stock.ts';

// L'historique des entrées et sorties : en lecture seule.
export class StockMovementResource extends Resource {
    static slug = 'historique';
    static modelLabel = 'mouvement';
    static pluralModelLabel = 'mouvements';
    static navigationLabel = 'Historique';
    static navigationIcon = 'o-clock';
    static navigationSort = 40;
    static adapter = new ObjectionAdapter(StockMovement);
    static policy = { create: () => false, update: () => false, delete: () => false, deleteAny: () => false };

    static form(schema: Schema): Schema {
        return schema.components([]);
    }

    static table(table: Table<StockMovement>): Table<StockMovement> {
        return table
            .columns([
                TextColumn.make<StockMovement>('created_at').label('Quand').dateTime('d/m/Y H:i').timezone('Europe/Paris').sortable(),
                TextColumn.make<StockMovement>('product.name').label('Produit').searchable().toggleable(false),
                TextColumn.make<StockMovement>('type').label('Type').badge(),
                TextColumn.make<StockMovement>('quantity').label('Quantité')
                    .getStateUsing(({ record }) => formater(record.quantity, record.product?.unit ?? 'unité')),
            ])
            .filters([
                SelectFilter.make('type').label('Type').options(TypeMouvement),
                SelectFilter.make('product_id').label('Produit').relationship('product', 'name').searchable(),
                periode('stock_movements.created_at', 'Date'),
            ])
            .defaultSort('created_at', 'desc')
            .recordUrl(null);
    }
}
