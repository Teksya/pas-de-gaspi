import { Model } from '@navette-js/database';

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export class MealPlan extends Model {
    static tableName = 'meal_plans';
    declare id: number;
    declare title: string;
    declare request: string;
    declare result: string;
    declare created_at: string;
    $beforeInsert(): void { (this as any).created_at = (this as any).updated_at = now(); }
    $beforeUpdate(): void { (this as any).updated_at = now(); }
}
