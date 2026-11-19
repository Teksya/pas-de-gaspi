import { Model } from '@navette-js/database';
import { Moment, Preference } from '../enums.ts';

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export class MealItem extends Model {
    static tableName = 'meal_items';
    static casts = { moment: Moment, preference: Preference };
    declare id: number;
    declare meal_plan_id: number;
    declare position: number;
    declare jour: string;
    declare moment: string;
    declare titre: string;
    declare url: string | null;
    declare source: string | null;
    declare duree_min: number | null;
    declare pourquoi: string | null;
    declare stock: string | null;
    declare a_acheter: string | null;
    declare recette: string | null;
    declare preference: string | null;
    declare fait: number | boolean;
    $beforeInsert(): void { (this as any).created_at = (this as any).updated_at = now(); }
    $beforeUpdate(): void { (this as any).updated_at = now(); }
    $formatDatabaseJson(json: Record<string, unknown>) {
        const out = super.$formatDatabaseJson(json);
        if (typeof out.fait === 'boolean') out.fait = out.fait ? 1 : 0;
        return out;
    }
}
