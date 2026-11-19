import type { Knex } from '@navette-js/database';

// Un lot en stock : ce qu'il reste d'un emballage entamé ou non, avec sa date limite.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('stock_items', (table) => {
        table.increments('id');
        table.integer('product_id').unsigned().notNullable().references('id').inTable('products').onDelete('CASCADE');
        table.float('quantity').notNullable();
        table.float('initial_quantity').notNullable();
        table.date('expires_on').nullable();
        table.string('location').notNullable().defaultTo('frigo');
        table.timestamps();
    });
}
