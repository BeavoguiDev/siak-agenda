import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdmin, roleOf, validateSettings, validateUser, loadUsers, saveUser, createUser, saveSettings } from '../administration.js';
test('les gestionnaires et comptes désactivés n’accèdent pas aux opérations administratives',async()=>{
  for(const member of [null,{active:true,can_edit:true,is_admin:false},{active:false,is_admin:true}]) {
    const store={member,user:{id:'me'},client:new Proxy({},{get(){throw new Error('Le client ne doit pas être appelé');}})};
    assert.throws(()=>requireAdmin(store),/administrateurs/);
    for(const operation of [loadUsers,saveUser,createUser,saveSettings]) await assert.rejects(()=>operation(store,{}),/administrateurs/);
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
});
