import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const cors = {
  ...corsHeaders,
  'Access-Control-Allow-Origin': 'https://beavoguidev.github.io',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply(405, { error: 'Méthode non autorisée.' });
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return reply(401, { error: 'Connectez-vous à nouveau.' });
  const url = Deno.env.get('SUPABASE_URL')!;
  // Cette clé reste exclusivement dans l’environnement serveur Supabase.
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error: authError } = await admin.auth.getUser(authorization.slice(7));
  if (authError || !session.user) return reply(401, { error: 'Session expirée. Reconnectez-vous.' });
  // Même contrôle PostgreSQL que la liste et la modification des utilisateurs.
  // Le rôle est évalué avec le JWT de la personne connectée, jamais avec une session serveur.
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const allowed = await caller.rpc('is_agenda_admin');
  if (allowed.error) return reply(503, { error: 'La vérification de vos droits est indisponible. Réessayez après actualisation.', code: 'role_check_failed' });
  if (allowed.data !== true) return reply(403, { error: 'Votre session ne possède pas un accès Administrateur actif. Déconnectez-vous puis reconnectez-vous avec votre compte administrateur.', code: 'admin_required' });
  try {
    if (Number(request.headers.get('content-length') || 0) > 8192) return reply(413, { error: 'Requête trop volumineuse.' });
    const input = await request.json();
    const email = String(input.email || '').trim().toLowerCase();
    const name = String(input.name || '').trim();
    const role = input.role;
    const password = String(input.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 150 || !['admin','editor','viewer'].includes(role) || password.length < 12 || password.length > 128) {
      return reply(400, { error: 'Vérifiez le nom, l’e-mail, le rôle et le mot de passe (12 à 128 caractères).' });
    }
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: name } });
    if (error || !data.user) {
      const exists = error?.code === 'email_exists' || error?.code === 'user_already_exists';
      return reply(400, { error: exists ? 'Cette adresse e-mail possède déjà un compte Supabase. Utilisez une autre adresse ou ajoutez ce compte existant à l’équipe depuis Supabase.' : 'Supabase n’a pas pu créer ce compte. Vérifiez les règles de mot de passe et réessayez.', code: error?.code || 'auth_create_failed' });
    }
    // Le RPC conserve les contrôles du demandeur et la protection du dernier administrateur.
    const saved = await caller.rpc('save_agenda_user', { p_id: data.user.id, p_name: name, p_role: role, p_active: true, p_version: null });
    if (saved.error) {
      await admin.auth.admin.deleteUser(data.user.id);
      return reply(400, { error: 'Le compte n’a pas pu être ajouté à l’équipe. Réessayez après actualisation.' });
    }
    return reply(201, { user_id: data.user.id });
  } catch { return reply(400, { error: 'Requête invalide ou service temporairement indisponible.' }); }
});
