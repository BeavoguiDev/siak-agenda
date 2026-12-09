# Activation de la gestion intégrée

L’interface nécessite la migration `migrations/002_administration.sql`, puis la fonction `functions/agenda-admin/index.ts`. La migration conserve les événements et les comptes existants.

1. Exécuter la migration dans SQL Editor.
2. Donner `is_admin=true`, `can_edit=true`, `active=true` au compte propriétaire dans `team_members`, après vérification de son e-mail dans `auth.users`. Le modèle SQL figure en fin de migration. Il n’y a pas de promotion automatique des gestionnaires existants.
3. Déployer la fonction `agenda-admin`. Les variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` restent dans l’environnement serveur Supabase. Elles sont fournies automatiquement par Supabase. Ne jamais les recopier dans config.js.
4. Désactiver uniquement la vérification JWT de la passerelle pour cette fonction, conformément à `config.toml` : la fonction vérifie elle-même chaque JWT via `auth.getUser`, puis vérifie le rôle Administrateur actif. Cela prend en charge les clés de signature actuelles.
5. Publier les fichiers du site et les modules administration.js/settings-ui.js sur GitHub Pages.

Les RPC contrôlent les droits dans la base. Une personne en consultation ou un gestionnaire ne peut pas augmenter ses propres droits. Les changements de rôles sont sérialisés et le dernier administrateur actif est protégé. La désactivation bloque immédiatement les requêtes aux données et est prise en compte au prochain rafraîchissement de l’interface.

La création d’un compte utilise l’API officielle Auth côté serveur avec un mot de passe initial de 12 à 128 caractères. Elle n’envoie pas d’e-mail et ne dépend pas d’un service SMTP. En cas d’échec de l’ajout du nouveau compte à l’équipe, le compte Auth nouvellement créé est retiré. Un compte déjà créé dans Supabase doit déjà être présent dans team_members pour être modifié depuis la liste ; l’application n’écrase pas les comptes existants.

Les paramètres généraux sont partagés entre appareils. Le changement de devise modifie l’unité affichée et ne convertit pas les valeurs historiques. Le fuseau reste Conakry (UTC+0). Les mots de passe, comptes et paramètres ne sont pas inclus dans l’export des événements.

Avant activation, tester les rôles avec de vrais comptes dédiés : consultation, gestionnaire, administrateur et compte désactivé. Vérifier la création depuis un administrateur, les refus d’accès depuis les autres rôles et la protection du dernier administrateur. Les tests Node valident les règles côté client ; ils ne remplacent pas la vérification des RPC et de la fonction déployée.
