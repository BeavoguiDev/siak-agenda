import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdmin, roleOf, validateSettings, validateUser, loadUsers, saveUser, createUser, removeUser, saveSettings } from '../administration.js';
test('les gestionnaires et comptes désactivés n’accèdent pas aux opérations administratives',async()=>{
  for(const member of [null,{active:true,can_edit:true,is_admin:false},{active:false,is_admin:true}]) {
    const store={member,user:{id:'me'},client:new Proxy({},{get(){throw new Error('Le client ne doit pas être appelé');}})};
    assert.throws(()=>requireAdmin(store),/administrateurs/);
    for(const operation of [loadUsers,saveUser,createUser,removeUser,saveSettings]) await assert.rejects(()=>operation(store,{}),/administrateurs/);
  }
});
test('les rôles sont distincts, même si un gestionnaire peut modifier les événements',()=>{
  assert.equal(roleOf({is_admin:true,can_edit:true}),'admin');
  assert.equal(roleOf({can_edit:true}),'editor');
  assert.equal(roleOf({can_edit:false}),'viewer');
});
test('les paramètres refusent devises et intervalles non pris en charge',()=>{
  const input={app_name:'  Mon agenda  ',organization:'SIAK',currency:'GNF',refresh_seconds:'60'};
  assert.equal(validateSettings(input).app_name,'Mon agenda');
  assert.equal(validateSettings(input).refresh_seconds,60);
  assert.throws(()=>validateSettings({...input,currency:'INVALID'}),/Devise/);
  assert.throws(()=>validateSettings({...input,refresh_seconds:1}),/Intervalle/);
});
test('un compte doit avoir un rôle reconnu, un e-mail valide et un mot de passe suffisamment long',()=>{
  const input={name:'Paul',email:'paul@example.com',role:'viewer',password:'long-example-123'};
  assert.equal(validateUser(input,true).name,'Paul');
  assert.throws(()=>validateUser({...input,password:'court'},true),/mot de passe/);
  assert.throws(()=>validateUser({...input,email:'invalide'},true),/e-mail/);
  assert.throws(()=>validateUser({...input,role:'owner'},true),/rôle/);
  assert.throws(()=>validateUser({...input,password:undefined},true),/mot de passe/);
});

const adminStore = client => ({user:{id:'me'},member:{active:true,is_admin:true},client});
const newUser = {name:'Alice',email:'alice@example.com',role:'viewer',password:'example-only-123'};
test('la création transmet le JWT de session à la fonction et relaie son erreur',async()=>{
  const store=adminStore({auth:{getSession:async()=>({data:{session:{access_token:'test-session'}}})},functions:{invoke:async(name,options)=>{
    assert.equal(name,'agenda-admin');assert.equal(options.headers.Authorization,'Bearer test-session');
    assert.equal(options.body.email,newUser.email);
    return {error:{context:new Response(JSON.stringify({error:'Adresse déjà utilisée.'}))}};
  }}});
  await assert.rejects(()=>createUser(store,newUser),/Adresse déjà utilisée/);
});
test('une session absente bloque la création avant tout appel serveur',async()=>{
  const store=adminStore({auth:{getSession:async()=>({data:{session:null}})},functions:{invoke(){assert.fail('Aucun appel sans session');}}});
  await assert.rejects(()=>createUser(store,newUser),/session a expiré/);
});
test('la suppression interdit son propre accès et transmet la version du compte ciblé',async()=>{
  const store=adminStore({rpc:async(name,args)=>{
    assert.equal(name,'delete_agenda_user');assert.deepEqual(args,{p_id:'other',p_version:'version'});return {};
  }});
  await assert.rejects(()=>removeUser(store,{user_id:'me'}),/propre accès/);
  await removeUser(store,{user_id:'other',updated_at:'version'});
});
