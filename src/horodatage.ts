/** Date et heure courantes au format SQL (UTC), comme `2026-11-19 07:35:31`. */
export const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
