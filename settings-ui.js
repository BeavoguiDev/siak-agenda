import { ROLES, roleOf, loadUsers, saveUser, createUser, removeUser, saveSettings } from './administration.js';

let ctx, activeTab = 'account', users = [], selectedUser = null;
const tabs = () => `<div class="tabs settings-tabs" aria-label="Rubriques des paramètres">${[['account','Mon compte'],['general','Application'],...(ctx.store.isAdmin ? [['users','Utilisateurs']] : []),['backup','Sauvegardes']].map(([id,label]) => `<button type="button" class="tab ${activeTab===id?'active':''}" data-settings-tab="${id}" aria-pressed="${activeTab===id}">${label}</button>`).join('')}</div>`;
const errorBox = '<div class="form-error" id="settings-error" role="alert" hidden></div>';
const field = (id, label, value = '', extra = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" name="${id}" value="${ctx.esc(value)}" ${extra}></div>`;
const roleOptions = role => Object.entries(ROLES).map(([id,label]) => `<option value="${id}" ${id===role?'selected':''}>${label}</option>`).join('');
function accountPane() {
  const s = ctx.store;
  return `<div class="settings-account"><span class="resource-avatar">${ctx.esc(s.member.display_name.slice(0,1).toUpperCase())}</span><div><h3>${ctx.esc(s.member.display_name)}</h3><p class="hint">${ctx.esc(s.user.email)} · ${ROLES[roleOf(s.member)]}</p></div></div>
    <form data-settings-form="profile">${field('profile-name','Nom affiché',s.member.display_name,'required maxlength="150" autocomplete="name"')}<button type="submit" class="btn btn-teal">Enregistrer mon nom</button></form>
    <section class="settings-section"><h3>Mot de passe</h3><form data-settings-form="password">${field('current-password','Mot de passe actuel','','type="password" autocomplete="current-password" required')}${field('new-password','Nouveau mot de passe','','type="password" autocomplete="new-password" required minlength="12" maxlength="128"')}${field('confirm-password','Confirmer le nouveau mot de passe','','type="password" autocomplete="new-password" required minlength="12" maxlength="128"')}<p class="hint">Utilisez au moins 12 caractères. Votre mot de passe n’est jamais enregistré dans l’agenda.</p><button type="submit" class="btn">Modifier mon mot de passe</button></form></section>
    <div class="settings-section"><button class="btn" data-action="logout">${ctx.icon('logout')}Se déconnecter</button></div>`;
}
function generalPane() {
  const s=ctx.store, p=s.settings;
  if (!s.administrationReady) return '<p class="notice">La gestion intégrée sera disponible après son activation par votre responsable.</p>';
  const disabled=s.isAdmin?'':'disabled';
  return `<form data-settings-form="general"><div class="form-grid"><div class="full-width">${field('app-name','Nom de l’application',p.app_name,`required maxlength="80" ${disabled}`)}</div><div class="full-width">${field('organization','Organisation',p.organization,`required maxlength="150" ${disabled}`)}</div><div class="field"><label for="currency">Devise des factures</label><select id="currency" name="currency" ${disabled}>${['GNF','XOF','EUR','USD'].map(value=>`<option ${value===p.currency?'selected':''}>${value}</option>`).join('')}</select></div><div class="field"><label for="refresh-seconds">Actualiser l’agenda</label><select id="refresh-seconds" name="refresh-seconds" ${disabled}>${[30,60,120].map(value=>`<option value="${value}" ${value===p.refresh_seconds?'selected':''}>Toutes les ${value} secondes</option>`).join('')}</select></div></div><p class="hint">Heure de Conakry (UTC+0). Les montants sont saisis en unités entières. Un changement de devise ne convertit pas les montants existants.</p>${s.isAdmin?'<button class="btn btn-teal" type="submit">Enregistrer les paramètres</button>':'<p class="hint">Seul un administrateur peut modifier ces réglages.</p>'}</form>`;
}
function backupPane() { return `<h3>Conserver une copie de l’agenda</h3><p class="hint">Téléchargez les événements et les ressources. Les comptes et les mots de passe ne sont pas inclus dans les sauvegardes.</p><div class="settings-actions"><button class="btn" data-action="export-json">${ctx.icon('download')}Sauvegarder en JSON</button><button class="btn" data-action="export-csv">${ctx.icon('download')}Exporter en CSV</button></div>`; }
function userList(search='') {
  const q=search.trim().toLocaleLowerCase('fr');
  return users.filter(user=>`${user.display_name} ${user.email}`.toLocaleLowerCase('fr').includes(q)).map(user=>`<article class="admin-user"><div class="admin-user-info"><strong>${ctx.esc(user.display_name)}</strong><span>${ctx.esc(user.email)}</span><div><span class="tag ${user.is_admin?'tag-orange':'tag-slate'}">${ROLES[roleOf(user)]}</span> <span class="tag ${user.active?'status-upcoming':'status-cancelled'}">${user.active?'Actif':'Désactivé'}</span>${user.user_id===ctx.store.user.id?' <span class="hint">Vous</span>':''}</div></div><div class="admin-user-actions"><button class="icon-button" type="button" data-settings-edit="${user.user_id}" aria-label="Modifier ${ctx.esc(user.display_name)}">${ctx.icon('edit')}</button>${user.user_id!==ctx.store.user.id?`<button class="icon-button" type="button" data-settings-remove="${user.user_id}" aria-label="Supprimer l’accès de ${ctx.esc(user.display_name)}">${ctx.icon('trash')}</button>`:''}</div></article>`).join('') || '<p class="hint">Aucun utilisateur trouvé.</p>';
}
async function showUsers() {
  try {
    users=await loadUsers(ctx.store);
    if (!ctx.modal.open || activeTab!=='users') return;
    document.querySelector('#settings-pane').innerHTML=`<div class="section-heading"><h3>Les accès à votre équipe</h3><button type="button" class="btn btn-teal" data-settings-new>${ctx.icon('plus')}Ajouter</button></div><p class="hint">Les utilisateurs peuvent se connecter. Le personnel, géré séparément, est affecté aux événements.</p><input class="input" type="search" id="settings-user-search" aria-label="Rechercher un utilisateur" placeholder="Rechercher un nom ou un e-mail…"><div id="settings-users-list">${userList()}</div>`;
  } catch(error) { showError(error); }
}
function showError(error) { const el=document.querySelector('#settings-error'); if(el){el.textContent=error.message||'Action impossible. Réessayez.';el.hidden=false;el.scrollIntoView({block:'nearest'});} }
function userForm(user) {
  selectedUser=user||null;
  document.querySelector('#settings-error').hidden=true;
  document.querySelector('#settings-pane').innerHTML=`<h3>${user?'Modifier l’utilisateur':'Créer un utilisateur'}</h3><form data-settings-form="user">${field('user-name','Nom complet',user?.display_name||'','required maxlength="150"')}${field('user-email','Adresse e-mail',user?.email||'',`type="email" autocomplete="off" required maxlength="254" ${user?'disabled':''}`)}<div class="field"><label for="user-role">Rôle</label><select id="user-role" name="user-role">${roleOptions(user?roleOf(user):'viewer')}</select></div><p class="hint">Consultation : lire et exporter. Gestionnaire : gérer les événements et les ressources. Administrateur : gérer également les réglages et les comptes.</p>${user?`<label class="checkbox-label"><input type="checkbox" name="user-active" ${user.active?'checked':''}>Accès actif à l’agenda</label><p class="hint">Désactiver l’accès conserve les événements et le personnel. Au moins un administrateur doit rester actif.</p>`:`${field('user-password','Mot de passe initial','','type="password" autocomplete="new-password" required minlength="12" maxlength="128"')}<p class="hint">Utilisez de 12 à 128 caractères. Transmettez ce mot de passe en privé. La personne pourra le modifier dans Mon compte. Aucun e-mail automatique n’est envoyé.</p>`}<div class="settings-actions"><button class="btn" type="button" data-settings-tab="users">Annuler</button><button class="btn btn-teal" type="submit">${user?'Enregistrer les accès':'Créer le compte'}</button></div></form>`;
}
export function openAppSettings() {
  const s=ctx.store;
  if (!s.member || !s.user) return;
  ctx.showModal('Paramètres & utilisateurs',s.settings.organization,`<div class="modal-body settings-body">${tabs()}${errorBox}<div id="settings-pane">${activeTab==='account'?accountPane():activeTab==='general'?generalPane():activeTab==='backup'?backupPane():'<p class="hint">Chargement des utilisateurs…</p>'}</div></div>`,'<div class="modal-footer"><button class="btn" data-action="close-modal">Fermer</button></div>');
  if(activeTab==='users') { if(s.isAdmin) showUsers(); else {activeTab='account';openAppSettings();} }
}
function confirmRemoval(user) {
  if (!user || user.user_id===ctx.store.user.id) return;
  document.querySelector('#settings-error').hidden=true;
  document.querySelector('#settings-pane').innerHTML=`<h3>Supprimer cet accès ?</h3><p><strong>${ctx.esc(user.display_name)}</strong><br>${ctx.esc(user.email)}</p><p class="hint">Cette personne n’aura plus accès à l’agenda et sera retirée de la liste. Les événements et le personnel sont conservés. Son compte de connexion reste dans Supabase et pourra être rattaché à l’équipe par votre responsable.</p><div class="settings-actions"><button class="btn" type="button" data-settings-tab="users">Annuler</button><button class="btn btn-danger" type="button" data-settings-confirm-remove="${user.user_id}">Supprimer l’accès</button></div>`;
  document.querySelector('#settings-pane').scrollIntoView({block:'nearest'});
}
export function initializeSettingsUI(context) {
  ctx=context;
  ctx.modal.addEventListener('click',async event=>{
    const tab=event.target.closest('[data-settings-tab]');
    if(tab){activeTab=tab.dataset.settingsTab;openAppSettings();}
    const edit=event.target.closest('[data-settings-edit]');
    if(edit&&ctx.store.isAdmin) userForm(users.find(user=>user.user_id===edit.dataset.settingsEdit));
    if(event.target.closest('[data-settings-new]')&&ctx.store.isAdmin) userForm(null);
    const remove=event.target.closest('[data-settings-remove]');
    if(remove&&ctx.store.isAdmin) confirmRemoval(users.find(user=>user.user_id===remove.dataset.settingsRemove));
    const confirm=event.target.closest('[data-settings-confirm-remove]');
    if(confirm&&ctx.store.isAdmin&&!confirm.disabled) {
      confirm.disabled=true;
      try {
        const user=users.find(user=>user.user_id===confirm.dataset.settingsConfirmRemove);
        if(!user) throw new Error('Compte introuvable. Rechargez la liste.');
        await removeUser(ctx.store,user); await showUsers();ctx.toast('Accès supprimé. Les événements ont été conservés.');
      } catch(error) {showError(error);}
      finally {if(confirm.isConnected)confirm.disabled=false;}
    }
  });
  ctx.modal.addEventListener('input',event=>{if(event.target.id==='settings-user-search') document.querySelector('#settings-users-list').innerHTML=userList(event.target.value);});
  ctx.modal.addEventListener('submit',async event=>{
    const form=event.target, kind=form.dataset.settingsForm;
    if(!kind)return;
    event.preventDefault();
    const button=form.querySelector('[type=submit]');button.disabled=true;
    const data=new FormData(form), s=ctx.store;
    document.querySelector('#settings-error').hidden=true;
    try {
      if(kind==='general') {await saveSettings(s,{app_name:data.get('app-name'),organization:data.get('organization'),currency:data.get('currency'),refresh_seconds:data.get('refresh-seconds')});ctx.applySettings();}
      if(kind==='profile') {
        const result=await s.client.rpc('save_my_agenda_profile',{p_name:data.get('profile-name')});
        if(result.error)throw result.error;s.member=result.data;
      }
      if(kind==='password') {
        const password=String(data.get('new-password'));
        if(password!==data.get('confirm-password'))throw new Error('Les deux nouveaux mots de passe doivent être identiques.');
        const verified=await s.client.auth.signInWithPassword({email:s.user.email,password:String(data.get('current-password'))});
        if(verified.error)throw new Error('Le mot de passe actuel est incorrect.');
        const result=await s.client.auth.updateUser({password});
        if(result.error)throw result.error;
        form.reset();
      }
      if(kind==='user') {
        const input={name:String(data.get('user-name')).trim(),role:data.get('user-role')};
        if(selectedUser) await saveUser(s,{...input,id:selectedUser.user_id,active:data.get('user-active')==='on',updated_at:selectedUser.updated_at});
        else await createUser(s,{...input,email:String(data.get('user-email')).trim(),password:String(data.get('user-password'))});
        await s.refresh();ctx.applySettings();
        if(!s.member){ctx.modal.close();ctx.render();return;}
      }
      ctx.render();openAppSettings();ctx.toast(kind==='password'?'Mot de passe modifié.':'Modifications enregistrées.');
    } catch(error){if(!s.member){ctx.modal.close();ctx.render();ctx.toast(error.message,true);}else showError(error);}
    finally {if(button.isConnected)button.disabled=false;}
  });
}
