import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';
import { CategorieMateriel } from '../enums.ts';

export class Equipment extends Model {
    static tableName = 'equipments';
    static casts = { category: CategorieMateriel };
    declare id: number;
    declare name: string;
    declare category: string;
    declare notes: string | null;
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
}
