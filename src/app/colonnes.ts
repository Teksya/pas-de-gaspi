// Toutes les colonnes des tableaux peuvent être masquées (bouton « colonnes » de la barre d'outils).
// Une colonne principale reste affichée : `.toggleable(false)` sur celle-ci.
import { IconColumn, ImageColumn, SelectColumn, TextColumn, ToggleColumn } from '@navette-js/tables';

for (const Colonne of [TextColumn, IconColumn, ImageColumn, SelectColumn, ToggleColumn] as unknown as { configureUsing(fn: (c: any) => void): void }[]) {
    Colonne.configureUsing((colonne) => { colonne.toggleable(); });
}
