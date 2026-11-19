import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';

export class User extends Model {
    static tableName = 'users';
    declare id: number;
    declare name: string;
    declare email: string;
    declare role: string;
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
}
