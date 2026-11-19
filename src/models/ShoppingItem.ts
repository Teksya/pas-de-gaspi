import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';

export class ShoppingItem extends Model {
    static tableName = 'shopping_items';
    declare id: number;
    declare meal_plan_id: number;
    declare libelle: string;
    declare achete: number | boolean;
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
    $formatDatabaseJson(json: Record<string, unknown>) {
        const out = super.$formatDatabaseJson(json);
        if (typeof out.achete === 'boolean') out.achete = out.achete ? 1 : 0;
        return out;
    }
}
