import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';
import { Lieu } from '../enums.ts';
import { Product } from './Product.ts';

export class StockItem extends Model {
    static tableName = 'stock_items';
    static casts = { location: Lieu };
    declare id: number;
    declare product_id: number;
    declare quantity: number;
    declare initial_quantity: number;
    declare expires_on: string | null;
    declare location: string;
    declare product?: Product;
    static get relationMappings() {
        return { product: { relation: Model.BelongsToOneRelation, modelClass: Product, join: { from: 'stock_items.product_id', to: 'products.id' } } };
    }
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
}
