import type { Knex } from '@navette-js/database';

// Les goûts : un aliment ou un plat peut être « favori » ou « à éviter », pour guider les menus de Claude Haiku.
export async function up(db: Knex): Promise<void> {
    await db.schema.alterTable('products', (table) => {
        table.string('preference').nullable();
    });
    await db.schema.alterTable('meal_items', (table) => {
        table.string('preference').nullable();
    });
}
