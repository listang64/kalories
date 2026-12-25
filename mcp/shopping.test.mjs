import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aisleOf, formatQuantity, handle, normalizeName, parseQuantity, shoppingProductKey } from './server.mjs'

const owner='owner123', agent='agent123', hid='foyer-test'
const keyFor=(o,login,password)=>`kal_mcp_${o}.${login}.${password}`
const res=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})
const LIST=`/households/${hid}/shared/courses`

function fixture(){
  const accounts={['a'.repeat(32)]:{password:'b'.repeat(64),agent,owner},['c'.repeat(32)]:{password:'d'.repeat(64),agent:'agent999',owner:'other456'}}
  const docs=new Map([
    [`/users/${owner}`,{householdId:{stringValue:hid}}],
    ['/users/other456',{householdId:{stringValue:'foyer-autre'}}],
  ])
  let version=1, conflictOnce=false
  const stamp=()=>`2026-12-25T12:00:${String(version).padStart(2,'0')}Z`
  const times=new Map()
  const fetcher=async (url,options)=>{
    const u=new URL(url), body=options.body?JSON.parse(options.body):null
    if(u.hostname==='identitytoolkit.googleapis.com'){
      const login=/^mcp-([a-f0-9]{32})@/.exec(body.email)?.[1], acc=accounts[login]
      return acc&&acc.password===body.password?res({idToken:'token-'+acc.agent,localId:acc.agent}):res({},400)
    }
    const caller=options.headers.authorization.replace('Bearer token-','')
    const acc=Object.values(accounts).find(a=>a.agent===caller)
    const p=decodeURIComponent(u.pathname.split('/documents')[1])
    // Simulated security rules: an agent reaches only its owner's profile and that profile's household list.
    const allowedList=`/households/${docs.get('/users/'+acc.owner)?.householdId?.stringValue}/shared/courses`
    if(p.startsWith('/users/')&&p.includes('/mcpKeys/'))return p===`/users/${acc.owner}/mcpKeys/${acc.agent}`?res({fields:{email:{stringValue:`mcp-${Object.keys(accounts).find(k=>accounts[k]===acc)}@kalories.invalid`}}}):res({},403)
    if(p===':commit'){
      for(const w of body.writes){
        const path=w.update.name.split('/documents')[1]
        if(path!==allowedList)return res({},403)
        if(conflictOnce){conflictOnce=false;version++;times.set(path,stamp());return res({},409)}
        if(w.currentDocument?.exists===false&&docs.has(path))return res({},409)
        if(w.currentDocument?.updateTime&&times.get(path)!==w.currentDocument.updateTime)return res({},400)
        if(!w.updateMask){docs.set(path,w.update.fields)}
        else{
          const current=structuredClone(docs.get(path)??{items:{mapValue:{fields:{}}}})
          for(const fp of w.updateMask.fieldPaths){
            const id=/^items\.`(.+)`$/.exec(fp)[1]
            const value=w.update.fields.items?.mapValue?.fields?.[id]
            if(value)current.items.mapValue.fields[id]=value;else delete current.items.mapValue.fields[id]
          }
          docs.set(path,current)
        }
        version++;times.set(path,stamp())
      }
      return res({writeResults:body.writes.map(()=>({}))})
    }
    if(p!==`/users/${acc.owner}`&&p!==allowedList)return res({},403)
    return docs.has(p)?res({fields:docs.get(p),updateTime:times.get(p)??'2026-12-25T11:00:00Z'}):res({},404)
  }
  const call=async(name,args,key=keyFor(owner,'a'.repeat(32),'b'.repeat(64)))=>{
    const r=await handle(new Request('https://mcp.example.test/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),fetcher)
    return (await r.json()).result
  }
  const list=async(key)=>(await call('get_shopping_list',{},key)).structuredContent
  return {call,list,docs,conflict:()=>{conflictOnce=true},otherKey:keyFor('other456','c'.repeat(32),'d'.repeat(64))}
}

test('conversion quantités, unités, rayons et noms',()=>{
  assert.deepEqual(parseQuantity('2 kg'),{quantity:2,unit:'kg',text:'2 kg'})
  assert.deepEqual(parseQuantity('1,5 L'),{quantity:1.5,unit:'L',text:'1,5 L'})
  assert.deepEqual(parseQuantity(''),{quantity:1,unit:null,text:''})
  assert.deepEqual(parseQuantity('un peu'),{quantity:null,unit:null,text:'un peu'})
  assert.equal(formatQuantity(1,null),'')
  assert.equal(formatQuantity(2.5,'kg'),'2,5 kg')
  assert.equal(normalizeName('  Pâtes  Complètes '),'pates completes')
  assert.equal(shoppingProductKey('Œufs'),shoppingProductKey('oeuf'))
  assert.equal(shoppingProductKey('POMMES de terre'),shoppingProductKey('pomme de terre'))
  assert.equal(shoppingProductKey('poireaux'),shoppingProductKey('poireau'))
  assert.equal(aisleOf('Fruits'),'produce');assert.equal(aisleOf('surgelés'),'fresh');assert.equal(aisleOf('Boissons'),'grocery');assert.equal(aisleOf('hygiène'),'nonfood');assert.equal(aisleOf('bricolage'),'other')
})

test('liste vide : pas de doublon ni d’addition de quantité, même en cas de réessai',async()=>{
  const f=fixture()
  assert.deepEqual(await f.list(),{items:[],count:0,unchecked_count:0})
  const add={request_id:'courses-0001',items:[{name:'Lait',quantity:2,unit:'L',category:'frais'},{name:'Pommes',quantity:6},{name:'lait',quantity:1,unit:'l'}]}
  const r=(await f.call('add_shopping_items',add)).structuredContent
  assert.deepEqual(r.items.map(i=>i.status),['cree','cree','deja_present'])
  assert.equal(r.unchecked_count,2)
  const again=(await f.call('add_shopping_items',add)).structuredContent
  assert.deepEqual(again.items.map(i=>i.status),['deja_ajoute','deja_ajoute','deja_present'])
  let l=await f.list()
  assert.equal(l.count,2)
  const lait=l.items.find(i=>i.name==='Lait')
  assert.deepEqual([lait.quantity,lait.unit,lait.quantity_text,lait.category,lait.source,lait.checked],[2,'L','2 L','Frais','mcp',false])
  const more=(await f.call('add_shopping_items',{request_id:'courses-0002',items:[{name:'LAIT',quantity:1,unit:'L'},{name:'Lait',quantity:500,unit:'ml'},{name:'Pomme',quantity:1}]})).structuredContent
  assert.deepEqual(more.items.map(i=>i.status),['deja_present','deja_present','deja_present'])
  l=await f.list()
  assert.equal(l.items.find(i=>i.id===lait.id).quantity,2)
  assert.equal(l.items.find(i=>i.name==='Pommes').quantity,6)
  assert.equal(l.count,2)
  // Explicit quantity update sets absolute amount, not an increment.
  assert.equal((await f.call('update_shopping_item',{item_id:lait.id,quantity:3})).structuredContent.item.quantity,3)
  assert.equal((await f.call('update_shopping_item',{item_id:lait.id,name:'Pomme'})).isError,true)
  assert.equal((await f.list()).count,2)
})

test('article coché : aucune nouvelle ligne, correction et retrait des cochés',async()=>{
  const f=fixture()
  const created=(await f.call('add_shopping_items',{request_id:'courses-0003',items:[{name:'Café'}]})).structuredContent.items[0]
  assert.equal((await f.call('update_shopping_item',{item_id:created.id,checked:true})).structuredContent.item.checked,true)
  const next=(await f.call('add_shopping_items',{request_id:'courses-0004',items:[{name:'cafe',quantity:2,unit:'paquet'}]})).structuredContent
  assert.equal(next.items[0].status,'deja_present')
  assert.equal(next.items[0].id,created.id)
  assert.equal((await f.call('get_shopping_list',{include_checked:false})).structuredContent.count,0)
  assert.equal((await f.list()).count,1)
  const fixed=(await f.call('update_shopping_item',{item_id:created.id,quantity:2,unit:'paquet',note:'moulu',checked:false})).structuredContent.item
  assert.deepEqual([fixed.quantity_text,fixed.note,fixed.checked],['2 paquet','moulu',false])
  assert.equal((await f.call('clear_checked_items',{})).structuredContent.deleted,0)
  assert.equal((await f.call('update_shopping_item',{item_id:created.id,checked:true})).structuredContent.item.checked,true)
  assert.equal((await f.call('clear_checked_items',{})).structuredContent.deleted,1)
  assert.equal((await f.list()).count,0)
})

test('update et delete : id valide, id inexistant, entrées invalides',async()=>{
  const f=fixture()
  const id=(await f.call('add_shopping_items',{request_id:'courses-0005',items:[{name:'Pain'}]})).structuredContent.items[0].id
  for(const args of [{item_id:'inconnu'},{item_id:'../x',name:'a'},{item_id:id},{item_id:id,quantity:-1},{item_id:id,uid:'x'}]){
    assert.equal((await f.call('update_shopping_item',{name:'x',...args})).isError??false,args.item_id===id&&Object.keys(args).length===1?false:true)
  }
  assert.equal((await f.call('delete_shopping_item',{item_id:'inconnu'})).isError,true)
  assert.equal((await f.call('delete_shopping_item',{item_id:id})).structuredContent.deleted,true)
  assert.equal((await f.call('delete_shopping_item',{item_id:id})).isError,true)
  for(const args of [{request_id:'x',items:[{name:'a'}]},{request_id:'courses-0006',items:[]},{request_id:'courses-0006',items:[{name:''}]},{request_id:'courses-0006',items:[{name:'a',quantity:0}]},{request_id:'courses-0006',items:[{name:'a',household:'x'}]},{request_id:'courses-0006',items:Array.from({length:51},()=>({name:'a'}))}]){
    assert.equal((await f.call('add_shopping_items',args)).isError,true)
  }
})

test('écriture concurrente réessayée sans perte, et isolation entre deux clés',async()=>{
  const f=fixture()
  f.conflict()
  assert.equal((await f.call('add_shopping_items',{request_id:'courses-0007',items:[{name:'Œufs',quantity:12}]})).structuredContent.items[0].status,'cree')
  assert.equal((await f.list()).count,1)
  assert.equal((await f.list(f.otherKey)).count,0)
  const other=(await f.call('add_shopping_items',{request_id:'courses-0008',items:[{name:'Riz'}]},f.otherKey)).structuredContent
  assert.equal(other.items[0].status,'cree')
  assert.equal((await f.list()).count,1)
  const mine=(await f.list()).items[0].id
  assert.equal((await f.call('delete_shopping_item',{item_id:mine},f.otherKey)).isError,true)
  assert.equal((await f.list()).count,1)
})

test('tools/list expose les dix outils',async()=>{
  const f=fixture()
  const r=await handle(new Request('https://mcp.example.test/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+keyFor(owner,'a'.repeat(32),'b'.repeat(64))},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}),async(url,o)=>{
    if(new URL(url).hostname==='identitytoolkit.googleapis.com')return res({idToken:'token-'+agent,localId:agent})
    return res({fields:{email:{stringValue:`mcp-${'a'.repeat(32)}@kalories.invalid`}}})
  })
  const names=(await r.json()).result.tools.map(t=>t.name)
  assert.deepEqual(names.slice(5),['get_shopping_list','add_shopping_items','update_shopping_item','delete_shopping_item','clear_checked_items'])
})

test('deux ajouts simultanés du même produit : le second est ignoré',async()=>{
  const f=fixture()
  const a={request_id:'courses-race-a',items:[{name:'Bananes',quantity:2}]}
  const b={request_id:'courses-race-b',items:[{name:'banane',quantity:7,unit:'pièce'}]}
  const results=await Promise.all([f.call('add_shopping_items',a),f.call('add_shopping_items',b)])
  assert.deepEqual(results.map(r=>r.structuredContent.items[0].status).sort(),['cree','deja_present'])
  const list=await f.list()
  assert.equal(list.count,1)
  assert.ok([2,7].includes(list.items[0].quantity))
})
