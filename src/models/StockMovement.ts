import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';
import { TypeMouvement } from '../enums.ts';
import { Product } from './Product.ts';

export class StockMovement extends Model {
    static tableName = 'stock_movements';
    static casts = { type: TypeMouvement };
    declare id: number;
    declare product_id: number;
    declare type: string;
    declare quantity: number;
    declare note: string | null;
    declare product?: Product;
    static get relationMappings() {
        return { product: { relation: Model.BelongsToOneRelation, modelClass: Product, join: { from: 'stock_movements.product_id', to: 'products.id' } } };
    }
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
}
