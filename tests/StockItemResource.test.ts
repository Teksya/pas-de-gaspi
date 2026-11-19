// Tests du stock, sans navigateur : liste, tri par date limite, sortie partielle depuis l'interface.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { TestAction, actingAs, livewire, setCurrentPanel } from '@navette-js/panels/testing';
import { db, migrate } from '../src/database.ts';
import app from '../src/panels/app.ts';
import { StockItemResource } from '../src/app/resources/StockItemResource.ts';
import { ProductResource } from '../src/app/resources/ProductResource.ts';
import { entrer } from '../src/services/stock.ts';

let riz: number;
before(async () => {
    await migrate();
    const [adminId] = await db('users').insert({ name: 'Ada', email: 'ada@example.test', password: '-', role: 'admin' });
    setCurrentPanel(app);
    actingAs({ id: adminId, name: 'Ada', email: 'ada@example.test' });
    [riz] = await db('products').insert({ name: 'Riz basmati', brand: 'Tipiak', unit: 'g', package_size: 1000, nutriscore: 'A', source: 'manuel' });
});
after(() => db.destroy());

test('le stock liste les lots, avec le produit', async () => {
    await entrer(riz, 1000, '2027-06-30', 'placard');
    const lot = await db('stock_items').where('product_id', riz).first();
    await livewire(StockItemResource.getPages().index)
        .assertOk()
        .assertCanSeeTableRecords([lot.id])
        .assertSee('Riz basmati');
});

test('« Utiliser » retire une quantité partielle et garde le reste', async () => {
    const lot = await db('stock_items').where('product_id', riz).first();
    await livewire(StockItemResource.getPages().index)
        .callAction(TestAction.make('utiliser').table(lot.id), { quantity: 250 })
        .assertNotified();
    assert.equal((await db('stock_items').where('id', lot.id).first()).quantity, 750);
    assert.equal((await db('stock_movements').where({ product_id: riz, type: 'sortie' }).first()).quantity, 250);
});

test('« Jeter » vide le lot et l\'historique garde la trace', async () => {
    const lot = await db('stock_items').where('product_id', riz).first();
    await livewire(StockItemResource.getPages().index).callAction(TestAction.make('jeter').table(lot.id)).assertNotified();
    assert.equal(await db('stock_items').where('product_id', riz).first(), undefined);
    assert.equal((await db('stock_movements').where({ product_id: riz, type: 'jeté' }).first()).quantity, 750);
});

test('le catalogue refuse un code-barres invalide', async () => {
    await livewire(ProductResource.getPages().create)
        .fillForm({ name: 'Test', barcode: 'abc', unit: 'g', package_size: 100 })
        .call('create')
        .assertHasFormErrors(['barcode']);
});
