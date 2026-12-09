import test from 'node:test';
import assert from 'node:assert/strict';
import { formInterval, statusOf, overlaps, conflictsFor, filterEvents, validateEvent, toICS, escapeHTML } from '../core.js';
import { AgendaStore, makeDemo } from '../store.js';

const person = { id: 'person-1', kind: 'person', name: 'Aïssatou Barry', detail: 'Coordination', active: true };
const equipment = { id: 'equipment-1', kind: 'equipment', name: 'Projecteur', detail: '', active: true };
const base = (overrides = {}) => ({ id: 'event-1', name: 'Réunion d’équipe', location: 'Conakry', category: 'reunion',
  starts_at: '2026-12-09T09:00:00.000Z', ends_at: '2026-12-09T10:00:00.000Z', all_day: false, cost: 100000,
  people_ids: [person.id], equipment_ids: [equipment.id], status: 'confirmed', notes: '', ...overrides });

test('les journées entières incluent le dernier jour saisi et passent le changement d’année', () => {
  assert.deepEqual(formInterval('2026-12-31', '2027-01-02', '', '', true), { starts_at: '2026-12-31T00:00:00.000Z', ends_at: '2027-01-03T00:00:00.000Z' });
});
test('un créneau horaire conserve l’heure UTC de Conakry', () => {
  assert.equal(formInterval('2026-12-09', '2026-12-10', '23:00', '02:00').ends_at, '2026-12-10T02:00:00.000Z');
  assert.throws(() => formInterval('2026-12-09', '2026-12-09', '12:00', '11:00'), /fin/);
  assert.throws(() => formInterval('', '2026-12-09'), /dates/);
  assert.throws(() => formInterval('2026-02-30', '2026-03-02'), /dates/);
});
test('les états changent exactement aux bornes du créneau', () => {
  assert.equal(statusOf(base(), new Date('2026-12-09T08:59:59Z')), 'upcoming');
  assert.equal(statusOf(base(), new Date('2026-12-09T09:00:00Z')), 'ongoing');
  assert.equal(statusOf(base(), new Date('2026-12-09T10:00:00Z')), 'past');
  assert.equal(statusOf(base({ status: 'draft' }), new Date('2027-01-01')), 'draft');
  assert.equal(statusOf(base({ status: 'cancelled' }), new Date('2027-01-01')), 'cancelled');
});
test('deux créneaux contigus ne se chevauchent pas', () => {
  const next = base({ id: 'next', starts_at: '2026-12-09T10:00:00Z', ends_at: '2026-12-09T11:00:00Z' });
  assert.equal(overlaps(base(), next), false);
  assert.equal(conflictsFor(next, [base()]).length, 0);
});
test('les conflits concernent une personne ou un équipement partagés, hors brouillons et annulations', () => {
  const candidate = base({ id: 'candidate', starts_at: '2026-12-09T09:30:00Z', equipment_ids: [] });
  assert.equal(conflictsFor(candidate, [base()]).length, 1);
  assert.equal(conflictsFor({ ...candidate, people_ids: [], equipment_ids: [equipment.id] }, [base()]).length, 1);
  assert.equal(conflictsFor(candidate, [base({ status: 'draft' }), base({ status: 'cancelled' })]).length, 0);
  assert.equal(conflictsFor({ ...candidate, status: 'draft' }, [base()]).length, 0);
  assert.equal(conflictsFor(base(), [base()]).length, 0);
  assert.equal(conflictsFor({ ...candidate, people_ids: ['other'] }, [base()]).length, 0);
});
test('la recherche ignore les accents et retrouve le personnel affecté', () => {
  assert.equal(filterEvents([base()], { search: 'reunion' }).length, 1);
  assert.equal(filterEvents([base()], { search: 'aissatou' }, [person]).length, 1);
  assert.equal(filterEvents([base()], { category: 'conference' }).length, 0);
  assert.equal(filterEvents([base()], { status: 'past' }, [], new Date('2027-01-01')).length, 1);
});
test('la validation refuse un montant facturé négatif, une ressource du mauvais type et les doublons', () => {
  assert.equal(validateEvent(base(), [person, equipment]).name, 'Réunion d’équipe');
  assert.throws(() => validateEvent(base({ cost: -1 }), [person, equipment]), /montant facturé/);
  assert.throws(() => validateEvent(base({ cost: NaN }), [person, equipment]), /montant facturé/);
  assert.throws(() => validateEvent(base({ cost: 1.5 }), [person, equipment]), /montant facturé/);
  assert.throws(() => validateEvent(base({ people_ids: [equipment.id] }), [person, equipment]), /ressource/);
  assert.throws(() => validateEvent(base({ people_ids: [person.id, person.id] }), [person, equipment]), /ressource/);
  assert.throws(() => validateEvent(base({ name: '' }), [person, equipment]), /nom/);
});
test('ICS utilise une fin exclusive, échappe les textes et respecte 75 octets par ligne', () => {
  const content = toICS(base({ ...formInterval('2026-12-09', '2026-12-10', '', '', true), all_day: true, name: 'Réunion, équipe; locale', notes: 'é'.repeat(120) + '\nDeuxième ligne' }));
  assert.match(content, /DTSTART;VALUE=DATE:20261209/);
  assert.match(content, /DTEND;VALUE=DATE:20261211/);
  assert.match(content, /SUMMARY:Réunion\\, équipe\\; locale/);
  assert.ok(content.split('\r\n').every(line => Buffer.byteLength(line, 'utf8') <= 75));
  assert.match(toICS(base()), /DTSTART:20261209T090000Z/);
});
test('les contenus utilisateurs sont échappés pour le HTML', () => {
  assert.equal(escapeHTML('<img src="x" onerror="1">'), '&lt;img src=&quot;x&quot; onerror=&quot;1&quot;&gt;');
});
test('les exemples proposent des ressources et des événements passés et futurs', () => {
  const demo = makeDemo(new Date('2026-12-09T12:00:00Z'));
  assert.equal(demo.resources.length, 11);
  assert.equal(demo.events.length, 8);
  assert.ok(demo.events.some(e => statusOf(e, new Date('2026-12-09T12:00:00Z')) === 'past'));
  demo.events.forEach(e => validateEvent(e, demo.resources));
});

test('la persistance locale conserve les événements et détecte une modification concurrente', async () => {
  const memory = new Map();
  globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const store = new AgendaStore();
  store.local = true; // Ce test reste local même lorsque config.js cible Supabase.
  await store.init();
  await store.resetDemo(true);
  await store.saveResource(person);
  await store.saveResource(equipment);
  const saved = await store.saveEvent(base());
  const second = new AgendaStore(); second.local = true; await second.init();
  assert.equal(second.events[0].name, base().name);
  const changed = await second.saveEvent({ ...saved, name: 'Modifié ailleurs', updated_at: saved.updated_at });
  assert.notEqual(changed.updated_at, saved.updated_at);
  await assert.rejects(() => store.saveEvent({ ...saved, name: 'Écrasement' }), /modifié/);
  await assert.rejects(() => store.saveEvent(base({ id: 'collision' })), /réservé/);
  await store.refresh();
  await store.deleteEvent(store.events[0]);
  assert.equal(store.events.length, 0);
});
