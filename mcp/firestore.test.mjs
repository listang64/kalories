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
const meal={type:'lunch',date,request_id:'unique-1234',items:[{name:'Riz cuit',grams:150,kcal100:130,carbs100:28,fat100:0.3,protein100:2.7,confidence:'moyenne'}]}

test('émulateur officiel : isolation réelle, repas, énergie, révocation', {skip: process.env.KALORIES_EMULATOR_TEST!=='1'}, async()=>{
  const login=hex(16), password=hex(32), agentEmail=`mcp-${login}@kalories.invalid`
  const [a,b,agent]=await Promise.all([createUser(`a-${hex(8)}@example.test`,hex(16)),createUser(`b-${hex(8)}@example.test`,hex(16)),createUser(agentEmail,password)])
  for(const user of [a,b]){
    const r=await write('/users/'+user.localId,{name:str('Test'),color:str('blue'),householdId:str('test-'+user.localId)},'owner')
    assert.equal(r.status,200,await r.clone().text())
  }
  const grant=`/users/${a.localId}/mcpKeys/${agent.localId}`
  const grantResponse=await write(grant,{label:str('Muse'),email:str(agentEmail)},a.idToken,'createdAt')
  assert.equal(grantResponse.status,200,await grantResponse.clone().text())
  assert.equal((await get(grant,agent.idToken)).status,200)
  assert.equal((await get('/users/'+a.localId,agent.idToken)).status,403)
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
  const added=await call('add_meal',meal)
  assert.equal(added.result?.structuredContent?.created,true,JSON.stringify(added))
  assert.equal((await call('add_meal',meal)).result?.structuredContent?.created,false)
  const day=await call('get_day',{date})
  assert.equal(day.result?.structuredContent?.totals.kcal,195,JSON.stringify(day))
  const mealPath='/users/'+a.localId+'/meals/'+added.result.structuredContent.id
  assert.equal((await get(mealPath,a.idToken)).status,200)
  assert.equal((await del(mealPath,agent.idToken)).status,403)
  assert.equal((await write(mealPath,{note:str('modification interdite')},agent.idToken)).status,403)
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
})
