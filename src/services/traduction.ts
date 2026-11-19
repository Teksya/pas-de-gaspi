// Les photos viennent de sites en anglais : on traduit les ingrédients et les ustensiles courants.
import { normaliser } from '../app/icones.ts';

type Regle = [motif: RegExp, anglais: string];

const INGREDIENTS: Regle[] = [
    [/concentre de tomate|puree de tomate/, 'tomato puree'], [/creme fraiche|creme liquide|creme epaisse|creme entiere/, 'double cream'],
    [/pommes? de terre|patate/, 'potatoes'], [/haricots? verts?/, 'green beans'], [/petits? pois/, 'peas'], [/pois chiche/, 'chickpeas'],
    [/herbes? de provence/, 'thyme'], [/huile d.olive/, 'olive oil'], [/vin blanc/, 'white wine'], [/vin rouge/, 'red wine'],
    [/chou-?fleur/, 'cauliflower'], [/fromage blanc/, 'cottage cheese'], [/lardons?|bacon/, 'bacon'], [/blanc de poulet|filets? de poulet|escalope de poulet/, 'chicken breast'],
    [/poulet/, 'chicken'], [/dinde/, 'turkey'], [/jambon/, 'ham'], [/porc/, 'pork'], [/boeuf|steak|viande hachee/, 'beef'], [/veau/, 'veal'], [/agneau/, 'lamb'],
    [/saucisse/, 'sausages'], [/chorizo/, 'chorizo'], [/saumon/, 'salmon'], [/thon/, 'tuna'], [/crevette|gambas/, 'prawns'], [/cabillaud|colin|merlu/, 'cod'],
    [/oeuf/, 'eggs'], [/lait/, 'milk'], [/yaourt|yogourt/, 'yogurt'], [/beurre/, 'butter'], [/mozzarella/, 'mozzarella'], [/parmesan/, 'parmesan'],
    [/gruyere/, 'gruyere'], [/emmental/, 'cheddar'], [/chevre/, 'goats cheese'], [/feta/, 'feta'], [/mascarpone/, 'mascarpone'], [/ricotta/, 'ricotta'],
    [/fromage|comte|raclette|camembert/, 'cheese'], [/carotte/, 'carrots'], [/oignon/, 'onion'], [/echalote/, 'shallots'], [/ail\b/, 'garlic'], [/tomate/, 'tomatoes'],
    [/champignon/, 'mushrooms'], [/courgette/, 'courgettes'], [/aubergine/, 'aubergine'], [/poivron/, 'red pepper'], [/epinard/, 'spinach'], [/salade|laitue/, 'lettuce'],
    [/brocoli/, 'broccoli'], [/chou/, 'cabbage'], [/poireau/, 'leek'], [/celeri/, 'celery'], [/concombre/, 'cucumber'], [/radis/, 'radish'], [/mais/, 'sweetcorn'],
    [/citron/, 'lemon'], [/orange/, 'orange'], [/banane/, 'banana'], [/pomme/, 'apples'], [/poire/, 'pear'], [/fraise/, 'strawberries'], [/framboise/, 'raspberries'],
    [/riz/, 'rice'], [/spaghetti|pates|tagliatelle|penne|macaroni/, 'spaghetti'], [/farine/, 'plain flour'], [/pain|baguette/, 'bread'], [/semoule/, 'semolina'],
    [/couscous/, 'couscous'], [/lentille/, 'lentils'], [/sucre/, 'sugar'], [/sel\b/, 'salt'], [/poivre/, 'black pepper'], [/huile/, 'vegetable oil'], [/vinaigre/, 'vinegar'],
    [/moutarde/, 'dijon mustard'], [/bouillon/, 'chicken stock'], [/miel/, 'honey'], [/chocolat/, 'chocolate'], [/vanille/, 'vanilla'], [/cannelle/, 'cinnamon'],
    [/paprika/, 'paprika'], [/cumin/, 'cumin'], [/curry/, 'curry powder'], [/persil/, 'parsley'], [/basilic/, 'basil'], [/thym/, 'thyme'], [/romarin/, 'rosemary'],
    [/coriandre/, 'coriander'], [/ciboulette/, 'chives'], [/piment/, 'chilli powder'], [/gingembre/, 'ginger'], [/noix\b/, 'walnuts'], [/amande/, 'almonds'], [/noisette/, 'hazelnuts'],
];

const USTENSILES: Regle[] = [
    [/gratin|plat (a|allant au) four/, 'baking dish'], [/planche/, 'cutting board'], [/couteau/, 'kitchen knife'], [/poele/, 'frying pan'], [/sauteuse/, 'saute pan'],
    [/cocotte/, 'dutch oven'], [/casserole/, 'saucepan'], [/wok/, 'wok'], [/saladier/, 'mixing bowl'], [/cuillere/, 'wooden spoon'], [/fouet/, 'whisk'],
    [/passoire/, 'colander'], [/mixeur|blender/, 'blender'], [/robot/, 'food processor'], [/rape/, 'grater'], [/econome|eplucheur/, 'vegetable peeler'],
    [/balance/, 'kitchen scale'], [/louche/, 'ladle'], [/spatule/, 'spatula'], [/moule/, 'cake pan'], [/plaque/, 'baking sheet'], [/micro-?ondes/, 'microwave'],
    [/four/, 'oven'], [/verre doseur/, 'measuring cup'], [/bol\b/, 'bowl'], [/assiette/, 'plate'], [/cuit-vapeur/, 'steamer'], [/bouilloire/, 'kettle'],
];

const trouver = (regles: Regle[], nom: string): string | null => {
    const n = normaliser(nom.replace(/\(.*?\)/g, ' '));
    return regles.find(([motif]) => motif.test(n))?.[1] ?? null;
};

/** Le nom anglais d'un ingrédient courant (« crème fraîche » devient « double cream »), ou null. */
export const ingredientEnAnglais = (nom: string) => trouver(INGREDIENTS, nom);
/** Le nom anglais d'un ustensile courant (« poêle antiadhésive » devient « frying pan »), ou null. */
export const ustensileEnAnglais = (nom: string) => trouver(USTENSILES, nom);

/**
 * Cherche dans la liste des ingrédients de TheMealDB le nom qui correspond le mieux : le même mot, sinon le plus court qui le contient
 * (« cream » donne « Double Cream »). Renvoie null si rien ne colle.
 */
export function ingredientConnu(anglais: string, liste: string[]): string | null {
    const voulu = anglais.toLowerCase().trim();
    const singulier = voulu.replace(/(ies)$/, 'y').replace(/(es|s)$/, '');
    const exact = liste.find((n) => n.toLowerCase() === voulu) ?? liste.find((n) => n.toLowerCase() === singulier);
    if (exact) return exact;
    const contient = liste.filter((n) => new RegExp(`(^|\\s)${singulier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(e?s)?(\\s|$)`, 'i').test(n))
        .sort((a, b) => a.length - b.length);
    return contient[0] ?? null;
}
