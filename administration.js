export const ROLES = { admin: 'Administrateur', editor: 'Gestionnaire', viewer: 'Consultation' };
export const roleOf = member => member?.is_admin ? 'admin' : member?.can_edit ? 'editor' : 'viewer';
export function validateSettings(input) {
  const name = String(input.app_name || '').trim(), organization = String(input.organization || '').trim();
  if (!name || name.length > 80 || !organization || organization.length > 150) throw new Error('Vérifiez le nom de l’application et celui de l’organisation.');
  if (!['GNF', 'XOF', 'EUR', 'USD'].includes(input.currency)) throw new Error('Devise invalide.');
  if (![30, 60, 120].includes(Number(input.refresh_seconds))) throw new Error('Intervalle d’actualisation invalide.');
  return { app_name: name, organization, currency: input.currency, refresh_seconds: Number(input.refresh_seconds) };
}
export function validateUser(input, creating = false) {
  const name = String(input.name || '').trim();
  if (!name || name.length > 150 || !Object.hasOwn(ROLES, input.role)) throw new Error('Vérifiez le nom et le rôle de l’utilisateur.');
  if (creating && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email || '') || input.email.length > 254 || typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 128)) throw new Error('Renseignez un e-mail valide et un mot de passe de 12 à 128 caractères.');
  return { ...input, name };
}
export function requireAdmin(store) {
  if (!store.member?.active || !store.member?.is_admin || !store.user) throw new Error('Action réservée aux administrateurs.');
}
export async function loadUsers(store) {
  requireAdmin(store);
  const { data, error } = await store.client.rpc('list_agenda_users');
  if (error) throw error;
  return data;
}
export async function saveUser(store, input) {
  requireAdmin(store); validateUser(input);
  const { error } = await store.client.rpc('save_agenda_user', { p_id: input.id, p_name: input.name, p_role: input.role, p_active: input.active, p_version: input.updated_at });
  if (error) throw error;
}
export async function createUser(store, input) {
  requireAdmin(store); const value = validateUser(input, true);
  const { data: authData, error: authError } = await store.client.auth.getSession();
  if (authError || !authData.session?.access_token) throw new Error('Votre session a expiré. Reconnectez-vous avant de créer un compte.');
  const { data, error } = await store.client.functions.invoke('agenda-admin', { body: value, headers: { Authorization: `Bearer ${authData.session.access_token}` } });
  if (error) {
    let message = 'Le service de création est inaccessible. Vérifiez votre connexion et le déploiement de la fonction agenda-admin.';
    try { const body = await error.context.json(); if (body.error) message = body.error; } catch {}
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
}
export async function removeUser(store, user) {
  requireAdmin(store);
  if (user.user_id === store.user.id) throw new Error('Vous ne pouvez pas supprimer votre propre accès.');
  const { error } = await store.client.rpc('delete_agenda_user', { p_id: user.user_id, p_version: user.updated_at });
  if (error?.code === 'PGRST202') throw new Error('La suppression doit être activée dans Supabase avec la migration 003_user_access.sql.');
  if (error) throw error;
}
export async function saveSettings(store, input) {
  requireAdmin(store);
  const value = validateSettings(input);
  const { data, error } = await store.client.rpc('save_agenda_settings', { p_name: value.app_name, p_organization: value.organization, p_currency: value.currency, p_refresh: value.refresh_seconds, p_version: store.settings.updated_at });
  if (error) throw error;
  store.settings = data;
}
