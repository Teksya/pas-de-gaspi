// Les listes de valeurs fixes de l'application : utilisées par les champs, les filtres, les colonnes et les modèles.
import { defineEnum, type EnumValue } from '@navette-js/support';

/** Où se trouve un lot. */
export const Lieu = defineEnum({
    frigo: { label: 'Frigo', color: 'info', icon: 'o-archive-box' },
    congélateur: { label: 'Congélateur', color: 'primary', icon: 'o-cube' },
    placard: { label: 'Placard', color: 'warning', icon: 'o-inbox' },
    cave: { label: 'Cave', color: 'gray', icon: 'o-home' },
});
export type Lieu = EnumValue<typeof Lieu>;

/** Unité de comptage du stock : g, ml ou unités. */
export const Unite = defineEnum({
    g: { label: 'grammes (g)' },
    ml: { label: 'millilitres (ml)' },
    unité: { label: 'unités' },
});
export type Unite = EnumValue<typeof Unite>;

/** Nutri-Score et Éco-Score : de A (le meilleur) à E. */
export const NutriScore = defineEnum({
    A: { label: 'A', color: 'success' },
    B: { label: 'B', color: 'success' },
    C: { label: 'C', color: 'warning' },
    D: { label: 'D', color: 'warning' },
    E: { label: 'E', color: 'danger' },
});
export type NutriScore = EnumValue<typeof NutriScore>;

/** Degré de transformation des aliments (classification NOVA). */
export const Nova = defineEnum({
    1: { label: '1 · non transformé', color: 'success' },
    2: { label: '2 · ingrédient culinaire', color: 'success' },
    3: { label: '3 · transformé', color: 'warning' },
    4: { label: '4 · ultra-transformé', color: 'danger' },
});
export type Nova = EnumValue<typeof Nova>;

/** Ce qui s'est passé dans l'historique du stock. */
export const TypeMouvement = defineEnum({
    entrée: { label: 'Entrée', color: 'success', icon: 'o-arrow-down-tray' },
    sortie: { label: 'Sortie', color: 'primary', icon: 'o-arrow-up-tray' },
    jeté: { label: 'Jeté', color: 'danger', icon: 'o-trash' },
});
export type TypeMouvement = EnumValue<typeof TypeMouvement>;

/** Mode du scanner : on ajoute ou on retire du stock. */
export const ModeScan = defineEnum({
    entrée: { label: 'Entrée en stock', color: 'success', icon: 'o-arrow-down-tray' },
    sortie: { label: 'Sortie du stock', color: 'warning', icon: 'o-arrow-up-tray' },
});
export type ModeScan = EnumValue<typeof ModeScan>;

/** Quels repas planifier chaque jour. */
export const RepasParJour = defineEnum({
    'midi et soir': { label: 'Midi et soir', icon: 'o-sun' },
    midi: { label: 'Midi seulement', icon: 'o-sun' },
    soir: { label: 'Soir seulement', icon: 'o-moon' },
});
export type RepasParJour = EnumValue<typeof RepasParJour>;

/** Combien de jours couvrir. */
export const NombreDeJours = defineEnum({ 1: '1 jour', 2: '2 jours', 3: '3 jours', 4: '4 jours', 5: '5 jours', 6: '6 jours', 7: '7 jours' });

/** Le moment de la journée d'un repas. */
export const Moment = defineEnum({
    midi: { label: 'Midi', color: 'warning', icon: 'o-sun' },
    soir: { label: 'Soir', color: 'primary', icon: 'o-moon' },
});
export type Moment = EnumValue<typeof Moment>;

/** Ce que tu penses d'un aliment ou d'un plat : ça guide les menus proposés par Claude Haiku. */
export const Preference = defineEnum({
    favori: { label: "Favori", color: "success", icon: "m-heart" },
    evite: { label: "À éviter", color: "danger", icon: "m-no-symbol" },
});
export type Preference = EnumValue<typeof Preference>;

/** Le rayon de la cuisine où range-t-on ce matériel. */
export const CategorieMateriel = defineEnum({
    cuisson: { label: 'Cuisson', color: 'danger', icon: 'o-fire' },
    four: { label: 'Four et plats', color: 'warning', icon: 'o-cube' },
    preparation: { label: 'Préparation', color: 'info', icon: 'o-scissors' },
    electromenager: { label: 'Petit électroménager', color: 'primary', icon: 'o-bolt' },
    vaisselle: { label: 'Vaisselle et service', color: 'success', icon: 'o-sparkles' },
});
export type CategorieMateriel = EnumValue<typeof CategorieMateriel>;
