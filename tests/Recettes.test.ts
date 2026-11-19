// Tests des menus : consigne, lecture sécurisée de la réponse, tableaux de repas et de courses, sans appeler l'API.
import './setup.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { TestAction, actingAs, livewire, setCurrentPanel } from '@navette-js/panels/testing';
import { db, migrate } from '../src/database.ts';
import app from '../src/panels/app.ts';
import { MealPlanResource } from '../src/app/resources/MealPlanResource.ts';
import { MealsRelationManager } from '../src/app/resources/MealPlan/RelationManagers/MealsRelationManager.ts';
import { ShoppingRelationManager } from '../src/app/resources/MealPlan/RelationManagers/ShoppingRelationManager.ts';
import { categorie } from '../src/app/resources/MealPlan/ViewMealPlan.ts';
import { consigne, decouperConseils, cuisiner, detaillerRecette, enregistrerMenu, lienSur, lireMenu, lireRecette, MODELE, nomDuMenu, preferences, proposerMenu, resumeDuStock, SITES_DE_CONFIANCE } from '../src/services/recettes.ts';
import { MealItemResource } from '../src/app/resources/MealItemResource.ts';
import { RecettePage } from '../src/app/resources/MealItem/RecettePage.ts';
import { entrer } from '../src/services/stock.ts';

const MENU = {
    titre: 'Menu anti-gaspi',
    jours: [{ jour: 'Lundi', repas: [{
        moment: 'soir', titre: 'Pâtes au thon', url: 'https://www.750g.com/pates-au-thon-r12345.htm', source: '750g', duree_min: 20,
        ingredients_du_stock: [{ nom: 'Spaghetti', quantite: 200, unite: 'g' }, { nom: 'Produit fantôme', quantite: 1, unite: 'unité' }],
        a_acheter: ['thon', 'tomates'], pourquoi: 'Les pâtes périment bientôt.',
    }] }],
    courses: ['thon', 'citron'], conseils: ['Congèle le reste des pâtes.', 'Le thon se garde 2 jours au frais.'],
};
const DEMANDE = { jours: 1, personnes: 2, repas: 'soir' as const, contraintes: '' };

let pates: number;
before(async () => {
    await migrate();
    const [id] = await db('users').insert({ name: 'Ada', email: 'ada@example.test', password: '-', role: 'admin' });
    setCurrentPanel(app);
    actingAs({ id, name: 'Ada', email: 'ada@example.test' });
    [pates] = await db('products').insert({ name: 'Spaghetti', brand: 'Panzani', unit: 'g', package_size: 500, allergens: 'gluten', source: 'manuel' });
    await entrer(pates, 500, '2026-11-20');
});
after(() => db.destroy());

test('le stock est résumé pour Claude, avec ce qui périme et les allergènes', async () => {
    const { texte, produits } = await resumeDuStock();
    assert.equal(produits, 1);
    assert.match(texte, /Spaghetti \(Panzani\) : 500 g/);
    assert.match(texte, /gluten/);
    const { systeme, question } = consigne({ jours: 3, personnes: 2, repas: 'soir', contraintes: 'sans porc' }, texte);
    assert.match(systeme, /750g\.com/);
    assert.match(systeme, /N'invente jamais une URL/);
    assert.match(question, /3 jours, 2 personnes, soir/);
    assert.match(question, /sans porc/);
});

test('seuls les liens https des sites de confiance sont gardés', () => {
    assert.equal(lienSur('https://www.750g.com/recettes/x.htm'), 'https://www.750g.com/recettes/x.htm');
    assert.equal(lienSur('https://cuisine.journaldesfemmes.fr/x'), 'https://cuisine.journaldesfemmes.fr/x');
    assert.equal(lienSur('https://www.marmiton.org/x'), null); // Marmiton bloque le robot d'Anthropic
    assert.equal(lienSur('http://www.750g.com/x'), null);
    assert.equal(lienSur('https://750g.com.evil.test/x'), null);
    assert.equal(lienSur('javascript:alert(1)'), null);
    assert.equal(lienSur(null), null);
});

test('la réponse est lue même entourée de texte, et nettoyée', () => {
    const menu = lireMenu(`Voici le menu :\n\`\`\`json\n${JSON.stringify({ ...MENU, titre: 'x'.repeat(500) })}\n\`\`\``);
    assert.equal(menu.titre.length, 120);
    assert.equal(menu.jours[0].repas[0].url, 'https://www.750g.com/pates-au-thon-r12345.htm');
    const piege = lireMenu(JSON.stringify({ jours: [{ jour: 'Mardi', repas: [{ titre: 'Test', url: 'https://evil.test/x', ingredients_du_stock: [{ nom: 'Riz', quantite: -4, unite: 'g' }] }] }] }));
    assert.equal(piege.jours[0].repas[0].url, null);
    assert.deepEqual(piege.jours[0].repas[0].ingredients_du_stock, []);
    assert.throws(() => lireMenu('pas de json'), /pas de menu/);
    assert.throws(() => lireMenu('{"jours": []}'), /vide/);
});

test('proposerMenu interroge Haiku avec la recherche web limitée, et suit pause_turn', async () => {
    const appels: any[] = [];
    const reponses = [
        { stop_reason: 'pause_turn', content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: {} }] },
        { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(MENU), citations: null }] },
    ];
    const faux: any = { messages: { create: async (p: any) => { appels.push(structuredClone(p)); return reponses.shift(); } } };
    const menu = await proposerMenu(DEMANDE, faux);
    assert.equal(menu.jours[0].repas[0].titre, 'Pâtes au thon');
    assert.equal(appels.length, 2);
    assert.equal(appels[0].model, MODELE);
    assert.equal(appels[0].tools[0].type, 'web_search_20250305');
    assert.deepEqual(appels[0].tools[0].allowed_domains, SITES_DE_CONFIANCE);
    assert.equal(appels[1].messages.length, 2); // la question, puis ce que Claude avait déjà produit
});

test('un refus ou une réponse coupée donnent une erreur claire', async () => {
    const fauxRefus: any = { messages: { create: async () => ({ stop_reason: 'refusal', content: [] }) } };
    await assert.rejects(() => proposerMenu(DEMANDE, fauxRefus), /refusé/);
    const fauxCoupe: any = { messages: { create: async () => ({ stop_reason: 'max_tokens', content: [] }) } };
    await assert.rejects(() => proposerMenu({ ...DEMANDE, jours: 7 }, fauxCoupe), /coupée/);
});

test('un menu enregistré donne un tableau de repas et une liste de courses sans doublon', async () => {
    const id = await enregistrerMenu(lireMenu(JSON.stringify(MENU)), DEMANDE);
    assert.equal((await db('meal_items').where('meal_plan_id', id)).length, 1);
    const courses = (await db('shopping_items').where('meal_plan_id', id).orderBy('id')).map((c: any) => c.libelle);
    assert.deepEqual(courses, ['thon', 'citron', 'tomates']);
    const repas = await db('meal_items').where('meal_plan_id', id).first();
    assert.equal(repas.moment, 'soir');
    assert.equal(repas.fait, 0);
});

test('« Cuisiné » retire du stock ce qui y est, et signale ce qui manque', async () => {
    const r = await cuisiner(lireMenu(JSON.stringify(MENU)).jours[0].repas[0]);
    assert.deepEqual(r.retires, ['Spaghetti (200 g)']);
    assert.deepEqual(r.absents, ['Produit fantôme']);
    assert.equal((await db('stock_items').where('product_id', pates).first()).quantity, 300);
});

test('chaque menu a un nom unique, même si Claude donne toujours le même titre', async () => {
    const menu = lireMenu(JSON.stringify(MENU));
    const quand = new Date(2026, 10, 18, 11, 10);
    assert.equal(nomDuMenu(menu, quand), '18/11 à 11h10 · Pâtes au thon');
    assert.equal(nomDuMenu(menu, quand, ['18/11 à 11h10 · Pâtes au thon']), '18/11 à 11h10 · Pâtes au thon (2)');
    const a = await enregistrerMenu(menu, DEMANDE);
    const b = await enregistrerMenu(menu, DEMANDE);
    const titres = (await db('meal_plans').whereIn('id', [a, b]).pluck('title')) as string[];
    assert.equal(new Set(titres).size, 2);
    assert.ok(titres.every((titre) => titre.includes('Pâtes au thon') && !titre.includes('Menu anti-gaspi')));
});

test('la page du menu affiche les repas et la liste de courses en tableaux', async () => {
    const plan = (await db('meal_plans').first()).id;
    await livewire(MealPlanResource.getPages().index).assertOk().assertSee('Pâtes au thon').assertSee('Proposer un menu');
    await livewire(MealPlanResource.getPages().view, { record: plan }).assertOk().assertSee('Congèle le reste des pâtes.').assertSee('À congeler').assertSee('Le thon se garde 2 jours au frais.');
    await livewire(MealsRelationManager, { ownerRecord: plan }).assertOk().assertSee('Pâtes au thon').assertSee('Cuisiné').assertDontSee('Dans ton stock'); // le détail est masqué par défaut
    await livewire(ShoppingRelationManager, { ownerRecord: plan }).assertOk().assertSee('citron').assertSee('tomates');
});

test('« Cuisiné » depuis le tableau retire du stock, une seule fois', async () => {
    const plan = (await db('meal_plans').first()).id;
    const repas = (await db('meal_items').where('meal_plan_id', plan).first()).id;
    await livewire(MealsRelationManager, { ownerRecord: plan }).callAction(TestAction.make('cuisine').table(repas)).assertNotified();
    assert.equal((await db('stock_items').where('product_id', pates).first()).quantity, 100);
    assert.equal((await db('meal_items').where('id', repas).first()).fait, 1);
    await livewire(MealsRelationManager, { ownerRecord: plan }).assertActionHidden(TestAction.make('cuisine').table(repas));
});

test('on coche un article de la liste de courses', async () => {
    const plan = (await db('meal_plans').first()).id;
    const article = (await db('shopping_items').where('meal_plan_id', plan).first()).id;
    await db('shopping_items').where('id', article).update({ achete: 1 });
    assert.equal((await db('shopping_items').where('id', article).first()).achete, 1);
});

const RECETTE = {
    personnes: 2, preparation_min: 10, cuisson_min: 12,
    ustensiles: ['Grande casserole', 'Passoire', 'Poêle'],
    ingredients: [{ nom: 'Spaghetti', quantite: '200 g', origine: 'stock' }, { nom: 'Thon', quantite: '1 boîte', origine: 'a_acheter' }, { nom: 'Sel', quantite: '1 pincée', origine: 'bidon' }],
    etapes: [{ titre: 'Cuire les pâtes', texte: "Faire bouillir 2 litres d'eau salée puis cuire les pâtes.", duree_min: 11 }, { titre: 'Finir', texte: 'Mélanger avec le thon.', duree_min: null }],
    astuces: "Garde un verre d'eau de cuisson.",
};

test('la recette détaillée est nettoyée et valide', () => {
    const r = lireRecette(`Voilà :\n${JSON.stringify(RECETTE)}`);
    assert.deepEqual(r.ustensiles, ['Grande casserole', 'Passoire', 'Poêle']);
    assert.equal(r.ingredients[2].origine, 'a_acheter'); // origine inconnue : à acheter
    assert.equal(r.etapes[0].duree_min, 11);
    assert.equal(r.etapes[1].duree_min, null);
    assert.throws(() => lireRecette('{"etapes": []}'), /vide/);
});

test("detaillerRecette lit la page quand elle existe, et s'en passe si elle est illisible", async () => {
    const appels: any[] = [];
    const faux: any = { messages: { create: async (p: any) => {
        appels.push(p.tools?.[0]?.type ?? 'sans outil');
        if (p.tools) { const e: any = new Error('domaine inaccessible'); Object.setPrototypeOf(e, (await import('@anthropic-ai/sdk')).default.BadRequestError.prototype); e.status = 400; throw e; }
        return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(RECETTE) }] };
    } } };
    const r = await detaillerRecette({ titre: 'Pâtes au thon', url: 'https://www.750g.com/x.htm', pourquoi: null, stock: null, a_acheter: null }, 2, faux);
    assert.deepEqual(appels, ['web_fetch_20250910', 'sans outil']);
    assert.equal(r.etapes.length, 2);
});

test('les favoris et les plats à éviter passent dans la consigne de Claude', async () => {
    await db('products').where('id', pates).update({ preference: 'favori' });
    const [rejete] = await db('products').insert({ name: 'Céleri rave', unit: 'g', package_size: 500, source: 'manuel', preference: 'evite' });
    assert.ok(rejete);
    const plan = (await db('meal_plans').first()).id;
    await db('meal_items').where('meal_plan_id', plan).update({ preference: 'favori' });
    const gouts = await preferences();
    assert.match(gouts, /Aliments qu'il aime : Spaghetti/);
    assert.match(gouts, /Aliments qu'il veut éviter : Céleri rave/);
    assert.match(gouts, /Plats ou recettes qu'il a aimés .* Pâtes au thon/);
    assert.match(consigne(DEMANDE, 'stock', gouts).question, /Mes goûts :\nAliments/);
    assert.equal(consigne(DEMANDE, 'stock').question.includes('Mes goûts'), false);
});

test('la page recette propose de préparer la recette, puis affiche les étapes', async () => {
    const repas = (await db('meal_items').first()).id;
    await livewire(MealItemResource.getPages().recette, { record: repas }).assertOk().assertSee('Pas encore de recette détaillée').assertSee('Préparer la recette');
    await db('meal_items').where('id', repas).update({ recette: JSON.stringify(lireRecette(JSON.stringify(RECETTE))) });
    await livewire(MealItemResource.getPages().recette, { record: repas }).assertOk()
        .assertSee('Grande casserole').assertSee('Spaghetti').assertSee('Cuire les pâtes').assertSee('Lire toute la phase').assertSee('Minuteur 11 min');
});

test('on met un plat en favori depuis sa page, et il apparaît dans les plats préférés', async () => {
    const repas = (await db('meal_items').first()).id;
    await db('meal_items').where('id', repas).update({ preference: null });
    await livewire(MealItemResource.getPages().recette, { record: repas }).call('mettreFavori').assertNotified();
    assert.equal((await db('meal_items').where('id', repas).first()).preference, 'favori');
    await livewire(MealItemResource.getPages().index).assertOk().assertSee('Pâtes au thon');
});

test('les conseils sont découpés en cartes courtes, avec une catégorie', () => {
    assert.deepEqual(decouperConseils("Le jambon périme aujourd'hui. Congèle le poulet ! Sers avec du riz."), ["Le jambon périme aujourd'hui.", 'Congèle le poulet !', 'Sers avec du riz.']);
    assert.deepEqual(decouperConseils(['Un conseil', 'ok']), ['Un conseil']); // trop court : ignoré
    assert.equal(categorie("Le jambon périme aujourd'hui.").titre, 'À consommer vite');
    assert.equal(categorie('Congèle le poulet.').titre, 'À congeler');
    assert.equal(categorie('Sers avec du riz.').titre, 'Astuce');
});

test('les étapes sont regroupées en quelques phases, pas une étape d\'assistant par instruction', async () => {
    const { grouper } = await import('../src/app/resources/MealItem/RecettePage.ts');
    const etape = (i: number, phase?: string, duree: number | null = null) => ({ phase, titre: `E${i}`, texte: `Texte ${i}`, duree_min: duree });
    // phases nommées par Claude : on les garde, dans l'ordre, avec leur durée totale
    const nommees = grouper([etape(1, 'Préparation', 5), etape(2, 'Préparation'), etape(3, 'Cuisson', 20), etape(4, 'Finition')]);
    assert.deepEqual(nommees.map((g) => [g.titre, g.etapes.length, g.minutes, g.icone]), [['Préparation', 2, 5, 'o-scissors'], ['Cuisson', 1, 20, 'o-fire'], ['Finition', 1, 0, 'o-sparkles']]);
    assert.deepEqual(nommees.flatMap((g) => g.etapes.map((e) => e.numero)), [1, 2, 3, 4]);
    // sans phases : des paquets de trois
    const sans = grouper(Array.from({ length: 8 }, (_, i) => etape(i + 1)));
    assert.deepEqual(sans.map((g) => [g.titre, g.etapes.length]), [['Étapes 1 à 3', 3], ['Étapes 4 à 6', 3], ['Étapes 7 à 8', 2]]);
    // cent étapes : toujours une poignée de phases
    assert.ok(grouper(Array.from({ length: 24 }, (_, i) => etape(i + 1))).length <= 8);
    assert.equal(lireRecette(JSON.stringify({ ...RECETTE, etapes: [{ phase: 'Cuisson', titre: 'a', texte: 'b' }] })).etapes[0].phase, 'Cuisson');
});
