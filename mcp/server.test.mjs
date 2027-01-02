import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle, mealTotals, parisDate } from './server.mjs'

const owner='owner123', agent='agent123', login='a'.repeat(32), password='b'.repeat(64)
const key=`kal_mcp_${owner}.${login}.${password}`
const email=`mcp-${login}@kalories.invalid`
const res=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})
const doc=(fields)=>({fields,updateTime:'2026-12-22T12:00:00Z'})
const item={name:'Riz cuit',grams:150,kcal100:130,carbs100:28,fat100:0.3,protein100:2.7,confidence:'moyenne'}
const meal={type:'lunch',date:'2026-12-22',request_id:'unique-1234',items:[item]}
const date='2026-12-22'
function fixture(){
  const records = new Map(), calls=[]
  let revoked=false
  const fetcher=async (url,options)=>{
    const u=new URL(url), body=options.body?JSON.parse(options.body):null
    calls.push({path:u.pathname,method:options.method,body})
    if(u.hostname==='identitytoolkit.googleapis.com')return body.email===email&&body.password===password?res({idToken:'scoped-id-token',localId:agent}):res({},400)
    assert.equal(options.headers.authorization,'Bearer scoped-id-token')
    const p=u.pathname.split('/documents')[1]
    if(p===`/users/${owner}/mcpKeys/${agent}`)return revoked?res({},403):res(doc({email:{stringValue:email}}))
    if(p.includes('/mcpKeys/'))return res({},403)
    if(revoked)return res({},403)
    if(p===`/users/${owner}:runQuery`){
      assert.deepEqual(body.structuredQuery.where.fieldFilter.value,{stringValue:date})
      return res([...records].filter(([k,v])=>k.includes('/meals/')&&v.date.stringValue===date).map(([k,fields])=>({document:{name:k,fields}})))
    }
    if(p===':commit'){
      for(const w of body.writes){
        const path=(w.update?.name??w.delete).split('/documents')[1]
        assert.ok(path.startsWith(`/users/${owner}/`))
        if(w.currentDocument?.exists===false && records.has(path))return res({},409)
        if(w.currentDocument?.updateTime && !records.has(path))return res({},409)
        if(w.delete){records.delete(path);continue}
        const current=w.updateMask?records.get(path)??{}:{}
        records.set(path,{...current,...w.update.fields})
      }
      return res({writeResults:body.writes.map(()=>({}))})
    }
    return records.has(p)?res(doc(records.get(p))):res({},404)
  }
  async function rpc(method,params={},bearer=key,headers={},path='/mcp'){
    return handle(new Request('https://mcp.example.test'+path,{method:'POST',headers:{'content-type':'application/json',...(bearer?{authorization:'Bearer '+bearer}:{}),...headers},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),fetcher)
  }
  async function call(name,args,bearer=key){const r=await rpc('tools/call',{name,arguments:args},bearer);return {status:r.status,...await r.json()}}
  return {rpc,call,records,calls,revoke:()=>{revoked=true}}
}

test('date Europe/Paris et calcul des nutriments',()=>{
  assert.equal(parisDate(new Date('2026-12-22T23:30:00Z')),'2026-12-23')
  assert.deepEqual(mealTotals([item]),{kcal:195,carbs:42,fat:0.5,protein:4.1,fiber:0})
  assert.deepEqual(mealTotals([{...item,fiber100:1.8}]),{kcal:195,carbs:42,fat:0.5,protein:4.1,fiber:2.7})
})
test('clé obligatoire, faux secret, propriétaire différent, révocation',async()=>{
  const f=fixture()
  assert.equal((await f.rpc('tools/list',{},'')).status,401)
  assert.equal(f.calls.length,0)
  assert.equal((await f.rpc('tools/list',{},key.replace(password,'c'.repeat(64)))).status,401)
  assert.equal((await f.rpc('tools/list',{},key.replace(owner,'other'))).status,401)
  f.revoke()
  assert.equal((await f.rpc('tools/list')).status,401)
  assert.equal(f.records.size,0)
})
test('initialize et découverte des outils authentifiés',async()=>{
  const f=fixture()
  const init=await (await f.rpc('initialize',{protocolVersion:'2025-11-25'})).json()
  assert.equal(init.result.protocolVersion,'2025-11-25')
  const listing=await (await f.rpc('tools/list')).json()
  assert.deepEqual(listing.result.tools.map(x=>x.name),['get_day','add_meal','update_meal','delete_meal','set_daily_energy','get_shopping_list','add_shopping_items','update_shopping_item','delete_shopping_item','clear_checked_items'])
  assert.equal((await f.rpc('tools/list',{},key,{origin:'https://other.invalid'})).status,403)
})
test('repas ajouté une seule fois même après un nouvel appel',async()=>{
  const f=fixture()
  let r=await f.call('add_meal',meal)
  assert.equal(r.result.structuredContent.created,true)
  assert.equal(r.result.structuredContent.totals.kcal,195)
  r=await f.call('add_meal',meal)
  assert.equal(r.result.structuredContent.created,false)
  assert.equal(f.records.size,1)
  r=await f.call('add_meal',{...meal,items:[{...item,grams:80}]})
  assert.equal(r.result.isError,true)
  assert.equal(f.records.size,1)
  const day=await f.call('get_day',{date})
  assert.equal(day.result.structuredContent.totals.kcal,195)
  assert.equal(day.result.structuredContent.meals.length,1)
})
test('injections, valeurs invalides et dates impossibles refusées avant écriture',async()=>{
  const f=fixture()
  for(const args of [{...meal,uid:'other'},{...meal,request_id:'../../test'},{...meal,date:'2026-02-31'},{...meal,items:[{...item,kcal100:-1}]},{...meal,items:[{...item,protein100:NaN}]},{...meal,items:[]},{...meal,items:[{...item,confidence:'unknown'}]}]){
    assert.equal((await f.call('add_meal',args)).result.isError,true)
  }
  assert.equal((await f.call('set_daily_energy',{date,steps:1.5,source:'Watch'})).result.isError,true)
  assert.equal(f.records.size,0)
})
test('énergie quotidienne : mise à jour partielle, pas de cumul, bilan',async()=>{
  const f=fixture()
  await f.call('add_meal',meal)
  await f.call('set_daily_energy',{date,totalKcal:2000,steps:5000,source:'Apple Santé'})
  const result=await f.call('set_daily_energy',{date,activeKcal:460,source:'Apple Santé'})
  assert.equal(result.result.structuredContent.energy.totalKcal,2000)
  assert.equal(result.result.structuredContent.energy.steps,5000)
  const day=await f.call('get_day',{date})
  assert.equal(day.result.structuredContent.balanceKcal,-1805)
  assert.equal(day.result.structuredContent.energy.activeKcal,460)
  f.revoke()
  assert.equal((await f.call('add_meal',{...meal,request_id:'another-id'})).status,401)
})

test('runtime Workers : fetch natif garde le bon receveur global pour Auth et Firestore', async () => {
  const previous = globalThis.fetch
  let authCalls = 0, grantCalls = 0
  globalThis.fetch = async function (url, options) {
    if (this !== globalThis) throw new TypeError('Illegal invocation')
    if (new URL(url).hostname === 'identitytoolkit.googleapis.com') {
      authCalls++
      return res({idToken:'test-token',localId:agent})
    }
    grantCalls++
    assert.equal(options.headers.authorization,'Bearer test-token')
    return res(doc({email:{stringValue:email}}))
  }
  try {
    const req = new Request('https://mcp.example.test/api/mcp', {method:'POST',
      headers:{'content-type':'application/json',authorization:'Bearer '+key},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}})})
    const response = await handle(req)
    assert.equal(response.status,200)
    assert.equal(authCalls,1)
    assert.equal(grantCalls,1)
  } finally { globalThis.fetch = previous }
})

test('corriger et supprimer uniquement les repas de sa clé, avec nouveaux totaux',async()=>{
  const f=fixture()
  const added=await f.call('add_meal',meal)
  const id=added.result.structuredContent.id
  const path='/users/'+owner+'/meals/'
  const record=structuredClone(f.records.get(path+id))
  f.records.set(path+'manual-id',structuredClone(record))
  f.records.set(path+'mcp_otherAgent_abcdefgh',structuredClone(record))
  const day=await f.call('get_day',{date})
  assert.deepEqual(day.result.structuredContent.meals.map(m=>m.modifiable),[true,false,false])
  for(const meal_id of ['manual-id','mcp_otherAgent_abcdefgh','../'+id,id+'/other']){
    assert.equal((await f.call('update_meal',{meal_id,note:'forbidden'})).result.isError,true)
    assert.equal((await f.call('delete_meal',{meal_id})).result.isError,true)
  }
  assert.equal((await f.call('update_meal',{meal_id:id})).result.isError,true)
  assert.equal((await f.call('update_meal',{meal_id:id,uid:'other'})).result.isError,true)
  const changed=await f.call('update_meal',{meal_id:id,items:[{...item,grams:80}],note:'portion corrigée'})
  assert.equal(changed.result.structuredContent.totals.kcal,104)
  assert.equal(changed.result.structuredContent.date,date)
  assert.equal(f.records.get(path+id).type.stringValue,'lunch')
  assert.equal(f.records.get(path+id).uid.stringValue,owner)
  assert.equal((await f.call('get_day',{date})).result.structuredContent.totals.kcal,494)
  assert.equal((await f.call('delete_meal',{meal_id:id})).result.structuredContent.deleted,true)
  assert.equal((await f.call('delete_meal',{meal_id:id})).result.structuredContent.already_absent,true)
  assert.equal((await f.call('update_meal',{meal_id:id,note:'no resurrection'})).result.isError,true)
  assert.equal(f.records.size,2)
  assert.deepEqual(f.records.get(path+'manual-id'),record)
  assert.deepEqual(f.records.get(path+'mcp_otherAgent_abcdefgh'),record)
  f.revoke()
  assert.equal((await f.call('delete_meal',{meal_id:id})).status,401)
})

test('fibres : enregistrées, totalisées, validées',async()=>{
  const f=fixture()
  const r=await f.call('add_meal',{...meal,request_id:'fiber-1234',items:[{...item,fiber100:1.8}]})
  assert.equal(r.result.structuredContent.totals.fiber,2.7)
  const day=await f.call('get_day',{date})
  assert.equal(day.result.structuredContent.totals.fiber,2.7)
  assert.equal(day.result.structuredContent.meals[0].items[0].fiber100,1.8)
  for(const fiber100 of [-1,101,'2'])assert.equal((await f.call('add_meal',{...meal,request_id:'fiber-bad-1',items:[{...item,fiber100}]})).result.isError,true)
  const plain=await f.call('add_meal',{...meal,request_id:'fiber-none1',items:[item]})
  assert.equal(plain.result.structuredContent.totals.fiber,0)
})
