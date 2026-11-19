import { Model } from '@navette-js/database';
import { CategorieMateriel } from '../enums.ts';

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

export class Equipment extends Model {
    static tableName = 'equipments';
    static casts = { category: CategorieMateriel };
    declare id: number;
    declare name: string;
    declare category: string;
    declare notes: string | null;
    $beforeInsert(): void { (this as any).created_at = (this as any).updated_at = now(); }
    $beforeUpdate(): void { (this as any).updated_at = now(); }
}
