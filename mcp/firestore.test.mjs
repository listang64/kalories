import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { handle } from './server.mjs'

const auth='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1'
const root='http://127.0.0.1:8089/v1/projects/demo-kalories/databases/(default)/documents'
const resource='projects/demo-kalories/databases/(default)/documents'
const str=stringValue=>({stringValue})
const hex=n=>randomBytes(n).toString('hex')
const post=async (url,body,token)=>fetch(url,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)})
const createUser=async (email,password)=>{
  const r=await post(auth+'/accounts:signUp?key=test',{email,password,returnSecureToken:true})
  assert.equal(r.status,200,await r.clone().text())
  return r.json()
}
const get=(path,token)=>fetch(root+path,{headers:{authorization:'Bearer '+token}})
const del=(path,token)=>fetch(root+path,{method:'DELETE',headers:{authorization:'Bearer '+token}})
const write=(path,fields,token,transform)=>post(root+':commit',{writes:[{update:{name:resource+path,fields},...(transform?{updateTransforms:[{fieldPath:transform,setToServerValue:'REQUEST_TIME'}]}:{})}]},token)
const date='2026-12-22'
const meal={type:'lunch',date,request_id:'unique-1234',items:[{name:'Riz cuit',grams:150,kcal100:130,carbs100:28,fat100:0.3,protein100:2.7,fiber100:0.4,confidence:'moyenne'}]}

test('émulateur officiel : isolation réelle, repas, énergie, révocation', {skip: process.env.KALORIES_EMULATOR_TEST!=='1'}, async()=>{
  const login=hex(16), password=hex(32), agentEmail=`mcp-${login}@kalories.invalid`
  const otherLogin=hex(16)
  const [a,b,agent,otherAgent]=await Promise.all([createUser(`a-${hex(8)}@example.test`,hex(16)),createUser(`b-${hex(8)}@example.test`,hex(16)),createUser(agentEmail,password),createUser('mcp-'+otherLogin+'@kalories.invalid',hex(32))])
  for(const user of [a,b]){
    const r=await write('/users/'+user.localId,{name:str('Test'),color:str('blue'),householdId:str('test-'+user.localId)},'owner')
    assert.equal(r.status,200,await r.clone().text())
  }
  const grant=`/users/${a.localId}/mcpKeys/${agent.localId}`
  const grantResponse=await write(grant,{label:str('Muse'),email:str(agentEmail)},a.idToken,'createdAt')
  assert.equal(grantResponse.status,200,await grantResponse.clone().text())
  assert.equal((await get(grant,agent.idToken)).status,200)
  // The agent may read its owner's profile only to locate the household shopping list.
  assert.equal((await get('/users/'+a.localId,agent.idToken)).status,200)
  assert.equal((await get('/users/'+b.localId,agent.idToken)).status,403)
  assert.equal((await get('/users/'+a.localId+'/favorites/secret',agent.idToken)).status,403)
  assert.equal((await get('/users/'+b.localId+'/dailyEnergy/'+date,agent.idToken)).status,403)
  assert.equal((await write('/users/'+b.localId+'/dailyEnergy/'+date,{totalKcal:{integerValue:'2000'},source:str('test')},agent.idToken,'updatedAt')).status,403)
  assert.equal((await write('/users/'+b.localId+'/mcpKeys/'+agent.localId,{label:str('test'),email:str(agentEmail)},a.idToken,'createdAt')).status,403)
  // Real Auth and Firestore emulator requests from the exact production handler.
  const fetcher=(url,options)=>{
    const u=new URL(url)
    if(u.hostname==='identitytoolkit.googleapis.com')return fetch(auth+u.pathname.replace('/v1','')+'?key=test',options)
    assert.equal(u.hostname,'firestore.googleapis.com')
    return fetch(root+u.pathname.split('/documents')[1]+u.search,{...options,body:options.body?.replaceAll('projects/kalories-20c02/','projects/demo-kalories/')})
  }
  const key=`kal_mcp_${a.localId}.${login}.${password}`
  const call=async(name,args,bearer=key)=>{
    const r=await handle(new Request('https://test.invalid/api/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+bearer},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),fetcher)
    return {status:r.status,...await r.json()}
  }
  // Multi-ingredient meals must be accepted up to the documented limit.
  for(const count of [2,3,4,5,6,7,8,9,10,11,12]){
    const many={...meal,request_id:'grouped-'+String(count).padStart(3,'0'),items:Array.from({length:count},(_,i)=>({...meal.items[0],name:'Ingrédient '+i}))}
    const result=await call('add_meal',many)
    assert.equal(result.result?.structuredContent?.created,true,JSON.stringify(result))
    const grouped=result.result.structuredContent
    assert.equal(grouped.meal_ids.length,Math.ceil(count/3))
    assert.equal((await call('add_meal',many)).result?.structuredContent?.created,false)
    const day=(await call('get_day',{date})).result.structuredContent
    assert.equal(day.meals.flatMap(m=>m.items).length,count)
    for(const id of grouped.meal_ids)assert.equal((await call('delete_meal',{meal_id:id})).result?.structuredContent?.deleted,true)
  }
  const originalGroup=await call('add_meal',{...meal,request_id:'update-group-test'})
  const groupId=originalGroup.result.structuredContent.id
  const twelveItems=Array.from({length:12},(_,i)=>({...meal.items[0],name:'Aliment '+i}))
  const amended=await call('update_meal',{meal_id:groupId,items:twelveItems})
  assert.equal(amended.result?.structuredContent?.updated,true,JSON.stringify(amended))
  const ids=amended.result.structuredContent.meal_ids
  assert.equal(ids.length,4)
  assert.equal((await call('update_meal',{meal_id:groupId,items:twelveItems})).result?.structuredContent?.updated,true)
  const groupedDay=(await call('get_day',{date})).result.structuredContent
  assert.equal(groupedDay.meals.flatMap(m=>m.items).length,12)
  assert.deepEqual(groupedDay.totals,amended.result.structuredContent.totals)
  for(const id of ids)assert.equal((await call('delete_meal',{meal_id:id})).result?.structuredContent?.deleted,true)
  const invalid=await call('add_meal',{...meal,request_id:'invalid-group-test',items:[...twelveItems.slice(0,11),{...meal.items[0],grams:-1}]})
  assert.equal(invalid.result.isError,true)
  assert.equal((await call('get_day',{date})).result.structuredContent.meals.length,0)
  const added=await call('add_meal',meal)
  assert.equal(added.result?.structuredContent?.created,true,JSON.stringify(added))
  assert.equal((await call('add_meal',meal)).result?.structuredContent?.created,false)
  const day=await call('get_day',{date})
  assert.equal(day.result?.structuredContent?.totals.kcal,195,JSON.stringify(day))
  const mealPath='/users/'+a.localId+'/meals/'+added.result.structuredContent.id
  assert.equal((await get(mealPath,a.idToken)).status,200)
  // Create manual and other-key records in the same owner's journal; no real data.
  const original=await (await get(mealPath,a.idToken)).json()
  const manualPath='/users/'+a.localId+'/meals/manual-entry'
  const otherPath='/users/'+a.localId+'/meals/mcp_'+otherAgent.localId+'_different1'
  assert.equal((await write(manualPath,original.fields,a.idToken)).status,200)
  assert.equal((await write(otherPath,original.fields,a.idToken)).status,200)
  const otherGrant='/users/'+a.localId+'/mcpKeys/'+otherAgent.localId
  assert.equal((await write(otherGrant,{label:str('Other'),email:str('mcp-'+otherLogin+'@kalories.invalid')},a.idToken,'createdAt')).status,200)
  assert.equal((await del(mealPath,otherAgent.idToken)).status,403)
  const patchNote=(path,token)=>post(root+':commit',{writes:[{update:{name:resource+path,fields:{note:str('test')}},updateMask:{fieldPaths:['note']}}]},token)
  for(const path of [manualPath,otherPath]){
    assert.equal((await del(path,agent.idToken)).status,403)
    assert.equal((await patchNote(path,agent.idToken)).status,403)
    assert.equal((await call('delete_meal',{meal_id:path.split('/').pop()})).result.isError,true)
    assert.equal((await call('update_meal',{meal_id:path.split('/').pop(),note:'test'})).result.isError,true)
  }
  assert.equal((await patchNote(mealPath,otherAgent.idToken)).status,403)
  assert.equal((await write(mealPath,{note:str('invalid full rewrite')},agent.idToken)).status,403)
  const changed=await call('update_meal',{meal_id:added.result.structuredContent.id,items:[{...meal.items[0],grams:80}],note:'Corrigé'})
  assert.equal(changed.result?.structuredContent?.totals.kcal,104,JSON.stringify(changed))
  const after=await (await get(mealPath,a.idToken)).json()
  assert.deepEqual(after.fields.createdAt,original.fields.createdAt)
  assert.equal(after.fields.note.stringValue,'Corrigé')
  const listing=await call('get_day',{date})
  assert.equal(listing.result.structuredContent.meals.filter(m=>m.modifiable).length,1)
  assert.equal(listing.result.structuredContent.totals.kcal,494)
  assert.equal((await call('delete_meal',{meal_id:added.result.structuredContent.id})).result?.structuredContent?.deleted,true)
  assert.equal((await get(mealPath,a.idToken)).status,404)
  assert.equal((await call('delete_meal',{meal_id:added.result.structuredContent.id})).result?.structuredContent?.already_absent,true)
  assert.equal((await call('update_meal',{meal_id:added.result.structuredContent.id,note:'no resurrection'})).result.isError,true)
  assert.equal((await get(manualPath,a.idToken)).status,200)
  assert.equal((await get(otherPath,a.idToken)).status,200)
  assert.equal((await del(manualPath,a.idToken)).status,200)
  assert.equal((await del(otherPath,a.idToken)).status,200)
  assert.equal((await call('add_meal',meal)).result?.structuredContent?.created,true)
  const energy=await call('set_daily_energy',{date,totalKcal:2000,steps:5000,source:'Watch'})
  assert.equal(energy.result?.structuredContent?.energy.totalKcal,2000,JSON.stringify(energy))
  const partial=await call('set_daily_energy',{date,activeKcal:460,source:'Watch'})
  assert.equal(partial.result?.structuredContent?.energy.totalKcal,2000,JSON.stringify(partial))
  assert.equal((await call('get_day',{date})).result?.structuredContent?.balanceKcal,-1805)
  assert.equal((await get('/users/'+a.localId+'/dailyEnergy/'+date,a.idToken)).status,200)
  assert.equal((await call('get_day',{date},key.replace(a.localId,b.localId))).status,401)
  assert.equal((await del(grant,a.idToken)).status,200)
  assert.equal((await call('get_day',{date})).status,401)
  assert.equal((await get(mealPath,agent.idToken)).status,403)
  assert.equal((await del(mealPath,agent.idToken)).status,403)
  assert.equal((await patchNote(mealPath,agent.idToken)).status,403)
})

test('émulateur officiel : liste de courses du foyer uniquement', {skip: process.env.KALORIES_EMULATOR_TEST!=='1'}, async()=>{
  const login=hex(16), password=hex(32), agentEmail=`mcp-${login}@kalories.invalid`
  const otherLogin=hex(16), otherPassword=hex(32), otherEmail=`mcp-${otherLogin}@kalories.invalid`
  const [a,b,agent,otherAgent]=await Promise.all([createUser(`a-${hex(8)}@example.test`,hex(16)),createUser(`b-${hex(8)}@example.test`,hex(16)),createUser(agentEmail,password),createUser(otherEmail,otherPassword)])
  const ha='foyer-'+hex(6), hb='foyer-'+hex(6)
  for(const [user,hid] of [[a,ha],[b,hb]]){
    assert.equal((await write('/users/'+user.localId,{name:str('Test'),color:str('blue'),householdId:str(hid)},'owner')).status,200)
    assert.equal((await write('/households/'+hid,{members:{arrayValue:{values:[str(user.localId)]}}},'owner')).status,200)
  }
  assert.equal((await write('/households/'+ha+'/shared/courses',{items:{mapValue:{fields:{i1:{mapValue:{fields:{name:str('Pain'),quantity:str(''),addedBy:str(a.localId),order:{integerValue:'1'}}}}}}}},a.idToken)).status,200)
  assert.equal((await write('/households/'+hb+'/shared/courses',{items:{mapValue:{fields:{}}}},b.idToken)).status,200)
  assert.equal((await write('/households/'+ha+'/shared/prets',{loans:{mapValue:{fields:{}}}},a.idToken)).status,200)
  assert.equal((await write(`/users/${a.localId}/mcpKeys/${agent.localId}`,{label:str('Muse'),email:str(agentEmail)},a.idToken,'createdAt')).status,200)
  assert.equal((await write(`/users/${b.localId}/mcpKeys/${otherAgent.localId}`,{label:str('Muse B'),email:str(otherEmail)},b.idToken,'createdAt')).status,200)
  // Direct rule checks for the agent identity.
  assert.equal((await get('/households/'+ha+'/shared/courses',agent.idToken)).status,200)
  assert.equal((await get('/households/'+hb+'/shared/courses',agent.idToken)).status,403)
  assert.equal((await get('/households/'+ha+'/shared/prets',agent.idToken)).status,403)
  assert.equal((await get('/households/'+ha,agent.idToken)).status,403)
  assert.equal((await get('/users/'+b.localId,agent.idToken)).status,403)
  assert.equal((await write('/households/'+ha+'/shared/courses',{items:{mapValue:{fields:{}}},extra:str('x')},agent.idToken)).status,403)
  assert.equal((await write('/households/'+hb+'/shared/courses',{items:{mapValue:{fields:{}}}},agent.idToken)).status,403)
  const fetcher=(url,options)=>{
    const u=new URL(url)
    if(u.hostname==='identitytoolkit.googleapis.com')return fetch(auth+u.pathname.replace('/v1','')+'?key=test',options)
    return fetch(root+u.pathname.split('/documents')[1]+u.search,{...options,body:options.body?.replaceAll('projects/kalories-20c02/','projects/demo-kalories/')})
  }
  const keyA=`kal_mcp_${a.localId}.${login}.${password}`, keyB=`kal_mcp_${b.localId}.${otherLogin}.${otherPassword}`
  const call=async(name,args,bearer=keyA)=>{
    const r=await handle(new Request('https://test.invalid/api/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+bearer},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),fetcher)
    return (await r.json()).result
  }
  const first=await call('get_shopping_list',{})
  assert.deepEqual(first.structuredContent.items.map(i=>[i.name,i.source]),[['Pain','app']],JSON.stringify(first))
  const add={request_id:'emul-courses-1',items:[{name:'Lait',quantity:2,unit:'L',category:'frais'},{name:'pain',quantity:1}]}
  const added=await call('add_shopping_items',add)
  assert.deepEqual(added.structuredContent.items.map(i=>i.status),['cree','deja_present'],JSON.stringify(added))
  assert.deepEqual((await call('add_shopping_items',add)).structuredContent.items.map(i=>i.status),['deja_ajoute','deja_present'])
  const raw=await (await get('/households/'+ha+'/shared/courses',a.idToken)).json()
  assert.equal(Object.keys(raw.fields.items.mapValue.fields).length,2)
  assert.equal(raw.fields.items.mapValue.fields.i1.mapValue.fields.quantity.stringValue,'')
  const milk=added.structuredContent.items[0].id
  assert.equal((await call('update_shopping_item',{item_id:milk,checked:true})).structuredContent.item.checked,true)
  const checkedDuplicate=await call('add_shopping_items',{request_id:'emul-courses-2',items:[{name:'LAIT',quantity:500,unit:'ml'},{name:'Pains',quantity:3}]})
  assert.deepEqual(checkedDuplicate.structuredContent.items.map(i=>i.status),['deja_present','deja_present'])
  assert.equal((await call('get_shopping_list',{})).structuredContent.count,2)
  assert.equal((await call('update_shopping_item',{item_id:'absent'})).isError,true)
  assert.equal((await call('get_shopping_list',{},keyB)).structuredContent.count,0)
  assert.equal((await call('delete_shopping_item',{item_id:'i1'},keyB)).isError,true)
  assert.equal((await call('clear_checked_items',{})).structuredContent.deleted,1)
  assert.equal((await call('delete_shopping_item',{item_id:'i1'})).structuredContent.deleted,true)
  assert.equal((await call('get_shopping_list',{})).structuredContent.count,0)
  assert.equal((await del(`/users/${a.localId}/mcpKeys/${agent.localId}`,a.idToken)).status,200)
  assert.equal((await get('/households/'+ha+'/shared/courses',agent.idToken)).status,403)
})
