export const CATEGORIES = {
  conference: { label: 'Conférence', color: 'purple' },
  formation: { label: 'Formation', color: 'blue' },
  reunion: { label: 'Réunion', color: 'orange' },
  ceremonie: { label: 'Cérémonie', color: 'green' },
  autre: { label: 'Autre', color: 'slate' },
};
export const escapeHTML = (value = '') => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const addDays = (date, count) => { const result = new Date(date); result.setDate(result.getDate() + count); return result; };
export const normalize = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Les saisies se font toujours à l'heure de Conakry (UTC+00:00), y compris à l'étranger.
export function formInterval(startDate, endDate, startTime = '09:00', endTime = '10:00', allDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new Error('Choisissez les dates de début et de fin.');
  const start = new Date(`${startDate}T${allDay ? '00:00' : startTime}:00Z`);
  let end = new Date(`${endDate}T${allDay ? '00:00' : endTime}:00Z`);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || start.toISOString().slice(0, 10) !== startDate || end.toISOString().slice(0, 10) !== endDate) throw new Error('Choisissez des dates valides.');
  if (allDay) end = new Date(end.getTime() + 86400000); // Fin exclusive ; le dernier jour saisi est inclus.
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start) throw new Error('La fin doit être après le début de l’événement.');
  return { starts_at: start.toISOString(), ends_at: end.toISOString() };
}
export function statusOf(event, now = new Date()) {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'draft') return 'draft';
  if (new Date(event.ends_at) <= now) return 'past';
  if (new Date(event.starts_at) <= now) return 'ongoing';
  return 'upcoming';
}
export const STATUS = { upcoming: 'À venir', ongoing: 'En cours', past: 'Réalisé', draft: 'Brouillon', cancelled: 'Annulé' };
export function overlaps(a, b) { return new Date(a.starts_at) < new Date(b.ends_at) && new Date(a.ends_at) > new Date(b.starts_at); }
export function conflictsFor(event, events) {
  if (event.status !== 'confirmed') return [];
  return events.filter(other => other.id !== event.id && other.status === 'confirmed' && overlaps(event, other) &&
    [...event.people_ids, ...event.equipment_ids].some(id => [...other.people_ids, ...other.equipment_ids].includes(id)));
}
export function filterEvents(events, { search = '', status = 'all', category = 'all' } = {}, resources = [], now = new Date()) {
  const names = new Map(resources.map(r => [r.id, r.name]));
  const query = normalize(search.trim());
  return events.filter(e => (status === 'all' || statusOf(e, now) === status) &&
    (category === 'all' || e.category === category) && (!query || normalize([e.name, e.location, e.notes, ...[...e.people_ids, ...e.equipment_ids].map(id => names.get(id) || '')].join(' ')).includes(query)))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
}
export function validateEvent(event, resources) {
  if (!event.name?.trim() || event.name.length > 150) throw new Error('Le nom est obligatoire (150 caractères maximum).');
  if (!event.location?.trim() || event.location.length > 250) throw new Error('Le lieu est obligatoire (250 caractères maximum).');
  if (!CATEGORIES[event.category]) throw new Error('Choisissez une catégorie valide.');
  if (!['confirmed', 'draft', 'cancelled'].includes(event.status)) throw new Error('Statut invalide.');
  if (!Number.isInteger(event.cost) || event.cost < 0 || event.cost > 999999999999) throw new Error('Le montant facturé doit être un nombre entier compris entre 0 et 999 999 999 999.');
  if (!Number.isFinite(+new Date(event.starts_at)) || !Number.isFinite(+new Date(event.ends_at)) || new Date(event.ends_at) <= new Date(event.starts_at)) throw new Error('L’intervalle de dates est invalide.');
  if (event.notes.length > 5000) throw new Error('Les notes sont limitées à 5 000 caractères.');
  for (const [key, kind] of [['people_ids', 'person'], ['equipment_ids', 'equipment']]) {
    if (!Array.isArray(event[key]) || new Set(event[key]).size !== event[key].length || event[key].some(id => !resources.some(r => r.id === id && r.kind === kind))) throw new Error('Une ressource sélectionnée n’existe plus. Actualisez l’agenda.');
  }
  return event;
}
const icsText = value => String(value || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
export function toICS(event) {
  const stamp = value => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const date = value => new Date(value).toISOString().slice(0, 10).replace(/-/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SIAK//Agenda//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${event.id}@siak-agenda`, `DTSTAMP:${stamp(new Date())}`,
    event.all_day ? `DTSTART;VALUE=DATE:${date(event.starts_at)}` : `DTSTART:${stamp(event.starts_at)}`,
    event.all_day ? `DTEND;VALUE=DATE:${date(event.ends_at)}` : `DTEND:${stamp(event.ends_at)}`,
    `SUMMARY:${icsText(event.name)}`, `LOCATION:${icsText(event.location)}`, `DESCRIPTION:${icsText(event.notes)}`,
    `STATUS:${event.status === 'cancelled' ? 'CANCELLED' : event.status === 'draft' ? 'TENTATIVE' : 'CONFIRMED'}`, 'END:VEVENT', 'END:VCALENDAR'];
  // RFC 5545 : lignes pliées à 75 octets, sans couper un caractère UTF-8.
  return lines.map(line => { let result = '', count = 0; for (const char of line) { const size = new TextEncoder().encode(char).length; if (count + size > 75) { result += '\r\n '; count = 1; } result += char; count += size; } return result; }).join('\r\n') + '\r\n';
}
