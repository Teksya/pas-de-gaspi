import { Model } from '@navette-js/database';
import { TypeMouvement } from '../enums.ts';
import { Product } from './Product.ts';

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export class StockMovement extends Model {
    static tableName = 'stock_movements';
    static casts = { type: TypeMouvement };
    declare id: number;
    declare product_id: number;
    declare type: string;
    declare quantity: number;
    declare note: string | null;
    declare created_at: string;
    declare product?: Product;
    static get relationMappings() {
        return { product: { relation: Model.BelongsToOneRelation, modelClass: Product, join: { from: 'stock_movements.product_id', to: 'products.id' } } };
    }
    $beforeInsert(): void { (this as any).created_at = (this as any).updated_at = now(); }
    $beforeUpdate(): void { (this as any).updated_at = now(); }
}
