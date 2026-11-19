import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';

export class MealPlan extends Model {
    static tableName = 'meal_plans';
    declare id: number;
    declare title: string;
    declare request: string;
    declare result: string;
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
}
