// Icônes de cuisine : on choisit un dessin (Lucide, licence ISC) d'après le nom d'un ustensile ou d'un ingrédient.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DOSSIER = fileURLToPath(new URL('../../node_modules/lucide-static/icons/', import.meta.url));
const cache = new Map<string, string>();

/** Minuscules, sans accents : « Crème fraîche » devient « creme fraiche ». */
export function normaliser(texte: string): string {
    return texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe');
}

/** Le dessin SVG d'une icône Lucide, à la taille demandée, de la couleur du texte. */
export function svg(nom: string, taille = 24): string {
    let brut = cache.get(nom);
    if (brut === undefined) {
        const fichier = `${DOSSIER}${nom}.svg`;
        brut = existsSync(fichier) ? readFileSync(fichier, 'utf8').replace(/<!--.*?-->/gs, '').trim() : '';
        cache.set(nom, brut);
    }
    return brut.replace(/width="\d+"/, `width="${taille}"`).replace(/height="\d+"/, `height="${taille}"`);
}

type Regle = [motif: RegExp, icone: string];

const USTENSILES: Regle[] = [
    [/four|gratin|plaque|moule|rotir|grill/, 'flame'],
    [/casserole|poele|sauteuse|cocotte|marmite|faitout|wok|plat/, 'cooking-pot'],
    [/mixeur|blender|robot|hachoir|batteur/, 'blender'],
    [/couteau|planche|ciseaux|econome|eplucheur|mandoline|rape/, 'scissors'],
    [/passoire|egouttoir|chinois|tamis/, 'droplets'],
    [/balance/, 'scale'],
    [/minuteur|chronometre/, 'timer'],
    [/thermometre/, 'thermometer'],
    [/verre|doseur/, 'glass-water'],
    [/frigo|refrigerateur|congelateur/, 'refrigerator'],
    [/micro-?ondes/, 'microwave'],
    [/saladier|bol|cuillere|fourchette|spatule|fouet|louche|pince|assiette|couvert/, 'utensils'],
];

const INGREDIENTS: Regle[] = [
    [/poulet|dinde|volaille|canard|lapin|pintade|escalope/, 'drumstick'],
    [/jambon|lard|porc|saucisse|bacon|chorizo|saucisson|charcuterie/, 'ham'],
    [/boeuf|steak|veau|viande|agneau|hache/, 'beef'],
    [/poisson|thon|saumon|cabillaud|crevette|gambas|sardine|colin|merlu|truite/, 'fish'],
    [/oeuf/, 'egg'],
    [/fromage|gruyere|comte|mozzarella|parmesan|emmental|chevre|camembert|raclette|feta/, 'cheese'],
    [/lait|creme|yaourt|yogourt|beurre|skyr|fromage blanc/, 'milk'],
    [/carotte/, 'carrot'],
    [/pomme(?!s? de terre)|poire|abricot|peche/, "apple"],
    [/citron|orange|lime|clementine|pamplemousse|mandarine/, 'citrus'],
    [/banane/, 'banana'],
    [/raisin/, 'grape'],
    [/cerise|fraise|framboise|myrtille|mure|cassis/, 'cherry'],
    [/pate|riz|farine|pain|semoule|ble|spaghetti|couscous|quinoa|boulgour|tagliatelle|macaroni|penne|biscotte|chapelure|lasagne/, 'wheat'],
    [/salade|epinard|persil|basilic|herbe|ciboulette|thym|romarin|coriandre|menthe|laurier|roquette|mache/, 'leafy-green'],
    [/haricot|lentille|pois|feve|houmous|soja/, 'bean'],
    [/noix|noisette|amande|pistache|cacahuete|cajou/, 'nut'],
    [/bouillon|soupe|potage/, 'soup'],
    [/huile|vinaigre|eau|vin|sauce|jus|moutarde|ketchup|mayonnaise|concentre/, 'droplet'],
    [/sucre|chocolat|miel|confiture|caramel|sirop|vanille/, 'candy'],
    [/sel|poivre|epice|paprika|cumin|curry|cannelle|muscade|piment|provence|safran|curcuma/, 'sparkles'],
    [/champignon|oignon|echalote|ail|tomate|poivron|courgette|aubergine|legume|pommes? de terre|patate|poireau|chou|navet|celeri|concombre|radis|brocoli|potiron|courge|mais/, 'sprout'],
];

const choisir = (regles: Regle[], nom: string, parDefaut: string): string => {
    const n = normaliser(nom);
    return regles.find(([motif]) => motif.test(n))?.[1] ?? parDefaut;
};

export const iconeUstensile = (nom: string) => choisir(USTENSILES, nom, 'chef-hat');
export const iconeIngredient = (nom: string) => choisir(INGREDIENTS, nom, 'utensils');

/** Toutes les icônes utilisées (pour vérifier qu'elles existent). */
export const NOMS_ICONES = [...new Set([...USTENSILES, ...INGREDIENTS].map(([, i]) => i).concat(['chef-hat', 'utensils', 'thermometer', 'clock', 'timer', 'users']))];
