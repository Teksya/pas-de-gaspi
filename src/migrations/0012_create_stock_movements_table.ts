import type { Knex } from '@navette-js/database';

// L'historique : chaque entrée ou sortie de stock, même quand le lot a disparu.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('stock_movements', (table) => {
        table.increments('id');
        table.integer('product_id').unsigned().notNullable().references('id').inTable('products').onDelete('CASCADE');
        table.string('type').notNullable(); // entrée | sortie | jeté
        table.float('quantity').notNullable();
        table.string('note').nullable();
        table.timestamps();
    });
}
