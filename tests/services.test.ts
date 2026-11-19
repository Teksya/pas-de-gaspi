// Tests de la logique pure et du stock : `npm test`.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { db, migrate } from '../src/database.ts';
import { codeValide, conditionnement, convertir } from '../src/services/openfoodfacts.ts';
import { enStock, entrer, formater, joursRestants, sortir, sortirDuLot } from '../src/services/stock.ts';

let pates: number;
before(async () => {
    await migrate();
    [pates] = await db('products').insert({ name: 'Pâtes', unit: 'g', package_size: 500, source: 'manuel' });
});
after(() => db.destroy());

test('codes-barres : 8 à 14 chiffres seulement', () => {
    assert.equal(codeValide('3017620422003'), true);
    assert.equal(codeValide('12345'), false);
    assert.equal(codeValide('30176204220a3'), false);
    assert.equal(codeValide(3017620422003), false);
});

test('conditionnement : g, kg, cl, l, libellé et repli à l\'unité', () => {
    assert.deepEqual(conditionnement(500, 'g', null), { unit: 'g', size: 500 });
    assert.deepEqual(conditionnement(1.5, 'kg', null), { unit: 'g', size: 1500 });
    assert.deepEqual(conditionnement(33, 'cl', null), { unit: 'ml', size: 330 });
    assert.deepEqual(conditionnement(undefined, undefined, '1,5 L'), { unit: 'ml', size: 1500 });
    assert.deepEqual(conditionnement(undefined, undefined, '4 pots'), { unit: 'unité', size: 1 });
});

test('conversion Open Food Facts : nutri-score, allergènes en français', () => {
    const p = convertir('3017620422003', {
        product_name_fr: 'Pâte à tartiner', brands: 'Nutella, Ferrero', nutriscore_grade: 'e', nova_group: 4,
        allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans'], traces_tags: ['fr:gluten'],
        product_quantity: '400', product_quantity_unit: 'g', nutriments: { 'energy-kcal_100g': 539, sugars_100g: 56.3 },
    });
    assert.equal(p.name, 'Pâte à tartiner');
    assert.equal(p.brand, 'Nutella');
    assert.equal(p.nutriscore, 'E');
    assert.equal(p.allergens, 'lait, fruits à coque, soja');
    assert.equal(p.traces, 'gluten');
    assert.equal(p.package_size, 400);
    assert.equal(JSON.parse(p.nutriments!).sucres, 56.3);
});

test('une sortie partielle vide les pâtes petit à petit, le lot le plus ancien d\'abord', async () => {
    await entrer(pates, 500, '2026-12-31');
    await entrer(pates, 500, '2026-12-01');
    assert.equal(await enStock(pates), 1000);
    assert.deepEqual(await sortir(pates, 150), { retire: 150, manque: 0, lots: 1 });
    const lots = await db('stock_items').where('product_id', pates).orderBy('expires_on');
    assert.equal(lots[0].quantity, 350); // le lot du 1er décembre est entamé
    assert.equal(lots[1].quantity, 500); // celui du 31 est intact
    assert.deepEqual(await sortir(pates, 600), { retire: 600, manque: 0, lots: 2 }); // finit le 1er lot, entame le 2e
    assert.equal(await enStock(pates), 250);
    assert.deepEqual(await sortir(pates, 400), { retire: 250, manque: 150, lots: 1 }); // plus que 250 en stock
    assert.equal(await enStock(pates), 0);
});

test('mêmes date et endroit : les entrées s\'additionnent dans un seul lot', async () => {
    await entrer(pates, 200, '2027-01-15');
    await entrer(pates, 300, '2027-01-15');
    const lots = await db('stock_items').where('product_id', pates);
    assert.equal(lots.length, 1);
    assert.equal(lots[0].quantity, 500);
    const r = await sortirDuLot(lots[0].id, 120, 'jeté');
    assert.equal(r.retire, 120);
    assert.equal((await db('stock_items').where('id', lots[0].id).first()).quantity, 380);
    assert.equal((await db('stock_movements').where({ product_id: pates, type: 'jeté' }).first()).quantity, 120);
});

test('quantité invalide refusée', async () => {
    await assert.rejects(() => entrer(pates, 0, null), /positive/);
    await assert.rejects(() => sortir(pates, -3), /positive/);
});

test('jours restants et quantités lisibles', () => {
    const ref = new Date(2026, 10, 18);
    assert.equal(joursRestants('2026-11-18', ref), 0);
    assert.equal(joursRestants('2026-11-20', ref), 2);
    assert.equal(joursRestants('2026-11-15', ref), -3);
    assert.equal(joursRestants(null, ref), null);
    assert.equal(formater(1500, 'g'), '1,5 kg');
    assert.equal(formater(350, 'g'), '350 g');
    assert.equal(formater(1, 'unité'), '1 unité');
    assert.equal(formater(3, 'unité'), '3 unités');
});
