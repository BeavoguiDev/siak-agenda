import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': 'https://beavoguidev.github.io',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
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
  const { data: member, error: memberError } = await admin.from('team_members').select('active,is_admin').eq('user_id', session.user.id).maybeSingle();
  if (memberError || !member?.active || !member?.is_admin) return reply(403, { error: 'Action réservée aux administrateurs.' });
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
    if (error || !data.user) return reply(400, { error: 'Création impossible. Vérifiez si cet e-mail possède déjà un compte.' });
    // Le RPC conserve les contrôles du demandeur et la protection du dernier administrateur.
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const saved = await caller.rpc('save_agenda_user', { p_id: data.user.id, p_name: name, p_role: role, p_active: true, p_version: null });
    if (saved.error) {
      await admin.auth.admin.deleteUser(data.user.id);
      return reply(400, { error: 'Le compte n’a pas pu être ajouté à l’équipe. Réessayez après actualisation.' });
    }
    return reply(201, { user_id: data.user.id });
  } catch { return reply(400, { error: 'Requête invalide ou service temporairement indisponible.' }); }
});
