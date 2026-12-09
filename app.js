import { CONFIG as BASE_CONFIG } from './config.js';
import { initializeSettingsUI, openAppSettings } from './settings-ui.js';
const CONFIG = { ...BASE_CONFIG };
import { AgendaStore } from './store.js';
import { CATEGORIES, STATUS, escapeHTML as esc, dateKey, addDays, formInterval, statusOf, overlaps, filterEvents, toICS } from './core.js';

const paths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18m-12 4h2m4 0h2m-8 3h2"/>',
  list: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8m-8 4h5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/>',
  box: '<path d="m12 3 9 5v9l-9 5-9-5V8l9-5Zm0 10 9-5M3 8l9 5m0 0v9M7.5 5.5l9 5"/>',
  settings: '<path d="m10 3-.6 2.2-2 .9-2-.6-2 3.5 1.5 1.6v2.3L3.4 15l2 3.5 2.1-.5 2 .9.5 2.1h4l.6-2.1 2-.9 2 .5 2-3.5-1.5-1.6v-2.3l1.5-1.6-2-3.5-2 .6-2-.9L14 3Z"/><circle cx="12" cy="12" r="3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4m0 3h.01"/>',
  cloud: '<path d="M7 18H6a4 4 0 0 1-.9-7.9 7 7 0 0 1 13.6-.6A4.5 4.5 0 0 1 19 18h-2m-8-1 2 2 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  wallet: '<path d="M20 8H5a2 2 0 0 1 0-4h13v4m2 0H5a2 2 0 0 1-2-2v13a2 2 0 0 0 2 2h15V8Zm-5 5h6v4h-6z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14v6Z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
  logout: '<path d="M9 4H4v16h5m5-13 5 5-5 5m-6-5h11"/>',
};
const icon = (name, cls = '') => `<svg aria-hidden="true" class="${cls}" viewBox="0 0 24 24">${paths[name] || paths.calendar}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

const store = new AgendaStore();
const main = document.querySelector('#main');
const modal = document.querySelector('#modal');
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: CONFIG.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const dayDate = key => new Date(`${key}T12:00:00Z`);
const initialDate = dayDate(todayKey());
const state = { route: 'dashboard', search: '', status: 'all', category: 'all', calendarPerson: '', month: new Date(initialDate.getFullYear(), initialDate.getMonth(), 1), selectedDay: todayKey(), dialogEvent: null, refreshing: false, refreshFailed: false };
const nav = [['dashboard', 'grid', 'Vue d’ensemble', 'Accueil'], ['calendar', 'calendar', 'Calendrier', 'Calendrier'], ['events', 'list', 'Événements', 'Événements'], ['people', 'users', 'Personnel', 'Personnel'], ['equipment', 'box', 'Équipements', 'Matériel']];
const formatDate = (value, options = {}) => new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.timeZone, day: 'numeric', month: 'short', ...options }).format(new Date(value));
const formatTime = value => new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date(value));
const money = value => new Intl.NumberFormat(CONFIG.locale, { maximumFractionDigits: 0 }).format(value);
const initials = name => String(name).trim().split(/\s+/).slice(0, 2).map(s => s[0] || '').join('').toUpperCase();
const categoryTag = event => `<span class="tag tag-${CATEGORIES[event.category]?.color || 'slate'}">${esc(CATEGORIES[event.category]?.label || 'Autre')}</span>`;
const statusTag = event => `<span class="tag status-${statusOf(event)}">${STATUS[statusOf(event)]}</span>`;
const timeRange = event => event.all_day ? 'Toute la journée' : `${formatTime(event.starts_at)} – ${formatTime(event.ends_at)}`;
const dateRange = event => { const end = new Date(new Date(event.ends_at).getTime() - (event.all_day ? 1 : 0)); return event.starts_at.slice(0, 10) === end.toISOString().slice(0, 10) ? formatDate(event.starts_at, { year: 'numeric' }) : `${formatDate(event.starts_at)} – ${formatDate(end, { year: 'numeric' })}`; };
const eventOnDay = (event, key) => event.status !== 'cancelled' && overlaps(event, { starts_at: `${key}T00:00:00Z`, ends_at: new Date(+new Date(`${key}T00:00:00Z`) + 86400000).toISOString() });
const personNames = ids => ids.map(id => store.resources.find(r => r.id === id)?.name || 'Ressource archivée');

function avatars(ids, label = false) {
  return `<div class="avatars" aria-label="${esc(personNames(ids).join(', '))}">${ids.slice(0, 3).map(id => { const name = store.resources.find(r => r.id === id)?.name || '?'; return `<span class="avatar" title="${esc(name)}">${esc(initials(name))}</span>`; }).join('')}${label ? `<span class="avatar-label">${ids.length} personne${ids.length > 1 ? 's' : ''} mobilisée${ids.length > 1 ? 's' : ''}</span>` : ids.length > 3 ? `<span class="avatar">+${ids.length - 3}</span>` : ''}</div>`;
}
function eventDate(event) { return `<div class="event-date"><strong>${formatDate(event.starts_at, { day: '2-digit', month: undefined })}</strong><span>${formatDate(event.starts_at, { day: undefined, month: 'short' }).replace('.', '')}</span></div>`; }
function empty(title, message, action = '') { return `<div class="empty-state">${icon('calendar')}<h3>${esc(title)}</h3><p>${esc(message)}</p>${action}</div>`; }
function addButton(label = 'Nouvel événement', action = 'new-event') { return store.canEdit ? `<button class="btn btn-primary" data-action="${action}" type="button" aria-label="${label}">${icon('plus')}<span class="btn-label">${label}</span></button>` : ''; }
function pageHeader(title, subtitle, actions = addButton()) { return `<div class="page-heading"><div><div class="eyebrow">L’ORGANISATION, EN ÉQUIPE</div><h1>${title}</h1><p>${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`; }
function eventRow(event) {
  return `<article class="event-row">${eventDate(event)}<div class="event-info"><button class="event-title" data-action="detail" data-id="${event.id}">${esc(event.name)}</button><div class="event-subtitle"><span>${icon('clock')}${esc(timeRange(event))}</span><span>${icon('pin')}${esc(event.location)}</span></div></div><div class="row-end">${categoryTag(event)}${avatars(event.people_ids)}<button class="icon-button" data-action="detail" data-id="${event.id}" aria-label="Voir ${esc(event.name)}">${icon('chevron')}</button></div></article>`;
}
function currentResourceState(resource) {
  const busy = store.events.some(e => e.status === 'confirmed' && new Date(e.starts_at) <= new Date() && new Date(e.ends_at) > new Date() && [...e.people_ids, ...e.equipment_ids].includes(resource.id));
  return !resource.active ? ['Archivé', 'busy'] : busy ? ['Occupé', 'busy'] : ['Disponible', ''];
}
function renderNav() {
  document.querySelector('#navigation').innerHTML = nav.map(([route, name, label]) => `<a href="#${route}" class="nav-item ${state.route === route ? 'active' : ''}" ${state.route === route ? 'aria-current="page"' : ''}>${icon(name)}<span>${label}</span>${route === 'events' ? `<span class="nav-count">${store.events.length}</span>` : ''}</a>`).join('');
  document.querySelector('#mobile-navigation').innerHTML = nav.map(([route, name, , label]) => `<a href="#${route}" ${state.route === route ? 'aria-current="page"' : ''} class="${state.route === route ? 'active' : ''}">${icon(name)}<span>${label}</span></a>`).join('');
  document.querySelector('#breadcrumb-title').textContent = nav.find(n => n[0] === state.route)?.[2] || 'Vue d’ensemble';
}
function updateAccess() {
  const banner = document.querySelector('#mode-banner');
  banner.hidden = !store.local && navigator.onLine && !state.refreshFailed;
  banner.classList.toggle('offline-banner', !navigator.onLine || state.refreshFailed);
  if (!navigator.onLine || state.refreshFailed) banner.innerHTML = 'Connexion indisponible. Les dernières données affichées peuvent être anciennes. <button data-action="refresh">Réessayer</button>';
  else if (store.local) banner.innerHTML = '<span><strong>Mode démo</strong> · Vos modifications restent sur cet appareil.</span><button data-action="settings">Activer l’agenda partagé</button>';
  else banner.textContent = '';
  document.querySelector('#sync-label').textContent = !navigator.onLine ? 'Hors connexion' : state.refreshFailed ? 'À actualiser' : store.local ? 'Démo locale' : store.member ? 'Agenda partagé' : 'Accès équipe';
  document.querySelector('#profile-initials').textContent = store.local ? 'SA' : initials(store.member?.display_name || store.user?.email || 'Équipe');
}

function render() {
  applyAppSettings();
  renderNav(); updateAccess();
  if (!store.local && !store.member) { renderLogin(); return; }
  if (state.route === 'dashboard') renderDashboard();
  else if (state.route === 'calendar') renderCalendar();
  else if (state.route === 'events') renderEvents();
  else renderResources();
}
function renderDashboard() {
  const upcoming = store.events.filter(e => ['upcoming', 'ongoing'].includes(statusOf(e))).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  const past = store.events.filter(e => statusOf(e) === 'past').sort((a, b) => new Date(b.ends_at) - new Date(a.ends_at));
  const people = store.resources.filter(r => r.kind === 'person' && r.active);
  const available = people.filter(r => currentResourceState(r)[0] === 'Disponible').length;
  const monthStart = `${dateKey(state.month)}T00:00:00Z`;
  const monthEnd = `${dateKey(new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1))}T00:00:00Z`;
  // Facturation rattachée au mois de début des événements confirmés.
  const monthlyBilling = store.events.filter(e => e.status === 'confirmed' && new Date(e.starts_at) >= new Date(monthStart) && new Date(e.starts_at) < new Date(monthEnd)).reduce((total, e) => total + Number(e.cost), 0);
  const next = upcoming[0];
  main.innerHTML = `${pageHeader('Place aux bons moments.', 'Planifiez, coordonnez et faites vivre vos événements.')}
    <section class="stats-grid" aria-label="Chiffres clés">
      <article class="stat-card"><div class="stat-top">Événements à venir<span class="stat-icon">${icon('calendar')}</span></div><div class="stat-value">${upcoming.length}</div><div class="stat-bottom"><b>Tout est au même endroit</b></div></article>
      <article class="stat-card"><div class="stat-top">Événements réalisés<span class="stat-icon">${icon('checkCircle')}</span></div><div class="stat-value">${past.length}</div><div class="stat-bottom">De beaux moments partagés</div></article>
      <article class="stat-card"><div class="stat-top">Personnel disponible<span class="stat-icon">${icon('users')}</span></div><div class="stat-value">${available}<small>/ ${people.length}</small></div><div class="stat-bottom">À cet instant</div></article>
      <article class="stat-card"><div class="stat-top">Facturation du mois<span class="stat-icon">${icon('wallet')}</span></div><div class="stat-value money">${money(monthlyBilling)}<small>${esc(CONFIG.currency)}</small></div><div class="stat-bottom">${formatDate(state.month, { month: 'long', year: 'numeric', day: undefined })} · événements confirmés</div></article>
    </section>
    <div class="dashboard-grid"><div class="dashboard-primary">
      ${next ? `<section class="feature-card"><div class="feature-top"><div class="feature-kicker">${icon('spark')}LE PROCHAIN RENDEZ-VOUS</div><span class="feature-time">${statusOf(next) === 'ongoing' ? 'En ce moment' : next.starts_at.slice(0, 10) === todayKey() ? 'Aujourd’hui' : formatDate(next.starts_at, { weekday: 'short' })}</span></div><h2>${esc(next.name)}</h2><div class="feature-meta"><span>${icon('calendar')}${esc(dateRange(next))}</span><span>${icon('clock')}${esc(timeRange(next))}</span></div><div class="feature-meta"><span>${icon('pin')}${esc(next.location)}</span></div><div class="feature-bottom">${avatars(next.people_ids, true)}<button class="btn" data-action="detail" data-id="${next.id}">Voir l’événement</button></div></section>` : `<section class="panel" style="margin-bottom:25px">${empty('Votre prochain rendez-vous vous attend', 'Créez un événement pour commencer à organiser les prochains temps forts de l’équipe.', addButton())}</section>`}
      <section><div class="section-heading"><h2>À l’horizon <span class="count-pill">${upcoming.length}</span></h2><a class="btn-text" href="#events" data-filter="upcoming">Tout voir</a></div><div class="panel">${upcoming.length ? upcoming.slice(0, 4).map(eventRow).join('') : empty('Un agenda ouvert aux possibilités', 'Les prochains événements apparaîtront ici.')}</div></section>
      <section class="history-section"><div class="section-heading"><h2>Dernièrement</h2><a class="btn-text" href="#events" data-filter="past">Voir l’historique</a></div><div class="panel">${past.length ? past.slice(0, 2).map(e => `<article class="history-line"><span class="history-check">${icon('check')}</span><div class="event-info"><button class="event-title" data-action="detail" data-id="${e.id}">${esc(e.name)}</button><div class="small muted">${formatDate(e.starts_at, { year: 'numeric' })}</div></div><span class="history-cost">${money(e.cost)} ${esc(CONFIG.currency)}</span></article>`).join('') : empty('L’histoire commence ici', 'Vos événements réalisés seront conservés dans cet espace.')}</div></section>
    </div><aside class="dashboard-aside" aria-label="Calendrier et équipe"><section class="panel calendar-panel" id="mini-calendar">${miniCalendar()}</section>
      <section class="panel panel-padded"><div class="availability-header"><h2>L’équipe, aujourd’hui</h2><a href="#people" class="btn-text">Voir tout</a></div>${people.length ? people.slice(0, 4).map(p => { const [label, cls] = currentResourceState(p); return `<div class="resource-preview"><span class="resource-avatar">${esc(initials(p.name))}</span><div><strong>${esc(p.name)}</strong><p>${esc(p.detail)}</p></div><span class="availability-state ${cls}">${label}</span></div>`; }).join('') : '<p class="small muted">Ajoutez les membres de votre équipe.</p>'}</section>
      <section class="tip-card">${icon('spark')}<h3>Chaque détail compte.</h3><p>Attribuez le personnel et le matériel à vos événements. Vous saurez tout de suite qui est disponible.</p></section>
    </aside></div>`;
}
function monthDays() {
  const first = new Date(state.month.getFullYear(), state.month.getMonth(), 1);
  const monday = addDays(first, -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(monday, i));
}
function miniCalendar() {
  return `<div class="calendar-heading"><h2>${formatDate(state.month, { month: 'long', year: 'numeric', day: undefined })}</h2><div class="calendar-arrows"><button class="icon-button" data-action="month-prev" aria-label="Mois précédent">${icon('left')}</button><button class="icon-button" data-action="month-next" aria-label="Mois suivant">${icon('chevron')}</button></div></div><div class="mini-week">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div><div class="mini-grid">${monthDays().map(day => { const key = dateKey(day); const hasEvent = store.events.some(e => eventOnDay(e, key)); return `<button class="mini-day ${day.getMonth() !== state.month.getMonth() ? 'outside' : ''} ${key === todayKey() ? 'today' : ''} ${hasEvent ? 'has-event' : ''}" data-action="select-day" data-day="${key}" aria-label="${formatDate(day, { weekday: 'long', year: 'numeric', month: 'long' })}${hasEvent ? ', événements prévus' : ''}" ${key === todayKey() ? 'aria-current="date"' : ''}>${day.getDate()}</button>`; }).join('')}</div><div class="calendar-legend"><span class="legend-dot today-legend">Aujourd’hui</span><span class="legend-dot">Événement prévu</span></div>`;
}
function renderCalendar() {
  const people = store.resources.filter(r => r.kind === 'person').sort((a, b) => a.name.localeCompare(b.name, CONFIG.locale));
  if (state.calendarPerson && !people.some(p => p.id === state.calendarPerson)) state.calendarPerson = '';
  const calendarEvents = state.calendarPerson ? store.events.filter(e => e.people_ids.includes(state.calendarPerson)) : store.events;
  const selected = calendarEvents.filter(e => eventOnDay(e, state.selectedDay)).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  main.innerHTML = `${pageHeader('Chaque moment a sa place.', 'Une vue claire sur les rendez-vous de votre équipe.')}
    <div class="calendar-filter"><label for="calendar-person">Calendrier de</label><select class="filter-select" id="calendar-person"><option value="">Toute l’équipe</option>${people.map(p => `<option value="${esc(p.id)}" ${state.calendarPerson === p.id ? 'selected' : ''}>${esc(p.name)}${p.active ? '' : ' (archivé)'}</option>`).join('')}</select></div>
    <div class="calendar-toolbar"><h2>${formatDate(state.month, { month: 'long', year: 'numeric', day: undefined })}</h2><div class="calendar-controls"><button class="btn" data-action="today">Aujourd’hui</button><button class="icon-button" data-action="month-prev" aria-label="Mois précédent">${icon('left')}</button><button class="icon-button" data-action="month-next" aria-label="Mois suivant">${icon('chevron')}</button></div></div>
    <section class="panel" aria-label="Calendrier mensuel"><div class="month-week">${['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'].map(d => `<span aria-label="${d}">${d.slice(0, 3)}.</span>`).join('')}</div><div class="month-grid">${monthDays().map(day => {
      const key = dateKey(day), events = calendarEvents.filter(e => eventOnDay(e, key));
      return `<div class="month-day ${day.getMonth() !== state.month.getMonth() ? 'outside' : ''} ${key === todayKey() ? 'today' : ''} ${key === state.selectedDay ? 'selected' : ''}"><div class="day-number"><button data-action="select-day" data-day="${key}" aria-label="${formatDate(day, { weekday: 'long', month: 'long', year: 'numeric' })}, ${events.length} événement(s)" ${key === todayKey() ? 'aria-current="date"' : ''}>${day.getDate()}</button></div>${events.slice(0, 3).map(e => `<button class="calendar-event tag-${CATEGORIES[e.category]?.color || 'slate'}" data-action="detail" data-id="${e.id}" aria-label="${esc(e.name)}, ${esc(timeRange(e))}" title="${esc(e.name)}">${e.all_day ? '' : formatTime(e.starts_at) + ' '}${esc(e.name)}</button>`).join('')}${events.length > 3 ? `<button class="more-events" data-action="select-day" data-day="${key}">+ ${events.length - 3}</button>` : ''}</div>`;
    }).join('')}</div></section>
    <section class="selected-day-section"><div class="section-heading"><h2>${formatDate(dayDate(state.selectedDay), { weekday: 'long', day: 'numeric', month: 'long' })}</h2>${store.canEdit ? '<button class="btn-text" data-action="new-event">Ajouter un événement</button>' : ''}</div><div class="panel">${selected.length ? selected.map(eventRow).join('') : empty('Rien de prévu pour ce jour', state.calendarPerson ? 'Aucun événement affecté à cette personne pour cette journée.' : 'Une journée libre pour imaginer la suite.')}</div></section><p class="hint" style="margin-top:15px">Toutes les heures sont affichées à l’heure de Conakry (UTC+0).</p>`;
}

function renderEvents() {
  main.innerHTML = `${pageHeader('Vos événements, réunis.', 'Des premières idées aux moments accomplis.', `<button class="btn secondary-action" data-action="export-csv">${icon('download')}Exporter</button>${addButton()}`)}
    <div class="toolbar"><div class="search-field">${icon('search')}<input type="search" id="search" value="${esc(state.search)}" placeholder="Rechercher un événement, un lieu…" aria-label="Rechercher un événement"></div><select class="filter-select" id="category-filter" aria-label="Filtrer par catégorie"><option value="all">Toutes les catégories</option>${Object.entries(CATEGORIES).map(([key, value]) => `<option value="${key}" ${state.category === key ? 'selected' : ''}>${value.label}</option>`).join('')}</select></div>
    <div class="toolbar"><div class="tabs" aria-label="Filtrer par statut">${[['all', 'Tous'], ['upcoming', 'À venir'], ['ongoing', 'En cours'], ['past', 'Réalisés'], ['draft', 'Brouillons'], ['cancelled', 'Annulés']].map(([key, value]) => `<button class="tab ${state.status === key ? 'active' : ''}" data-action="filter-status" data-status="${key}" aria-pressed="${state.status === key}">${value}</button>`).join('')}</div></div><div id="results" aria-live="polite">${eventsResults()}</div>`;
}
function filtered() { return filterEvents(store.events, state, store.resources); }
function eventsResults() {
  const events = filtered();
  if (state.status === 'past') events.reverse();
  if (!events.length) return `<div class="panel">${empty('Aucun événement à afficher', 'Essayez une autre recherche ou créez votre prochain événement.', state.search || state.status !== 'all' || state.category !== 'all' ? '<button class="btn" data-action="reset-filters">Réinitialiser les filtres</button>' : addButton())}</div>`;
  return `<section class="panel"><div class="table-wrapper"><table class="events-table"><thead><tr><th scope="col">ÉVÉNEMENT</th><th scope="col">DATE & HORAIRE</th><th scope="col" class="table-personnel">ÉQUIPE</th><th scope="col">STATUT</th><th scope="col">FACTURE CLIENT</th></tr></thead><tbody>${events.map(e => `<tr><td><button class="event-title" data-action="detail" data-id="${e.id}">${esc(e.name)}</button><div class="event-location">${esc(e.location)}</div><div style="margin-top:8px">${categoryTag(e)}</div></td><td><div class="table-date">${esc(dateRange(e))}</div><div class="table-time">${esc(timeRange(e))}</div></td><td class="table-personnel">${avatars(e.people_ids)}</td><td>${statusTag(e)}</td><td style="white-space:nowrap">${money(e.cost)}<span class="muted small"> ${esc(CONFIG.currency)}</span></td></tr>`).join('')}</tbody></table></div><div class="event-mobile-cards">${events.map(e => `<article class="event-mobile-card"><div class="mobile-card-head">${categoryTag(e)}${statusTag(e)}</div><div class="mobile-card-main">${eventDate(e)}<div class="event-info"><button class="event-title" data-action="detail" data-id="${e.id}">${esc(e.name)}</button><div class="event-subtitle"><span>${icon('clock')}${esc(timeRange(e))}</span><span>${icon('pin')}${esc(e.location)}</span></div></div></div><div class="mobile-card-footer">${avatars(e.people_ids)}<span>${money(e.cost)} ${esc(CONFIG.currency)}</span><button class="icon-button" data-action="detail" data-id="${e.id}" aria-label="Voir ${esc(e.name)}">${icon('chevron')}</button></div></article>`).join('')}</div><div class="table-bottom"><span>${events.length} événement${events.length > 1 ? 's' : ''} affiché${events.length > 1 ? 's' : ''}</span><span>Total facturé aux clients : <strong>${money(events.reduce((n, e) => n + Number(e.cost), 0))} ${esc(CONFIG.currency)}</strong></span></div></section>`;
}
function renderResources() {
  const person = state.route === 'people';
  main.innerHTML = `${pageHeader(person ? 'Les talents derrière chaque moment.' : 'Le bon matériel, au bon moment.', person ? 'Retrouvez votre équipe et ses disponibilités.' : 'Gardez un œil sur les équipements de vos événements.', addButton(person ? 'Ajouter une personne' : 'Ajouter un équipement', 'new-resource'))}
    <div class="toolbar"><div class="search-field">${icon('search')}<input type="search" id="resource-search" placeholder="${person ? 'Rechercher une personne…' : 'Rechercher un équipement…'}" aria-label="Rechercher une ressource"></div></div><div id="results">${resourceResults('')}</div><p class="hint" style="margin-top:20px">La disponibilité indiquée correspond à l’instant présent. Les conflits sont vérifiés sur les dates choisies lors de la création d’un événement.</p>`;
}
function resourceResults(search) {
  const kind = state.route === 'people' ? 'person' : 'equipment';
  const resources = store.resources.filter(r => r.kind === kind && `${r.name} ${r.detail}`.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'fr'));
  return resources.length ? `<section class="resource-grid">${resources.map(r => {
    const [label, cls] = currentResourceState(r);
    const count = store.events.filter(e => [...e.people_ids, ...e.equipment_ids].includes(r.id) && ['upcoming', 'ongoing'].includes(statusOf(e))).length;
    return `<article class="panel resource-card ${r.active ? '' : 'inactive'}"><div class="resource-card-head"><span class="resource-avatar ${kind === 'equipment' ? 'equipment-avatar' : ''}">${kind === 'person' ? esc(initials(r.name)) : icon('box')}</span>${store.canEdit ? `<button class="icon-button" data-action="edit-resource" data-id="${r.id}" aria-label="Modifier ${esc(r.name)}">${icon('edit')}</button>` : ''}</div><h3>${esc(r.name)}</h3><p>${esc(r.detail || (kind === 'person' ? 'Membre de l’équipe' : 'Équipement partagé'))}</p><div class="resource-card-footer"><span>${count} événement${count > 1 ? 's' : ''} à venir</span><span class="availability-state ${cls}">${label}</span></div></article>`;
  }).join('')}</section>` : `<section class="panel">${empty('Aucune ressource à afficher', search ? 'Essayez un autre nom.' : 'Ajoutez vos ressources pour les affecter aux prochains événements.', search ? '' : addButton(kind === 'person' ? 'Ajouter une personne' : 'Ajouter un équipement', 'new-resource'))}</section>`;
}

function showModal(title, subtitle, content, footer = '') {
  document.querySelector('#modal-content').innerHTML = `<div class="modal-header"><div><h2 id="modal-title">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><button class="icon-button" data-action="close-modal" aria-label="Fermer">${icon('close')}</button></div>${content}${footer}`;
  if (!modal.open) modal.showModal();
}
function showDetail(id) {
  const e = store.events.find(e => e.id === id); if (!e) return;
  state.dialogEvent = e;
  showModal('L’événement en détail', 'Les informations utiles, au même endroit.', `<div class="modal-body"><div class="detail-category">${categoryTag(e)}${statusTag(e)}</div><h3 class="detail-title">${esc(e.name)}</h3><dl class="detail-grid"><div class="detail-item">${icon('calendar')}<div><dt>DATE</dt><dd>${esc(dateRange(e))}</dd></div></div><div class="detail-item">${icon('clock')}<div><dt>HORAIRE · CONAKRY</dt><dd>${esc(timeRange(e))}</dd></div></div><div class="detail-item">${icon('pin')}<div><dt>LIEU</dt><dd>${esc(e.location)}</dd></div></div><div class="detail-item">${icon('wallet')}<div><dt>MONTANT FACTURÉ AU CLIENT</dt><dd>${money(e.cost)} ${esc(CONFIG.currency)}</dd></div></div></dl><div class="detail-section"><h3>Personnel mobilisé</h3><div class="chips">${e.people_ids.length ? personNames(e.people_ids).map(n => `<span class="chip">${esc(n)}</span>`).join('') : '<span class="muted small">Aucune personne affectée.</span>'}</div></div><div class="detail-section"><h3>Équipements réservés</h3><div class="chips">${e.equipment_ids.length ? personNames(e.equipment_ids).map(n => `<span class="chip">${esc(n)}</span>`).join('') : '<span class="muted small">Aucun équipement affecté.</span>'}</div></div>${e.notes ? `<div class="detail-section"><h3>Notes & informations</h3><p class="detail-notes">${esc(e.notes)}</p></div>` : ''}</div>`, `<div class="modal-footer spread">${store.canEdit ? `<button class="btn btn-danger" data-action="delete-event" data-id="${e.id}">${icon('trash')}Supprimer</button>` : '<span></span>'}<div><button class="btn" data-action="download-ics" data-id="${e.id}">${icon('download')}Calendrier</button>${store.canEdit ? `<button class="btn btn-teal" data-action="edit-event" data-id="${e.id}">${icon('edit')}Modifier</button>` : ''}</div></div>`);
}

function showEventForm(id) {
  if (!store.canEdit) return;
  const e = store.events.find(e => e.id === id);
  state.dialogEvent = e ? { ...e, people_ids: [...e.people_ids], equipment_ids: [...e.equipment_ids] } : null;
  const startKey = e?.starts_at.slice(0, 10) || (state.route === 'calendar' ? state.selectedDay : todayKey());
  const endKey = e ? new Date(new Date(e.ends_at).getTime() - (e.all_day ? 1 : 0)).toISOString().slice(0, 10) : startKey;
  showModal(e ? 'Modifier l’événement' : 'Un nouveau moment à partager', 'Les horaires sont à l’heure de Conakry (UTC+0).', `<form id="event-form"><div class="modal-body"><div class="form-error" id="form-error" role="alert" hidden></div><div class="form-grid">
    <div class="field full-width"><label for="event-name">Nom de l’événement <small>*</small></label><input class="input" id="event-name" name="name" required maxlength="150" placeholder="Ex. Rencontre des partenaires" value="${esc(e?.name || '')}"></div>
    <div class="field"><label for="event-location">Lieu <small>*</small></label><input class="input" id="event-location" name="location" required maxlength="250" placeholder="Salle, adresse, ville…" value="${esc(e?.location || '')}"></div>
    <div class="field"><label for="event-category">Catégorie</label><select id="event-category" name="category">${Object.entries(CATEGORIES).map(([key, category]) => `<option value="${key}" ${key === (e?.category || 'reunion') ? 'selected' : ''}>${category.label}</option>`).join('')}</select></div>
    <div class="full-width"><label class="checkbox-label"><input type="checkbox" name="all_day" ${e?.all_day ? 'checked' : ''}>Toute la journée / plusieurs jours</label></div>
    <div class="field"><label for="start-date">Début <small>*</small></label><div class="time-row"><input class="input" type="date" id="start-date" name="start_date" required value="${startKey}" aria-label="Date de début"><input class="input time-input" type="time" name="start_time" aria-label="Heure de début" required value="${e?.starts_at.slice(11, 16) || '09:00'}" ${e?.all_day ? 'hidden disabled' : ''}></div></div>
    <div class="field"><label for="end-date">Fin <small>*</small></label><div class="time-row"><input class="input" type="date" id="end-date" name="end_date" required value="${endKey}" aria-label="Date de fin"><input class="input time-input" type="time" name="end_time" aria-label="Heure de fin" required value="${e?.ends_at.slice(11, 16) || '10:00'}" ${e?.all_day ? 'hidden disabled' : ''}></div></div>
    <div class="hint full-width">Pour un événement sur plusieurs jours, le dernier jour sélectionné est inclus.</div>
    <div class="field"><label for="event-cost">Montant facturé au client (${esc(CONFIG.currency)})</label><input aria-describedby="invoice-hint" class="input" type="number" id="event-cost" name="cost" min="0" max="999999999999" step="1" required value="${e?.cost || 0}" inputmode="numeric"><p id="invoice-hint" class="hint">Montant total que le client doit payer pour cet événement.</p></div>
    <div class="field"><label for="event-status">État de préparation</label><select id="event-status" name="status"><option value="confirmed" ${e?.status === 'confirmed' ? 'selected' : ''}>Confirmé</option><option value="draft" ${e?.status === 'draft' ? 'selected' : ''}>Brouillon</option><option value="cancelled" ${e?.status === 'cancelled' ? 'selected' : ''}>Annulé</option></select></div>
    <div class="form-section full-width">LES RESSOURCES DE L’ÉVÉNEMENT</div>
    <div class="field full-width"><span class="field-label" id="people-options-label">Personnel disponible</span><div id="people-options" class="resource-options" role="group" aria-labelledby="people-options-label"></div></div>
    <div class="field full-width"><span class="field-label" id="equipment-options-label">Équipements</span><div id="equipment-options" class="resource-options" role="group" aria-labelledby="equipment-options-label"></div></div>
    <div class="field full-width"><label for="event-notes">Notes <small>facultatif</small></label><textarea id="event-notes" name="notes" maxlength="5000" placeholder="Déroulé, informations pratiques, points à préparer…">${esc(e?.notes || '')}</textarea></div>
  </div></div><div class="modal-footer"><button type="button" class="btn" data-action="close-modal">Annuler</button><button class="btn btn-teal" type="submit">${e ? 'Enregistrer les modifications' : 'Créer l’événement'}</button></div></form>`);
  updateResourceOptions(true);
}
function formEvent() {
  const form = document.querySelector('#event-form');
  const data = new FormData(form), allDay = data.get('all_day') === 'on';
  return { id: state.dialogEvent?.id || crypto.randomUUID(), name: String(data.get('name')).trim(), location: String(data.get('location')).trim(), category: data.get('category'),
    ...formInterval(data.get('start_date'), data.get('end_date'), data.get('start_time') || '09:00', data.get('end_time') || '10:00', allDay), all_day: allDay,
    cost: Number(data.get('cost')), status: data.get('status'), notes: String(data.get('notes')).trim(), people_ids: data.getAll('people_ids'), equipment_ids: data.getAll('equipment_ids'), ...(state.dialogEvent?.updated_at ? { updated_at: state.dialogEvent.updated_at } : {}) };
}
function updateResourceOptions(first = false) {
  const form = document.querySelector('#event-form'); if (!form) return;
  const checked = first ? [...(state.dialogEvent?.people_ids || []), ...(state.dialogEvent?.equipment_ids || [])] : [...form.querySelectorAll('.resource-options input:checked')].map(input => input.value);
  let event;
  try { event = formEvent(); } catch { return; }
  for (const [kind, field, container] of [['person', 'people_ids', '#people-options'], ['equipment', 'equipment_ids', '#equipment-options']]) {
    const resources = store.resources.filter(r => r.kind === kind && (r.active || checked.includes(r.id)));
    document.querySelector(container).innerHTML = resources.length ? resources.map(resource => {
      const busy = event.status === 'confirmed' && store.events.some(other => other.id !== event.id && other.status === 'confirmed' && overlaps(other, event) && [...other.people_ids, ...other.equipment_ids].includes(resource.id));
      const selected = checked.includes(resource.id);
      return `<label class="resource-option ${busy ? 'busy' : ''}"><input type="checkbox" name="${field}" value="${resource.id}" ${selected ? 'checked' : ''} ${busy && !selected ? 'disabled' : ''}><span>${esc(resource.name)}<small>${busy ? 'Déjà réservé sur ce créneau' : !resource.active ? 'Archivé · affectation existante' : resource.detail ? esc(resource.detail) : 'Disponible sur ce créneau'}</small></span></label>`;
    }).join('') : `<p class="hint">Aucun${kind === 'person' ? ' membre du personnel' : ' équipement'}. Ajoutez-en depuis l’onglet ${kind === 'person' ? 'Personnel' : 'Matériel'}.</p>`;
  }
}
function showResourceForm(id) {
  if (!store.canEdit) return;
  const r = store.resources.find(r => r.id === id), kind = r?.kind || (state.route === 'people' ? 'person' : 'equipment');
  showModal(r ? 'Modifier la ressource' : kind === 'person' ? 'Un talent rejoint l’équipe' : 'Ajouter un équipement', 'Les ressources peuvent ensuite être affectées à vos événements.', `<form id="resource-form" data-id="${r?.id || ''}" data-kind="${kind}"><div class="modal-body"><div class="form-error" id="form-error" role="alert" hidden></div><div class="form-grid"><div class="field full-width"><label for="resource-name">${kind === 'person' ? 'Nom complet' : 'Nom de l’équipement'} *</label><input id="resource-name" class="input" name="name" required maxlength="150" value="${esc(r?.name || '')}" placeholder="${kind === 'person' ? 'Prénom et nom' : 'Ex. Vidéoprojecteur Epson'}"></div><div class="field full-width"><label for="resource-detail">${kind === 'person' ? 'Rôle / spécialité' : 'Description / référence'}</label><input id="resource-detail" class="input" name="detail" maxlength="250" value="${esc(r?.detail || '')}"></div>${r ? `<label class="checkbox-label full-width"><input type="checkbox" name="active" ${r.active ? 'checked' : ''}>Ressource active</label><p class="hint full-width">Une ressource archivée reste visible dans les événements existants et ne sera plus proposée pour de nouvelles affectations.</p>` : ''}</div></div><div class="modal-footer"><button class="btn" type="button" data-action="close-modal">Annuler</button><button class="btn btn-teal" type="submit">Enregistrer</button></div></form>`);
}

function showSettings() {
  if (!store.local && store.member) return openAppSettings();
  showModal('Votre espace, vos accès', 'Un agenda simple, avec des données qui vous appartiennent.', `<div class="modal-body"><section class="settings-section"><h3>${store.local ? 'Démonstration sur cet appareil' : 'Votre compte d’équipe'}</h3><p>${store.local ? 'Les exemples et vos modifications sont enregistrés uniquement dans ce navigateur. Pour partager les données entre tous les membres, connectez votre projet Supabase gratuit.' : `${esc(store.member?.display_name || store.user?.email || 'Non connecté')} · ${store.canEdit ? 'Gestion des événements' : 'Consultation'}. Les comptes sont créés par la personne responsable de l’équipe.`}</p>${store.local ? '<a class="guide-link" href="./GUIDE.html" target="_blank" rel="noopener">Ouvrir le guide GitHub Pages + Supabase</a>' : ''}${!store.local && store.user ? '<div style="margin-top:15px"><button class="btn" data-action="logout">Se déconnecter</button></div>' : ''}</section><section class="settings-section"><h3>Sauvegarder les informations</h3><p>Téléchargez les événements et les ressources au format JSON pour conserver une copie. L’export CSV des événements est disponible dans l’onglet Événements.</p><div class="settings-actions"><button class="btn" data-action="export-json">${icon('download')}Sauvegarder en JSON</button><button class="btn" data-action="export-csv">${icon('download')}Exporter en CSV</button></div></section><section class="settings-section"><h3>Repères de l’équipe</h3><p>Devise : ${esc(CONFIG.currency)} · Fuseau horaire : Conakry (UTC+0).</p></section>${store.local ? '<section class="settings-section"><h3>Commencer votre agenda</h3><p>Vous pouvez retirer tous les exemples pour saisir vos propres événements, ou restaurer la démonstration.</p><div class="settings-actions"><button class="btn" data-action="reset-demo">Restaurer les exemples</button><button class="btn btn-danger" data-action="clear-demo">Effacer les données locales</button></div></section>' : ''}</div>`, '<div class="modal-footer"><button class="btn btn-teal" data-action="close-modal">Fermer</button></div>');
}
function renderLogin(error = '') {
  main.innerHTML = `<section class="panel login-card"><img class="login-logo" src="./assets/logo-siak.jpeg" alt="SIAK Multi Services"><div class="eyebrow" style="margin-top:22px">BIENVENUE DANS VOTRE ESPACE</div><h1>L’équipe se retrouve ici.</h1><p>Connectez-vous pour retrouver l’agenda partagé et les prochains événements.</p><form id="login-form"><div class="form-error" id="login-error" role="alert" ${error ? '' : 'hidden'}>${esc(error)}</div><div class="field"><label for="login-email">Adresse e-mail</label><input id="login-email" class="input" type="email" name="email" required autocomplete="username" placeholder="vous@exemple.com"></div><div class="field"><label for="login-password">Mot de passe</label><input id="login-password" class="input" type="password" name="password" required autocomplete="current-password"></div><button class="btn btn-teal" type="submit">Se connecter</button></form><p class="hint" style="margin-top:20px">Besoin d’un accès ou d’un nouveau mot de passe ? Contactez la personne responsable de votre équipe.</p>${store.user ? '<button class="btn" data-action="logout">Se déconnecter</button>' : ''}</section>`;
}
function showConfirm(title, message, action, id = '') {
  showModal(title, '', `<div class="modal-body"><p class="small muted">${esc(message)}</p><div class="form-error" id="form-error" role="alert" hidden style="margin-top:18px"></div></div>`, `<div class="modal-footer"><button class="btn" data-action="close-modal">Annuler</button><button class="btn btn-danger" data-action="${action}" data-id="${id}">Confirmer</button></div>`);
}
let toastTimer;
function toast(message, error = false) { const el = document.querySelector('#toast'); clearTimeout(toastTimer); el.textContent = message; el.classList.toggle('error', error); el.hidden = false; toastTimer = setTimeout(() => el.hidden = true, error ? 9000 : 4500); }
function showFormError(error, selector = '#form-error') { const el = document.querySelector(selector); if (!el) return toast(error.message || String(error), true); el.textContent = error.message || String(error); el.hidden = false; el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
function download(content, name, type) { const url = URL.createObjectURL(new Blob([content], { type })); const link = document.createElement('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function exportCSV() {
  const safe = value => '"' + (/^[=+@\-\t\r]/.test(String(value)) ? "'" : '') + String(value ?? '').replace(/"/g, '""') + '"';
  const rows = [['Nom', 'Lieu', 'Début (UTC)', 'Fin exclusive (UTC)', 'Journée entière', 'Catégorie', 'Statut', `Montant facturé au client (${CONFIG.currency})`, 'Personnel', 'Équipements', 'Notes'], ...filtered().map(e => [e.name, e.location, e.starts_at, e.ends_at, e.all_day ? 'Oui' : 'Non', CATEGORIES[e.category]?.label, STATUS[statusOf(e)], e.cost, personNames(e.people_ids).join(', '), personNames(e.equipment_ids).join(', '), e.notes])];
  download('\uFEFF' + rows.map(row => row.map(safe).join(';')).join('\r\n'), `siak-evenements-${todayKey()}.csv`, 'text/csv;charset=utf-8');
}
async function refresh(manual = false) {
  if (state.refreshing || (!store.local && !store.member)) return;
  state.refreshing = true;
  try { await store.refresh(); state.refreshFailed = false; if (!modal.open && !document.querySelector('#search:focus, #resource-search:focus')) render(); else updateAccess(); if (manual) toast('Agenda actualisé.'); }
  catch (error) { state.refreshFailed = true; if (!store.local && !store.member) { modal.close(); render(); renderLogin(error.message); } else updateAccess(); if (manual) toast(`Actualisation impossible : ${error.message}`, true); }
  finally { state.refreshing = false; }
}

document.addEventListener('click', async event => {
  const filterLink = event.target.closest('[data-filter]');
  if (filterLink) { state.status = filterLink.dataset.filter; state.search = ''; state.category = 'all'; if (state.route === 'events') renderEvents(); }
  const button = event.target.closest('[data-action]'); if (!button || button.disabled) return;
  const action = button.dataset.action, id = button.dataset.id;
  try {
    if (action === 'close-modal') modal.close();
    else if (action === 'new-event') showEventForm();
    else if (action === 'edit-event') showEventForm(id);
    else if (action === 'detail') showDetail(id);
    else if (action === 'new-resource') showResourceForm();
    else if (action === 'edit-resource') showResourceForm(id);
    else if (action === 'settings' || action === 'account') showSettings();
    else if (action === 'filter-status') { state.status = button.dataset.status; document.querySelectorAll('.tab').forEach(tab => { const active = tab.dataset.status === state.status; tab.classList.toggle('active', active); tab.setAttribute('aria-pressed', active); }); document.querySelector('#results').innerHTML = eventsResults(); }
    else if (action === 'reset-filters') { state.search = ''; state.status = 'all'; state.category = 'all'; renderEvents(); }
    else if (action === 'month-prev' || action === 'month-next') { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + (action === 'month-next' ? 1 : -1), 1); if (state.route === 'calendar') renderCalendar(); else renderDashboard(); }
    else if (action === 'today') { state.selectedDay = todayKey(); const date = dayDate(todayKey()); state.month = new Date(date.getFullYear(), date.getMonth(), 1); renderCalendar(); }
    else if (action === 'select-day') { state.selectedDay = button.dataset.day; if (state.route !== 'calendar') location.hash = 'calendar'; else renderCalendar(); }
    else if (action === 'download-ics') { const e = store.events.find(e => e.id === id); if (e) download(toICS(e), 'evenement.ics', 'text/calendar;charset=utf-8'); }
    else if (action === 'export-csv') exportCSV();
    else if (action === 'export-json') { download(JSON.stringify({ version: 1, exported_at: new Date().toISOString(), events: store.events, resources: store.resources }, null, 2), `siak-sauvegarde-${todayKey()}.json`, 'application/json'); toast('Sauvegarde téléchargée.'); }
    else if (action === 'refresh') await refresh(true);
    else if (action === 'delete-event') showConfirm('Supprimer cet événement ?', 'Cet événement et ses réservations seront supprimés. Vous pouvez aussi modifier son état en « Annulé » pour le conserver dans l’historique.', 'confirm-delete', id);
    else if (action === 'confirm-delete') { button.disabled = true; await store.deleteEvent(state.dialogEvent); modal.close(); render(); toast('Événement supprimé. Les ressources sont libérées.'); }
    else if (action === 'reset-demo' || action === 'clear-demo') showConfirm(action === 'clear-demo' ? 'Commencer avec un agenda vide ?' : 'Restaurer les exemples ?', 'Les événements et ressources enregistrés sur cet appareil seront remplacés. Téléchargez une sauvegarde JSON avant de continuer si vous souhaitez les conserver.', action === 'clear-demo' ? 'confirm-clear' : 'confirm-reset');
    else if (action === 'confirm-clear' || action === 'confirm-reset') { await store.resetDemo(action === 'confirm-clear'); modal.close(); render(); toast(action === 'confirm-clear' ? 'Votre agenda est prêt à accueillir vos événements.' : 'Exemples restaurés.'); }
    else if (action === 'logout') { await store.logout(); modal.close(); render(); }
  } catch (error) { if (modal.open && document.querySelector('#form-error')) showFormError(error); else toast(error.message || String(error), true); }
  finally { if (button.isConnected) button.disabled = false; }
});
document.addEventListener('input', event => {
  if (event.target.id === 'search') { state.search = event.target.value; document.querySelector('#results').innerHTML = eventsResults(); }
  if (event.target.id === 'resource-search') document.querySelector('#results').innerHTML = resourceResults(event.target.value);
});
document.addEventListener('change', event => {
  if (event.target.id === 'calendar-person') { state.calendarPerson = event.target.value; renderCalendar(); document.querySelector('#calendar-person').focus(); }
  if (event.target.id === 'category-filter') { state.category = event.target.value; document.querySelector('#results').innerHTML = eventsResults(); }
  if (event.target.closest('#event-form') && ['start_date', 'end_date', 'start_time', 'end_time', 'all_day', 'status'].includes(event.target.name)) {
    const form = document.querySelector('#event-form');
    if (event.target.name === 'all_day') form.querySelectorAll('.time-input').forEach(input => { input.hidden = event.target.checked; input.disabled = event.target.checked; });
    if (event.target.name === 'start_date' && form.elements.end_date.value < event.target.value) form.elements.end_date.value = event.target.value;
    updateResourceOptions();
  }
});
document.addEventListener('submit', async event => {
  const form = event.target; if (!['event-form', 'resource-form', 'login-form'].includes(form.id)) return;
  event.preventDefault(); const button = form.querySelector('[type=submit]'); button.disabled = true; const original = button.textContent; button.textContent = 'Enregistrement…';
  try {
    if (form.id === 'event-form') { await store.saveEvent(formEvent()); modal.close(); render(); toast('Événement enregistré. À vous de le faire vivre !'); }
    if (form.id === 'resource-form') { const data = new FormData(form); await store.saveResource({ id: form.dataset.id || crypto.randomUUID(), kind: form.dataset.kind, name: String(data.get('name')).trim(), detail: String(data.get('detail')).trim(), active: form.dataset.id ? data.get('active') === 'on' : true }); modal.close(); render(); toast('Ressource enregistrée.'); }
    if (form.id === 'login-form') { const data = new FormData(form); await store.login(String(data.get('email')).trim(), String(data.get('password'))); render(); toast('Bienvenue dans l’agenda de votre équipe.'); }
  } catch (error) { showFormError(error, form.id === 'login-form' ? '#login-error' : '#form-error'); }
  finally { if (button.isConnected) { button.disabled = false; button.textContent = original; } }
});
modal.addEventListener('click', event => { if (event.target === modal) { const rect = modal.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) modal.close(); } });
window.addEventListener('hashchange', () => { state.route = nav.some(n => n[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard'; render(); window.scrollTo(0, 0); });
window.addEventListener('storage', event => { if (event.key === 'siak-agenda-demo-v1' && store.local) refresh(); });
window.addEventListener('online', () => { updateAccess(); refresh(); });
window.addEventListener('offline', updateAccess);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

async function start() {
  state.route = nav.some(n => n[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  document.title = `${CONFIG.name} — L’organisation, en équipe`;
  try {
    await store.init(async () => { try { await store.loadSession(); render(); } catch (error) { render(); renderLogin(error.message); } });
    render();
  } catch (error) {
    if (!store.local && store.client) { render(); renderLogin(error.message); }
    else { renderNav(); updateAccess(); main.innerHTML = `<section class="panel">${empty('L’agenda n’a pas pu démarrer', error.message, '<button class="btn" data-action="settings">Paramètres et sauvegarde</button>')}</section>`; }
  }
  async function poll() { if (!document.hidden) await refresh(); setTimeout(poll, Number(store.settings.refresh_seconds || 30) * 1000); }
  setTimeout(poll, Number(store.settings.refresh_seconds || 30) * 1000);
}
function applyAppSettings() {
  CONFIG.name = store.settings.app_name;
  CONFIG.currency = store.settings.currency;
  document.title = CONFIG.name + ' — L’organisation, en équipe';
  const footer = document.querySelector('.page-footer span:last-child');
  if (footer) footer.textContent = CONFIG.name;
}
initializeSettingsUI({ store, modal, showModal, icon, esc, toast, render, applySettings: applyAppSettings });
start();
