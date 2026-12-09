import { CONFIG } from './config.js';
import { dateKey, addDays, conflictsFor, validateEvent } from './core.js';

const STORAGE_KEY = 'siak-agenda-demo-v1';
export function makeDemo(now = new Date()) {
  // Dates relatives pour que la démonstration reste utile à chaque première visite.
  const day = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: CONFIG.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)}T12:00:00Z`);
  const resources = [
    ['person', 'Mamadou Diallo', 'Coordination'], ['person', 'Aïssatou Barry', 'Communication'],
    ['person', 'Ibrahima Camara', 'Technique'], ['person', 'Fatoumata Sow', 'Logistique'],
    ['person', 'Oumar Bah', 'Accueil'], ['person', 'Mariama Condé', 'Photographie'],
    ['equipment', 'Vidéoprojecteur', 'Epson · Salle principale'], ['equipment', 'Kit de sonorisation', '2 enceintes + table de mixage'],
    ['equipment', 'Appareil photo', 'Canon · Avec trépied'], ['equipment', 'Microphones sans fil', 'Kit de 2 microphones'],
    ['equipment', 'Écran de projection', 'Écran mobile · 180 cm'],
  ].map(([kind, name, detail]) => ({ id: crypto.randomUUID(), kind, name, detail, active: true }));
  const person = i => resources[i].id;
  const equipment = i => resources[i + 6].id;
  const event = (offset, name, location, category, start, end, cost, people, gear, days = 0) => ({
    id: crypto.randomUUID(), name, location, category, starts_at: `${dateKey(addDays(day, offset))}T${start}:00.000Z`,
    ends_at: `${dateKey(addDays(day, offset + days))}T${end}:00.000Z`, all_day: false, cost, status: 'confirmed',
    people_ids: people.map(person), equipment_ids: gear.map(equipment), notes: 'Événement de démonstration. Vous pouvez modifier ses informations.', updated_at: now.toISOString(),
  });
  return { resources, events: [
    event(0, 'Réunion de coordination', 'Bureau SIAK · Kipé, Conakry', 'reunion', '09:00', '10:30', 150000, [0, 1, 3], [0]),
    event(1, 'Rencontres des acteurs du numérique', 'Hôtel Kaloum · Conakry', 'conference', '09:00', '17:00', 4500000, [0, 1, 2, 5], [0, 1, 3]),
    event(3, 'Atelier de communication digitale', 'Espace de formation · Nongo', 'formation', '10:00', '16:00', 1800000, [1, 4], [0, 4]),
    event(5, 'Cérémonie de remise des attestations', 'Centre culturel · Ratoma', 'ceremonie', '14:00', '18:00', 3200000, [0, 3, 4, 5], [1, 2, 3]),
    event(8, 'Formation en gestion de projet', 'Salle polyvalente · Kipé', 'formation', '09:00', '16:30', 2500000, [0, 2], [0, 4], 1),
    event(-4, 'Journée de partage de connaissances', 'Espace SIAK · Conakry', 'conference', '09:00', '17:00', 2200000, [0, 1, 5], [0, 1]),
    event(-8, 'Réunion des partenaires', 'Bureau SIAK · Kipé, Conakry', 'reunion', '11:00', '13:00', 300000, [0, 3], [0]),
    { ...event(12, 'Préparation de la journée portes ouvertes', 'Espace SIAK · Conakry', 'autre', '09:00', '12:00', 800000, [1, 3], []), status: 'draft' },
  ] };
}

export class AgendaStore {
  constructor() { this.client = null; this.user = null; this.member = null; this.events = []; this.resources = []; this.local = !CONFIG.supabaseUrl && !CONFIG.supabasePublishableKey; this.settings = { app_name: CONFIG.name, organization: 'SIAK Multi Services', currency: CONFIG.currency, refresh_seconds: 30 }; }
  get canEdit() { return this.local || (!!this.member?.can_edit && this.member?.active !== false); }
  get isAdmin() { return !this.local && !!this.member?.is_admin && this.member?.active === true; }
  get administrationReady() { return !!this.member && Object.hasOwn(this.member, 'is_admin'); }
  async init(onAuthChange) {
    if (this.local) {
      let saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) { saved = JSON.stringify(makeDemo()); localStorage.setItem(STORAGE_KEY, saved); }
      let data;
      try { data = JSON.parse(saved); } catch { throw new Error('La sauvegarde locale est illisible. Exportez ou réinitialisez les données depuis les paramètres.'); }
      if (!Array.isArray(data.events) || !Array.isArray(data.resources)) throw new Error('La sauvegarde locale est invalide.');
      this.events = data.events; this.resources = data.resources;
      return;
    }
    if (!CONFIG.supabaseUrl || !CONFIG.supabasePublishableKey) throw new Error('Renseignez l’URL ET la clé publique Supabase dans config.js.');
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    this.client = createClient(CONFIG.supabaseUrl, CONFIG.supabasePublishableKey, { auth: { detectSessionInUrl: false } });
    // Le callback n'attend aucune méthode Auth (évite un verrou du SDK).
    this.client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && this.user?.id !== session?.user?.id)) {
        setTimeout(() => onAuthChange?.(), 0);
      }
    });
    await this.loadSession();
  }
  async loadSession() {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    this.user = data.session?.user || null;
    this.member = null; this.events = []; this.resources = [];
    if (!this.user) return;
    const membership = await this.client.from('team_members').select('*').eq('user_id', this.user.id).maybeSingle();
    if (membership.error) throw membership.error;
    if (!membership.data || membership.data.active === false) throw new Error('Votre compte n’a pas accès à l’équipe. Contactez votre administrateur.');
    this.member = membership.data;
    await this.refresh();
  }
  async refresh() {
    if (this.local) {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
      this.events = data.events; this.resources = data.resources; return;
    }
    if (!this.user || !this.member) return;
    const own = await this.client.from('team_members').select('*').eq('user_id', this.user.id).maybeSingle();
    if (own.error) throw own.error;
    if (!own.data || own.data.active === false) { this.member = null; this.events = []; this.resources = []; throw new Error('Votre accès a été désactivé. Contactez un administrateur.'); }
    this.member = own.data;
    if (this.administrationReady) {
      const settings = await this.client.from('app_settings').select('*').eq('id', true).single();
      if (settings.error) throw settings.error;
      this.settings = settings.data;
    }
    const [events, resources] = await Promise.all([
      this.client.from('events').select('*').order('starts_at'),
      this.client.from('resources').select('*').order('name'),
    ]);
    if (events.error || resources.error) throw events.error || resources.error;
    this.events = events.data; this.resources = resources.data;
  }
  async login(email, password) {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Adresse e-mail ou mot de passe incorrect.' : error.message);
    await this.loadSession();
  }
  async logout() { if (this.client) { const { error } = await this.client.auth.signOut(); if (error) throw error; this.user = null; this.member = null; this.events = []; this.resources = []; } }
  persist() { localStorage.setItem(STORAGE_KEY, JSON.stringify({ events: this.events, resources: this.resources })); }
  assertEdit() { if (!this.canEdit) throw new Error('Votre compte dispose d’un accès en consultation.'); }
  async saveEvent(event) {
    this.assertEdit();
    if (this.local) await this.refresh();
    validateEvent(event, this.resources);
    if (conflictsFor(event, this.events).length) throw new Error('Une personne ou un équipement est déjà réservé sur ce créneau. Choisissez une autre ressource ou un autre horaire.');
    const existing = this.events.find(e => e.id === event.id);
    const previousIds = [...(existing?.people_ids || []), ...(existing?.equipment_ids || [])];
    if ([...event.people_ids, ...event.equipment_ids].some(id => this.resources.find(r => r.id === id)?.active === false && !previousIds.includes(id))) throw new Error('Une ressource archivée ne peut plus être affectée à un nouvel événement.');
    if (existing && existing.updated_at !== event.updated_at) throw new Error('Cet événement a été modifié. Actualisez puis ouvrez-le à nouveau.');
    if (this.local) {
      const saved = { ...event, updated_at: new Date(Math.max(Date.now(), existing ? +new Date(existing.updated_at) + 1 : 0)).toISOString() };
      this.events = [...this.events.filter(e => e.id !== event.id), saved]; this.persist(); return saved;
    }
    const { updated_at, created_by, created_at, ...payload } = event;
    const { id, ...changes } = payload;
    let query = existing ? this.client.from('events').update(changes).eq('id', event.id).eq('updated_at', updated_at) : this.client.from('events').insert(payload);
    const { data, error } = await query.select().maybeSingle();
    if (error) throw new Error(error.code === '23P01' ? 'Ce créneau vient d’être réservé par un autre membre. Actualisez et choisissez d’autres ressources.' : error.message);
    if (!data) throw new Error('Modification concurrente ou accès refusé. Actualisez puis réessayez.');
    this.events = [...this.events.filter(e => e.id !== event.id), data]; return data;
  }
  async deleteEvent(event) {
    this.assertEdit();
    if (this.local) {
      await this.refresh();
      if (this.events.find(e => e.id === event.id)?.updated_at !== event.updated_at) throw new Error('Cet événement a changé. Actualisez avant de le supprimer.');
      this.events = this.events.filter(e => e.id !== event.id); this.persist(); return;
    }
    const { data, error } = await this.client.from('events').delete().eq('id', event.id).eq('updated_at', event.updated_at).select('id');
    if (error) throw error;
    if (!data.length) throw new Error('Cet événement a changé ou votre accès ne permet plus sa suppression.');
    this.events = this.events.filter(e => e.id !== event.id);
  }
  async saveResource(resource) {
    this.assertEdit();
    if (!resource.name.trim() || resource.name.length > 150 || resource.detail.length > 250) throw new Error('Vérifiez le nom (150 caractères) et la description (250 caractères).');
    if (this.local) { await this.refresh(); this.resources = [...this.resources.filter(r => r.id !== resource.id), resource]; this.persist(); return; }
    const { error } = await this.client.from('resources').upsert(resource);
    if (error) throw error;
    await this.refresh();
  }
  async resetDemo(empty = false) { if (!this.local) return; const data = empty ? { events: [], resources: [] } : makeDemo(); localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); await this.refresh(); }
}
