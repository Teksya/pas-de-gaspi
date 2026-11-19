import { Action } from '@navette-js/actions';
import { ObjectionAdapter } from '@navette-js/database';
import { DatePicker, Select, TextInput } from '@navette-js/forms';
import { EditAction, Notification, Resource } from '@navette-js/panels';
import { type Schema } from '@navette-js/schemas';
import { ImageColumn, SelectFilter, TextColumn, type Table } from '@navette-js/tables';
import { Lieu } from '../../enums.ts';
import { StockItem } from '../../models/StockItem.ts';
import { periode } from '../filtres.ts';
import { entrer, formater, joursRestants, sortirDuLot } from '../../services/stock.ts';

/** Couleur de la date limite : rouge si dépassée ou le jour même, orange sous 3 jours, vert sinon. */
export function couleurDate(date: string | null): string {
    const jours = joursRestants(date);
    if (jours === null) return 'gray';
    return jours <= 0 ? 'danger' : jours <= 3 ? 'warning' : 'success';
}

function libelleDate(date: string | null): string {
    const jours = joursRestants(date);
    if (jours === null) return 'Sans date';
    if (jours < 0) return `Périmé depuis ${-jours} j`;
    if (jours === 0) return 'Aujourd\'hui';
    return jours === 1 ? 'Demain' : `Dans ${jours} j`;
}

const quantiteRequise = TextInput.make('quantity').label('Quantité').numeric().required().minValue(0.01);

// Le stock : un lot = ce qu'il reste d'un emballage, avec sa date limite.
export class StockItemResource extends Resource {
    static slug = 'stock';
    static modelLabel = 'lot';
    static pluralModelLabel = 'lots';
    static navigationLabel = 'Mon stock';
    static navigationIcon = 'o-archive-box';
    static navigationSort = 10;
    static recordTitleAttribute = 'id';
    static adapter = new ObjectionAdapter(StockItem);

    static form(schema: Schema): Schema {
        return schema.components([
            Select.make('product_id').label('Produit').relationship('product', 'name').searchable().preload().required(),
            TextInput.make('quantity').label('Quantité restante').numeric().required().minValue(0.01)
                .helperText('Dans l\'unité du produit (g, ml ou unités).'),
            DatePicker.make('expires_on').label('À consommer avant le'),
            Select.make('location').label('Endroit').options(Lieu).required().default('frigo'),
        ]);
    }

    static table(table: Table<StockItem>): Table<StockItem> {
        return table
            .columns([
                ImageColumn.make<StockItem>('product.image_url').label(''),
                TextColumn.make<StockItem>('product.name').label('Produit').searchable().toggleable(false)
                    .description((lot) => lot.product?.brand ?? ''),
                TextColumn.make<StockItem>('quantity').label('Reste')
                    .getStateUsing(({ record }) => {
                        const unite = record.product?.unit ?? 'unité';
                        const reste = formater(record.quantity, unite);
                        return record.initial_quantity > record.quantity ? `${reste} sur ${formater(record.initial_quantity, unite)}` : reste;
                    }),
                TextColumn.make<StockItem>('expires_on').label('Date limite').sortable().badge()
                    .getStateUsing(({ record }) => libelleDate(record.expires_on))
                    .color((lot) => couleurDate(lot.expires_on))
                    .description((lot) => (lot.expires_on ? String(lot.expires_on).slice(0, 10).split('-').reverse().join('/') : '')),
                TextColumn.make<StockItem>('location').label('Endroit').badge(),
            ])
            .filters([
                SelectFilter.make('echeance').label('Date limite')
                    .options({ perime: 'Périmés', bientot: 'À consommer sous 3 jours', semaine: 'Dans les 7 jours', sans: 'Sans date' })
                    .query((query, data) => {
                        const jour = (decalage: number) => new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
                        if (data.value === 'perime') query.whereNotNull('stock_items.expires_on').where('stock_items.expires_on', '<', jour(0));
                        else if (data.value === 'bientot') query.whereBetween('stock_items.expires_on', [jour(0), jour(3)]);
                        else if (data.value === 'semaine') query.whereBetween('stock_items.expires_on', [jour(0), jour(7)]);
                        else if (data.value === 'sans') query.whereNull('stock_items.expires_on');
                    }),
                SelectFilter.make('location').label('Endroit').options(Lieu),
                SelectFilter.make('product_id').label('Produit').relationship('product', 'name').searchable(),
                periode('stock_items.created_at', 'Ajouté'),
            ])
            .defaultSort('expires_on')
            .recordActions([
                Action.make('utiliser').label('Utiliser').icon('m-minus-circle').color('primary')
                    .modalHeading(({ record }) => `Utiliser « ${record.product?.name ?? 'ce produit'} »`)
                    .modalDescription(({ record }) => `Il reste ${formater(record.quantity, record.product?.unit ?? 'unité')}.`)
                    .modalSubmitActionLabel('Retirer')
                    .schema([quantiteRequise])
                    .fillForm(({ record }) => ({ quantity: record.quantity }))
                    .action(async ({ record, data }) => {
                        const r = await sortirDuLot(Number(record.id), Number(data.quantity));
                        Notification.make().success().title(`${formater(r.retire, record.product?.unit ?? 'unité')} retiré`).send();
                    }),
                Action.make('jeter').label('Jeter').icon('m-trash').color('danger').requiresConfirmation()
                    .modalHeading('Jeter ce lot ?').modalDescription('Tout ce qu\'il reste est retiré du stock et compté comme jeté.')
                    .action(async ({ record }) => {
                        await sortirDuLot(Number(record.id), Number(record.quantity), 'jeté');
                        Notification.make().warning().title('Lot jeté').send();
                    }),
                EditAction.make().iconButton(),
            ]);
    }
}

// Pour les tests et le scanner : ajouter un lot sans passer par le formulaire.
export { entrer };
