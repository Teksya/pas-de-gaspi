import { Model } from '@navette-js/database';

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export class ShoppingItem extends Model {
    static tableName = 'shopping_items';
    declare id: number;
    declare meal_plan_id: number;
    declare libelle: string;
    declare achete: number | boolean;
    $beforeInsert(): void { (this as any).created_at = (this as any).updated_at = now(); }
    $beforeUpdate(): void { (this as any).updated_at = now(); }
    $formatDatabaseJson(json: Record<string, unknown>) {
        const out = super.$formatDatabaseJson(json);
        if (typeof out.achete === 'boolean') out.achete = out.achete ? 1 : 0;
        return out;
    }
}
