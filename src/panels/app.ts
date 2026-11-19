// Le panneau de l'application (/app) : seuls les utilisateurs avec le rôle `admin` peuvent s'y connecter.
import { AccountWidget, AppAuthentication, discoverPages, EditProfile, EmailAuthentication, discoverResources, discoverWidgets, fileMailer, knexNotificationStore, Panel, SecurityKeyAuthentication } from '@navette-js/panels';
import { Color } from '@navette-js/support';
import { db } from '../database.ts';
import '../app/colonnes.ts';
import { users } from '../users.ts';

export default Panel.make()
    .id('app')
    .path('app')
    .key(process.env.APP_KEY!)
    .appUrl(process.env.APP_URL ?? null)
    .brandName(process.env.APP_NAME ?? 'Navette')
    .setColors({ primary: Color.Green })
    .login()
    // Pas de barre du haut : le logo, la recherche, les notifications et le menu passent dans la barre latérale.
    .topbar(false)
    .passwordReset()
    // Profile page in the full layout (sections, with the navigation).
    .profile(EditProfile, false)
    // Two-factor authentication, set up by each user on their profile: an authenticator app (with recovery codes), a code by email or a security key.
    .multiFactorAuthentication([AppAuthentication.make().recoverable(), EmailAuthentication.make(), SecurityKeyAuthentication.make()])
    .mailer(fileMailer(process.env.MAIL_LOG ?? 'storage/mail.log'))
    .databaseNotifications(knexNotificationStore((table: string) => db(table)))
    .globalSearchKeyBindings(['command+k', 'ctrl+k'])
    // Resources, pages and widgets are discovered from these folders: `npx navette make:resource` adds files there.
    .resources(await discoverResources(new URL('../app/resources/', import.meta.url)))
    .pages(await discoverPages(new URL('../app/pages/', import.meta.url)))
    .widgets([AccountWidget, ...(await discoverWidgets(new URL('../app/widgets/', import.meta.url)))])
    .auth(users)
    // Only users with the `admin` role may sign in here; others are refused at login and get a 403 page.
    .canAccess(async (user) => (await db('users').where('id', user.id).first())?.role === 'admin');
