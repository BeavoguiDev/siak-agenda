# SIAK Agenda

Agenda d’équipe responsive en français, en HTML, CSS et JavaScript natifs. Publication sur GitHub Pages sans compilation ni dépendance npm. Base partagée optionnelle avec Supabase Free.

## Essayer en local

Avec Node.js 20.11 ou plus récent :

```sh
npm start
```

Ouvrir http://127.0.0.1:4173. Le mode démo est activé tant que les deux champs Supabase de `config.js` sont vides. Il utilise des exemples et le stockage local de ce navigateur. Il ne partage pas les données entre appareils. Servir le site en HTTP ; l’ouverture directe de `index.html` en `file://` ne prend pas en charge les modules JavaScript.

## Fonctions

- Tableau de bord, calendrier mensuel, recherche, catégories et filtres de statut.
- Événements horaires, sur plusieurs jours ou journées entières ; nom, lieu, personnel, matériel, montant de la facture client et notes.
- Création, modification, suppression avec confirmation ; brouillons et annulations.
- Ressources réutilisables et archivables, vérification des disponibilités, prévention des doubles réservations.
- Facturation client en GNF par défaut, total mensuel des événements confirmés, exports CSV, ICS et sauvegarde JSON.
- Consultation et gestion selon les droits du compte ; actualisation toutes les 30 secondes en mode partagé.
- Présentation adaptée aux mobiles, navigation au clavier, formulaires avec labels et dialogues natifs.

Les dates et heures sont saisies en heure de Conakry (UTC+0). Les journées entières utilisent une fin exclusive en base/ICS ; le dernier jour du formulaire est inclus. Un événement terminé est classé automatiquement « Réalisé ». Chaque montant est le total facturé au client pour l’événement, en unités entières. La facturation du mois regroupe les événements confirmés selon leur date de début. Le règlement effectif des factures n’est pas suivi. Il n’y a pas de gestion de paiements, de quantités de matériel, de congés, ni de compte rendu obligatoire.

## Partager et publier gratuitement

Le [guide détaillé](GUIDE.html) explique les étapes sans ligne de commande :

1. Créer un projet Supabase sur le plan Free.
2. Exécuter [supabase/schema.sql](supabase/schema.sql) dans SQL Editor.
3. Créer les comptes dans Authentication, puis ajouter les membres à `team_members` (exemple à la fin du SQL).
4. Renseigner le Project URL et la clé publique publishable (ou anon) dans [config.js](config.js).
5. Ajouter les fichiers dans un dépôt GitHub public, puis Settings → Pages → Deploy from a branch → main → / (root).

La démonstration locale n’est jamais importée dans la base partagée. Le projet partagé commence vide. Les comptes utilisateurs sont administrés depuis Supabase ; ils sont distincts du personnel affecté aux événements. Tous les membres autorisés voient le même agenda de l’équipe. Les gestionnaires peuvent modifier tous les événements et toutes les ressources. Les autres membres peuvent consulter et exporter.

Les règles RLS de Supabase interdisent l’accès aux visiteurs non membres. La clé publique est prévue pour le navigateur ; ne jamais publier une clé secrète/service_role. Le déclencheur SQL maintient les réservations et une contrainte d’exclusion PostgreSQL empêche les chevauchements même en cas de création simultanée. Les modifications d’événements utilisent `updated_at` pour éviter l’écrasement d’une modification concurrente. La disponibilité locale est indicative ; la base tranche en mode partagé. Une ligne archivée reste affectée aux événements existants.

Les membres n’ont pas le droit de s’ajouter à l’équipe ou d’augmenter leurs propres droits. Le responsable gère les accès via Supabase. Pour retirer un accès, supprimer la ligne dans `team_members`. Pour ajouter un équipement disponible en plusieurs exemplaires, créer une ressource par exemplaire.

## Vérification

```sh
npm run check
npm test
```

Les tests vérifient les intervalles, les ressources, les conflits, les filtres, les exports de calendrier et la persistance locale. La connexion, les rôles, les transactions et la synchronisation Supabase nécessitent un vrai projet configuré pour être testés de bout en bout. Aucun service cloud n’est créé ou déployé par ce dépôt.

## Structure

```text
index.html        Structure de l’application
styles.css        Présentation responsive
theme.css         Identité visuelle SIAK : noir, orange et doré
app.js            Interface et interactions
core.js           Dates, filtres, validation, conflits, ICS
store.js          Stockage local et connexion Supabase
config.js         Nom, devise et configuration publique
assets/logo-siak.jpeg Logo SIAK Multi Services fourni
GUIDE.html        Guide de publication accessible dans le site
supabase/         Schéma PostgreSQL et règles d’accès
scripts/serve.mjs Serveur de développement local
tests/            Tests Node sans dépendance
```

Le chargement des polices Google est facultatif (repli sur les polices système). En mode partagé, le SDK Supabase est chargé à la demande depuis jsDelivr ; son accès réseau et celui du projet Supabase sont nécessaires. Il n’est pas chargé en mode démo. Le site n’offre pas de mode hors ligne partagé ni de restauration automatique des sauvegardes JSON. Un échec de synchronisation est signalé à l’écran.

## Offres gratuites

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) héberge les sites statiques depuis les dépôts publics avec GitHub Free. [Supabase Free](https://supabase.com/pricing) inclut actuellement 500 Mo de base de données et 50 000 utilisateurs actifs mensuels ; les projets gratuits sont mis en pause après une semaine d’inactivité. Les sauvegardes automatiques ne sont pas incluses : exporter régulièrement les données. Conditions vérifiées le 9 décembre 2026, susceptibles d’évoluer.
