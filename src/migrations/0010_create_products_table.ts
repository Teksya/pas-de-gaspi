import type { Knex } from '@navette-js/database';

// Le catalogue : un produit = une référence (code-barres), comme sur son emballage.
export async function up(db: Knex): Promise<void> {
    await db.schema.createTable('products', (table) => {
        table.increments('id');
        table.string('barcode').nullable().unique();
        table.string('name').notNullable();
        table.string('brand').nullable();
        table.string('image_url', 500).nullable();
        // Unité de comptage du stock : g, ml ou unité. package_size = contenu d'un emballage dans cette unité.
        table.string('unit').notNullable().defaultTo('unité');
        table.float('package_size').notNullable().defaultTo(1);
        table.string('package_label').nullable();
        table.string('nutriscore', 1).nullable();
        table.integer('nova_group').nullable();
        table.string('ecoscore', 1).nullable();
        table.text('ingredients').nullable();
        table.text('allergens').nullable();
        table.text('traces').nullable();
        table.text('categories').nullable();
        table.text('nutriments').nullable();
        table.string('source').notNullable().defaultTo('manuel');
        table.timestamps();
    });
}
