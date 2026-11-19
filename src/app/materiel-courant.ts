// Le matériel qu'on trouve dans la plupart des cuisines : on coche ce qu'on a, au lieu de tout taper.
export const MATERIEL_COURANT: { nom: string; categorie: 'cuisson' | 'four' | 'preparation' | 'electromenager' | 'vaisselle' }[] = [
    { nom: 'Poêle antiadhésive', categorie: 'cuisson' }, { nom: 'Grande casserole', categorie: 'cuisson' }, { nom: 'Petite casserole', categorie: 'cuisson' },
    { nom: 'Sauteuse', categorie: 'cuisson' }, { nom: 'Cocotte en fonte', categorie: 'cuisson' }, { nom: 'Wok', categorie: 'cuisson' },
    { nom: 'Cuit-vapeur', categorie: 'cuisson' }, { nom: 'Plaques de cuisson', categorie: 'cuisson' },
    { nom: 'Four', categorie: 'four' }, { nom: 'Plat à gratin', categorie: 'four' }, { nom: 'Plaque de four', categorie: 'four' },
    { nom: 'Moule à gâteau', categorie: 'four' }, { nom: 'Micro-ondes', categorie: 'four' },
    { nom: 'Couteau de cuisine', categorie: 'preparation' }, { nom: 'Planche à découper', categorie: 'preparation' }, { nom: 'Économe', categorie: 'preparation' },
    { nom: 'Râpe', categorie: 'preparation' }, { nom: 'Passoire', categorie: 'preparation' }, { nom: 'Saladier', categorie: 'preparation' },
    { nom: 'Fouet', categorie: 'preparation' }, { nom: 'Spatule', categorie: 'preparation' }, { nom: 'Louche', categorie: 'preparation' },
    { nom: 'Balance de cuisine', categorie: 'preparation' }, { nom: 'Verre doseur', categorie: 'preparation' }, { nom: 'Presse-agrumes', categorie: 'preparation' },
    { nom: 'Mixeur plongeant', categorie: 'electromenager' }, { nom: 'Blender', categorie: 'electromenager' }, { nom: 'Robot de cuisine', categorie: 'electromenager' },
    { nom: 'Batteur électrique', categorie: 'electromenager' }, { nom: 'Grille-pain', categorie: 'electromenager' }, { nom: 'Bouilloire', categorie: 'electromenager' },
    { nom: 'Cuiseur à riz', categorie: 'electromenager' }, { nom: 'Air fryer', categorie: 'electromenager' }, { nom: 'Cocotte-minute', categorie: 'electromenager' },
    { nom: 'Assiettes', categorie: 'vaisselle' }, { nom: 'Couverts', categorie: 'vaisselle' }, { nom: 'Bols', categorie: 'vaisselle' }, { nom: 'Plat de service', categorie: 'vaisselle' },
];
