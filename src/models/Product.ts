import { now } from '../horodatage.ts';
import { Model } from '@navette-js/database';
import { Nova, NutriScore, Preference, Unite } from '../enums.ts';

export class Product extends Model {
    static tableName = 'products';
    static casts = { preference: Preference, unit: Unite, nutriscore: NutriScore, ecoscore: NutriScore, nova_group: Nova };
    declare id: number;
    declare barcode: string | null;
    declare name: string;
    declare brand: string | null;
    declare image_url: string | null;
    declare unit: string;
    declare package_size: number;
    declare package_label: string | null;
    declare nutriscore: string | null;
    declare nova_group: number | null;
    declare ecoscore: string | null;
    declare ingredients: string | null;
    declare allergens: string | null;
    declare traces: string | null;
    declare categories: string | null;
    declare nutriments: string | null;
    declare source: string;
    declare preference: string | null;
    declare created_at: string;
    declare updated_at: string;
    $beforeInsert(): void { this.created_at = this.updated_at = now(); }
    $beforeUpdate(): void { this.updated_at = now(); }
}
