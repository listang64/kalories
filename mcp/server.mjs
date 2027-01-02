// Stateless remote MCP transport. No service-account credentials: every data
// request uses the isolated Firebase identity associated with the caller's key.
const PROJECT = 'kalories-20c02'
const API_KEY = 'AIzaSyC11EuTKjSzwqFw-6yHtCOUAkoz_W-Q2NI' // Firebase public web config
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`
const TYPES = ['breakfast', 'lunch', 'dinner', 'snack']
const CONFIDENCE = ['haute', 'moyenne', 'basse']
const VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26']
const dateSchema = {type:'string', pattern:'^\\d{4}-\\d{2}-\\d{2}$', description:'Date locale Europe/Paris, YYYY-MM-DD. Par défaut : aujourd’hui.'}
const num = (maximum, description) => ({type:'number',minimum:0,maximum,description})
const textSchema = (maxLength, description) => ({type:'string',maxLength,description})
const schema = (properties, required=[]) => ({type:'object',properties,required,additionalProperties:false})
const itemSchema = schema({
  name:textSchema(120,'Nom de l’aliment, préciser cru/cuit si pertinent'),
  grams:{type:'number',exclusiveMinimum:0,maximum:5000,description:'Quantité consommée, en grammes'},
  kcal100:num(900,'Kilocalories pour 100 g'),
  carbs100:num(100,'Glucides en g pour 100 g'),
  fat100:num(100,'Lipides en g pour 100 g'),
  protein100:num(100,'Protéines en g pour 100 g'),
  fiber100:num(100,'Fibres alimentaires en g pour 100 g (table Ciqual de préférence), 0 si l’aliment n’en contient pas. À renseigner.'),
  confidence:{type:'string',enum:CONFIDENCE,description:'Précision de l’estimation; basse si valeur incertaine'}
},['name','grams','kcal100','carbs100','fat100','protein100','confidence'])
const shoppingFields = {
  name:textSchema(120,'Nom du produit'),
  quantity:{type:'number',exclusiveMinimum:0,maximum:10000,description:'Quantité, par défaut 1'},
  unit:textSchema(20,'Unité courte facultative : g, kg, ml, L, pièce, paquet…'),
  category:textSchema(40,'Rayon facultatif : fruits, légumes, frais, épicerie, boissons, surgelés, hygiène, entretien…'),
  note:textSchema(200,'Précision facultative (marque, variété…)'),
}
const shoppingSchema = schema(shoppingFields,['name'])
const tools = [
  {name:'get_day',description:'Consulter les aliments, apports et dépenses enregistrés pour une journée du profil lié. Pas de données des autres comptes.',inputSchema:schema({date:dateSchema}),annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:'add_meal',description:'Ajouter un repas réellement consommé au profil lié. Quantités et valeurs pour 100 g; signaler les estimations. Utiliser une référence unique stable pour chaque repas, conserver la même en cas de réessai. Ne pas enregistrer un repas hypothétique. Au-delà de 3 aliments, l’opération reste atomique mais crée plusieurs entrées liées au même type de repas ; meal_ids liste tous leurs identifiants. Relire get_day avant toute correction.',inputSchema:schema({date:dateSchema,type:{type:'string',enum:TYPES},note:textSchema(500,'Note facultative'),request_id:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$',description:'Identifiant stable de cette opération, par exemple un UUID.'},items:{type:'array',minItems:1,maxItems:12,items:itemSchema}},['type','request_id','items']),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'update_meal',description:'Corriger uniquement un repas créé par cette clé. Utiliser son id retourné par get_day (modifiable=true). Envoyer uniquement les champs à corriger ; items remplace la liste complète des aliments. Les totaux sont recalculés automatiquement. Si plusieurs entrées sont renvoyées dans meal_ids, utiliser get_day et les IDs exacts pour corriger chaque entrée.',inputSchema:schema({meal_id:textSchema(220,'ID exact du repas retourné par get_day'),date:{...dateSchema,description:'Nouvelle date YYYY-MM-DD. Omettre pour conserver la date actuelle.'},type:{type:'string',enum:TYPES},note:textSchema(500,'Note'),items:{type:'array',minItems:1,maxItems:12,items:itemSchema}},['meal_id']),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}},
  {name:'delete_meal',description:'Supprimer uniquement un repas créé par cette clé, identifié par son id retourné par get_day (modifiable=true). Utiliser seulement sur demande de correction ou suppression du propriétaire. Ne jamais supprimer un repas manuel.',inputSchema:schema({meal_id:textSchema(220,'ID exact du repas à supprimer')},['meal_id']),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}},
  {name:'set_daily_energy',description:'Enregistrer ou corriger les mesures de dépense énergétique du jour. Valeurs absolues, pas des incréments. Indiquer uniquement les valeurs connues; ne pas inventer. La dépense totale inclut déjà la dépense active et au repos.',inputSchema:schema({date:dateSchema,totalKcal:num(20000,'Dépense énergétique totale de la journée'),activeKcal:num(15000,'Calories actives'),restingKcal:num(12000,'Calories au repos'),steps:{type:'integer',minimum:0,maximum:120000},source:textSchema(100,'Source des valeurs, par ex. Apple Santé ou estimation déclarée')},['source']),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'get_shopping_list',description:'Consulter la liste de courses du foyer du profil lié (la même que dans l’app Kalories). Pas d’accès aux autres foyers. Lire la liste avant d’ajouter pour éviter les doublons.',inputSchema:schema({include_checked:{type:'boolean',description:'Inclure les articles déjà cochés (achetés). Par défaut : true.'}}),annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:'add_shopping_items',description:'Ajouter des produits à la liste de courses du foyer du profil lié. Vérifier d’abord les doublons avec get_shopping_list. Utiliser un request_id unique et stable, conservé en cas de réessai. Si un produit de même nom normalisé existe déjà, même coché ou avec une autre quantité/unité, il est ignoré sans changement. Utiliser update_shopping_item uniquement pour une correction demandée.',inputSchema:schema({request_id:{type:'string',pattern:'^[A-Za-z0-9_-]{8,80}$',description:'Identifiant stable de cette opération, par exemple un UUID.'},items:{type:'array',minItems:1,maxItems:50,items:shoppingSchema}},['request_id','items']),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'update_shopping_item',description:'Corriger un article de la liste de courses du foyer du profil lié, identifié par son id exact retourné par get_shopping_list. Envoyer uniquement les champs à corriger ; checked=true marque l’article comme acheté.',inputSchema:schema({item_id:textSchema(160,'ID exact de l’article retourné par get_shopping_list'),...shoppingFields,checked:{type:'boolean',description:'Article acheté (coché) ou non'}},['item_id']),annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:false}},
  {name:'delete_shopping_item',description:'Supprimer un article de la liste de courses du foyer du profil lié, identifié par son id exact retourné par get_shopping_list. Seulement sur demande du propriétaire.',inputSchema:schema({item_id:textSchema(160,'ID exact de l’article à supprimer')},['item_id']),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}},
  {name:'clear_checked_items',description:'Retirer de la liste de courses du foyer du profil lié tous les articles cochés (achetés). Retourne le nombre d’articles retirés.',inputSchema:schema({}),annotations:{readOnlyHint:false,destructiveHint:true,idempotentHint:true,openWorldHint:false}},
]
class Failure extends Error { constructor(message, status=400){super(message);this.status=status} }
const check = (v,m) => {if(!v)throw new Failure(m)}
function upstreamFailure(phase, detail){console.warn('kalories-upstream', {phase,detail})}
function strictObject(value,allowed){check(value && typeof value==='object' && !Array.isArray(value),'Objet attendu');check(Object.keys(value).every(k=>allowed.includes(k)),'Paramètre non autorisé')}
function finite(n,min,max,label){check(typeof n==='number' && Number.isFinite(n) && n>=min && n<=max,`Valeur invalide : ${label}`);return n}
function clean(s,max,label,empty=false){check(typeof s==='string' && s.trim().length<=max && (empty||s.trim().length>0),`Texte invalide : ${label}`);return s.trim()}
export function parisDate(now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(x=>[x.type,x.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
function dateOf(d){if(d===undefined)return parisDate();check(typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d),'Date invalide');const t=new Date(d+'T00:00:00Z');check(Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===d&&d>='1900-01-01'&&d<=parisDate(),'Date invalide ou future');return d}
const MAX_MEAL_PART_ITEMS=3
const round1=n=>Math.round(n*10)/10
export function mealTotals(items){
  const sum=items.reduce((s,i)=>({kcal:s.kcal+i.kcal100*(i.grams/100),carbs:s.carbs+i.carbs100*(i.grams/100),fat:s.fat+i.fat100*(i.grams/100),protein:s.protein+i.protein100*(i.grams/100),fiber:s.fiber+(i.fiber100??0)*(i.grams/100)}),{kcal:0,carbs:0,fat:0,protein:0,fiber:0})
  return {kcal:Math.round(sum.kcal),carbs:round1(sum.carbs),fat:round1(sum.fat),protein:round1(sum.protein),fiber:round1(sum.fiber)}
}
// A single rule evaluation can reject five or more fully validated items.
function equivalentMeal(old,expected){return old&&JSON.stringify(canonical(Object.fromEntries(Object.keys(expected).map(k=>[k,old[k]]))))===JSON.stringify(canonical(expected))}
function summedParts(parts){return parts.reduce((s,p)=>({kcal:s.kcal+p.totals.kcal,carbs:round1(s.carbs+p.totals.carbs),fat:round1(s.fat+p.totals.fat),protein:round1(s.protein+p.totals.protein),fiber:round1(s.fiber+(p.totals.fiber??0))}),{kcal:0,carbs:0,fat:0,protein:0,fiber:0})}
function splitMeal(record){
  const parts=[]
  for(let offset=0;offset<record.items.length;offset+=MAX_MEAL_PART_ITEMS){
    const items=record.items.slice(offset,offset+MAX_MEAL_PART_ITEMS)
    parts.push({...record,note:offset===0?record.note:'',items,totals:mealTotals(items)})
  }
  return parts
}
function item(i){
  strictObject(i,Object.keys(itemSchema.properties));check(CONFIDENCE.includes(i.confidence),'Précision manquante ou invalide')
  return {name:clean(i.name,120,'aliment'),grams:Math.max(1,Math.round(finite(i.grams,0.01,5000,'grammes'))),kcal100:round1(finite(i.kcal100,0,900,'kcal100')),carbs100:round1(finite(i.carbs100,0,100,'carbs100')),fat100:round1(finite(i.fat100,0,100,'fat100')),protein100:round1(finite(i.protein100,0,100,'protein100')),fiber100:i.fiber100===undefined?0:round1(finite(i.fiber100,0,100,'fiber100')),confidence:i.confidence}
}
function encode(v){
  if(v===null)return {nullValue:null}
  if(typeof v==='number')return Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}
  if(typeof v==='string')return {stringValue:v}
  if(typeof v==='boolean')return {booleanValue:v}
  if(Array.isArray(v))return {arrayValue:{values:v.map(encode)}}
  return {mapValue:{fields:fields(v)}}
}
const fields=v=>Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))
function decode(v){
  if('integerValue'in v)return Number(v.integerValue)
  if('doubleValue'in v)return v.doubleValue
  if('stringValue'in v)return v.stringValue
  if('booleanValue'in v)return v.booleanValue
  if('timestampValue'in v)return v.timestampValue
  if('arrayValue'in v)return (v.arrayValue.values??[]).map(decode)
  if('mapValue'in v)return unfields(v.mapValue.fields??{})
  return null
}
const unfields=v=>Object.fromEntries(Object.entries(v??{}).map(([k,x])=>[k,decode(x)]))
async function authenticate(header,fetcher){
  const parts=/^Bearer kal_mcp_([A-Za-z0-9_-]{1,128})\.([a-f0-9]{32})\.([a-f0-9]{64})$/i.exec(header??'')
  if(!parts)throw new Failure('Clé Kalories requise',401)
  const [,owner,login,password]=parts
  let response
  try {response=await fetcher(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:`mcp-${login}@kalories.invalid`,password,returnSecureToken:true})})}catch(e){upstreamFailure('firebase-auth-network', e?.name==='TypeError'?'TypeError':'network');throw new Failure('Authentification momentanément indisponible',503)}
  if(response.status===429||response.status>=500)upstreamFailure('firebase-auth-http',response.status)
  if(!response.ok)throw new Failure(response.status===429||response.status>=500?'Authentification momentanément indisponible':'Clé Kalories invalide',response.status===429||response.status>=500?503:401)
  const auth=await response.json()
  if(!auth.idToken||!(/^[A-Za-z0-9_-]{1,128}$/.test(auth.localId)))throw new Failure('Clé Kalories invalide',401)
  const db=new Store(owner,auth.localId,auth.idToken,fetcher)
  const grant=await db.get(`mcpKeys/${auth.localId}`)
  if(!grant||grant.email!==`mcp-${login}@kalories.invalid`)throw new Failure('Clé Kalories révoquée ou invalide',401)
  return db
}
class Store {
  constructor(owner,agent,token,fetcher){Object.assign(this,{owner,agent,token,fetcher:(...args)=>fetcher(...args)})}
  async call(path,method='GET',body){
    let r
    try{r=await this.fetcher(DOCS+path,{method,headers:{authorization:`Bearer ${this.token}`,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)})}catch(e){upstreamFailure('firestore-network',e?.name==='TypeError'?'TypeError':'network');throw new Failure('Kalories indisponible, réessaie plus tard',503)}
    if(r.status===429||r.status>=500)upstreamFailure('firestore-http',r.status)
    if(r.status===404)return null
    if(!r.ok)throw new Failure(r.status===403?'Accès Kalories refusé':r.status===409?'Enregistrement déjà présent':'Enregistrement impossible',r.status)
    return r.json()
  }
  userPath(path=''){return `/users/${this.owner}${path?'/'+path:''}`}
  async get(path){const r=await this.call(this.userPath(path));return r?unfields(r.fields):null}
  async meals(date){
    const r=await this.call(this.userPath()+':runQuery','POST',{structuredQuery:{from:[{collectionId:'meals'}],where:{fieldFilter:{field:{fieldPath:'date'},op:'EQUAL',value:{stringValue:date}}},limit:201}})
    if(!Array.isArray(r))throw new Failure('Lecture de la journée impossible',503)
    const result=r.filter(x=>x.document).map(({document:d})=>({...unfields(d.fields),id:d.name.split('/').pop()}))
    if(result.length>200)throw new Failure('Trop de repas enregistrés pour cette journée')
    return result
  }
  async commit(writes){const r=await this.call(':commit','POST',{writes});if(!r?.writeResults)throw new Failure('Écriture non confirmée',503)}
  name(path){return `projects/${PROJECT}/databases/(default)/documents${this.userPath(path)}`}
  async mealParts(id){
    // Hash the full original id: even an 80-character request_id fits the
    // existing Firestore ownership regex, and different operations never share parts.
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id))),b=>b.toString(16).padStart(2,'0')).join('')
    return [id,...[1,2,3].map(n=>'mcp_'+this.agent+'_kalpart_'+hash+'_'+n)]
  }
  async addMeal(id,record){
    const ids=await this.mealParts(id)
    const parts=splitMeal(record)
    const result=created=>({id,meal_ids:ids.slice(0,parts.length),created,totals:summedParts(parts)})
    try {
      await this.commit(parts.map((part,i)=>({update:{name:this.name('meals/'+ids[i]),fields:fields(part)},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}})))
      return result(true)
    } catch (e) {
      // A retry never appends partial or duplicate entries. Firestore commits all
      // parts atomically, and the same request must match every recorded part.
      if(![409,400,503].includes(e.status))throw e
      const old=await Promise.all(ids.map(partId=>this.get('meals/'+partId)))
      if(old.every((part,i)=>i<parts.length?equivalentMeal(part,parts[i]):!part))return result(false)
      // Compatibility with a single entry created by an earlier release.
      if(equivalentMeal(old[0],record)&&old.slice(1).every(part=>!part))return {id,meal_ids:[id],created:false,totals:record.totals}
      if(old.some(Boolean))throw new Failure('Référence déjà utilisée pour un repas différent. Aucun doublon créé.',409)
      throw e
    }
  }
  ownsMeal(id){return typeof id==='string' && id.startsWith('mcp_'+this.agent+'_') && /^[A-Za-z0-9_-]{8,80}$/.test(id.slice(('mcp_'+this.agent+'_').length))}
  async editMeal(id,patch){
    if(!this.ownsMeal(id))throw new Failure('Ce repas n’a pas été créé par cette clé',403)
    const path='meals/'+id
    const doc=await this.call(this.userPath(path))
    if(!doc)throw new Failure('Repas introuvable',404)
    const old=unfields(doc.fields)
    if(old.uid!==this.owner||!doc.updateTime)throw new Failure('Modification non autorisée',403)
    const next={...patch}
    if(patch.items)next.totals=mealTotals(patch.items)
    if(patch.items?.length>MAX_MEAL_PART_ITEMS){
      // Expand a selected entry in one atomic commit, without modifying any
      // already-existing entry (including earlier parts of another operation).
      const ids=await this.mealParts(id)
      const record={uid:old.uid,date:patch.date??old.date,type:patch.type??old.type,note:patch.note??old.note,items:patch.items}
      const parts=splitMeal(record)
      const additional=await Promise.all(ids.slice(1,parts.length).map(partId=>this.get('meals/'+partId)))
      const groupedResult={id,meal_ids:ids.slice(0,parts.length),updated:true,date:record.date,totals:summedParts(parts)}
      if(additional.some(Boolean)){
        if(equivalentMeal(old,parts[0])&&additional.every((part,i)=>equivalentMeal(part,parts[i+1])))return groupedResult
        throw new Failure('Ce repas comporte déjà plusieurs entrées. Consulte get_day et corrige leurs identifiants séparément.',409)
      }
      const first={...patch,items:parts[0].items,totals:parts[0].totals}
      await this.commit([{update:{name:this.name(path),fields:fields(first)},updateMask:{fieldPaths:Object.keys(first)},currentDocument:{updateTime:doc.updateTime}},
        ...parts.slice(1).map((part,i)=>({update:{name:this.name('meals/'+ids[i+1]),fields:fields(part)},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}}))])
      return groupedResult
    }
    await this.commit([{update:{name:this.name(path),fields:fields(next)},updateMask:{fieldPaths:Object.keys(next)},currentDocument:{updateTime:doc.updateTime}}])
    return {id,updated:true,date:next.date??old.date,totals:next.totals??old.totals}
  }
  async deleteMeal(id){
    if(!this.ownsMeal(id))throw new Failure('Ce repas n’a pas été créé par cette clé',403)
    const path='meals/'+id
    const doc=await this.call(this.userPath(path))
    if(!doc)return {id,deleted:false,already_absent:true}
    if(unfields(doc.fields).uid!==this.owner||!doc.updateTime)throw new Failure('Suppression non autorisée',403)
    await this.commit([{delete:this.name(path),currentDocument:{updateTime:doc.updateTime}}])
    return {id,deleted:true}
  }
  async listDoc(){
    const profile=await this.get()
    const hid=profile?.householdId
    if(typeof hid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(hid))throw new Failure('Aucun foyer lié à ce profil : la liste de courses est indisponible',404)
    const path=`/households/${hid}/shared/courses`
    const doc=await this.call(path)
    return {path,name:`projects/${PROJECT}/databases/(default)/documents${path}`,updateTime:doc?.updateTime??null,items:unfields(doc?.fields).items??{}}
  }
  async editList(change){
    for(let attempt=0;attempt<4;attempt++){
      const list=await this.listDoc()
      const {writes,result}=change(list)
      if(!writes)return result
      const paths=Object.keys(writes).map(itemPath)
      const write=list.updateTime
        ?{update:{name:list.name,fields:{items:{mapValue:{fields:fields(Object.fromEntries(Object.entries(writes).filter(([,v])=>v)))}}}},updateMask:{fieldPaths:paths},currentDocument:{updateTime:list.updateTime}}
        :{update:{name:list.name,fields:fields({items:Object.fromEntries(Object.entries(writes).filter(([,v])=>v))})},currentDocument:{exists:false}}
      try{await this.commit([write]);return result}
      catch(e){if(![409,400].includes(e.status)||attempt===3)throw e}
    }
  }
  async setEnergy(date,values){
    const path='dailyEnergy/'+date
    await this.commit([{update:{name:this.name(path),fields:fields(values)},updateMask:{fieldPaths:Object.keys(values)},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]}])
    return this.get(path)
  }
}
const itemPath=id=>'items.`'+id+'`'
const AISLE_WORDS=[['produce',/fruit|legume|primeur/],['fresh',/frais|cremerie|laitier|fromage|viande|boucherie|poisson|charcut|traiteur|surgel/],['cleaning',/entretien|menage|nettoy|lessive/],['nonfood',/hygiene|beaute|soin|non.alimentaire|pharma|bebe|animal/],['grocery',/epicerie|boisson|conserve|cereale|petit.dejeuner|sucre|sale|boulangerie|pain|aperitif|condiment/]]
const AISLE_LABELS={produce:'Fruits et légumes',fresh:'Frais',nonfood:'Non alimentaire',grocery:'Épicerie',cleaning:'Produits d’entretien',other:'Autre'}
export const normalizeName=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()
// Align common French plurals with the app, plus accents, ligatures and
// punctuation. Quantities/units and checked state never affect identity.
export function shoppingProductKey(name){
  return normalizeName(name).replace(/œ/g,'oe').replace(/æ/g,'ae').replace(/[’'\-‐‑–—]+/g,' ')
    .split(/\s+/).filter(Boolean).map(word=>word.replace(/(eau|eu)x$/,'$1').replace(/s$/,'')).join(' ')
}
export function aisleOf(category){const c=normalizeName(category);return (AISLE_WORDS.find(([,re])=>re.test(c))??['other'])[0]}
const UNITS={g:'g',gr:'g',gramme:'g',grammes:'g',kg:'kg',ml:'ml',cl:'cl',l:'L',litre:'L',litres:'L',piece:'pièce',pieces:'pièce',pcs:'pièce',paquet:'paquet',paquets:'paquet',boite:'boîte',boites:'boîte',bouteille:'bouteille',bouteilles:'bouteille',sachet:'sachet',sachets:'sachet',pot:'pot',pots:'pot'}
export const unitKey=u=>{const k=normalizeName(u??'').replace(/\.$/,'');return UNITS[k]??k}
export function parseQuantity(text){
  const t=(text??'').trim()
  if(!t)return {quantity:1,unit:null,text:''}
  const m=/^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(t)
  if(!m)return {quantity:null,unit:null,text:t}
  return {quantity:Number(m[1].replace(',','.')),unit:m[2].trim()?unitKey(m[2]):null,text:t}
}
export function formatQuantity(quantity,unit){
  const n=Math.round(quantity*1000)/1000
  if(!unit)return n===1?'':String(n).replace('.',',')
  return `${String(n).replace('.',',')} ${unit}`
}
function shoppingView(id,v){
  const q=parseQuantity(v.quantity)
  return {id,name:v.name,quantity:q.quantity,unit:q.unit,quantity_text:q.text,checked:v.checked===true,...(v.aisle?{category:AISLE_LABELS[v.aisle]??v.aisle}:{}),...(v.note?{note:v.note}:{}),source:v.source==='mcp'?'mcp':'app',createdAt:v.createdAt??null,order:typeof v.order==='number'?v.order:0}
}
function shoppingInput(i,partial=false){
  strictObject(i,Object.keys(shoppingFields))
  const out={}
  if(i.name!==undefined||!partial)out.name=clean(i.name,120,'produit')
  if(i.quantity!==undefined)out.quantity=finite(i.quantity,0.001,10000,'quantité')
  if(i.unit!==undefined){const u=clean(i.unit,20,'unité',true);out.unit=u?unitKey(u):null}
  if(i.category!==undefined)out.aisle=aisleOf(clean(i.category,40,'rayon',true))
  if(i.note!==undefined)out.note=clean(i.note,200,'note',true)
  return out
}
const itemId=id=>{check(typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id),'Identifiant d’article invalide');return id}
const nowIso=()=>new Date().toISOString()
async function shopping(name,args,db){
  if(name==='get_shopping_list'){
    if(args.include_checked!==undefined)check(typeof args.include_checked==='boolean','include_checked : booléen attendu')
    const list=await db.listDoc()
    const all=Object.entries(list.items).filter(([,v])=>v&&typeof v.name==='string').map(([id,v])=>shoppingView(id,v)).sort((a,b)=>a.order-b.order)
    const items=(args.include_checked===false?all.filter(x=>!x.checked):all).map(({order,...x})=>x)
    return {items,count:items.length,unchecked_count:all.filter(x=>!x.checked).length}
  }
  if(name==='add_shopping_items'){
    check(typeof args.request_id==='string'&&/^[A-Za-z0-9_-]{8,80}$/.test(args.request_id),'Référence requise')
    check(Array.isArray(args.items)&&args.items.length>=1&&args.items.length<=50,'Entre 1 et 50 articles requis')
    const inputs=args.items.map(x=>shoppingInput(x))
    const op='mcp_'+db.agent+'_'+args.request_id
    return db.editList(list=>{
      const items=structuredClone(list.items), writes={}, report=[], stamp=nowIso()
      inputs.forEach((input,n)=>{
        const id=`${op}_${n}`, quantity=input.quantity??1, unit=input.unit??null
        if(items[id]){report.push({id,name:items[id].name,status:'deja_ajoute'});return}
        const merged=Object.entries(items).find(([,v])=>v&&Array.isArray(v.mcpOps)&&v.mcpOps.includes(id))
        if(merged){report.push({id:merged[0],name:merged[1].name,status:'deja_fusionne'});return}
        const target=Object.entries(items).find(([,v])=>v&&typeof v.name==='string'&&shoppingProductKey(v.name)===shoppingProductKey(input.name))
        if(target){
          const [tid,v]=target
          const q=parseQuantity(v.quantity)
          report.push({id:tid,name:v.name,status:'deja_present',quantity:q.quantity,unit:q.unit,checked:v.checked===true})
          return
        }
        items[id]={name:input.name,quantity:formatQuantity(quantity,unit),addedBy:db.owner,order:Date.now()+n,checked:false,source:'mcp',createdAt:stamp,updatedAt:stamp,...(input.aisle?{aisle:input.aisle}:{}),...(input.note?{note:input.note}:{})}
        writes[id]=items[id]
        report.push({id,name:input.name,status:'cree',quantity,unit})
      })
      const result={items:report,unchecked_count:Object.values(items).filter(v=>v&&v.checked!==true).length}
      return {writes:Object.keys(writes).length?writes:null,result}
    })
  }
  if(name==='update_shopping_item'){
    const id=itemId(args.item_id)
    const {item_id,checked,...rest}=args
    const patch=shoppingInput(rest,true)
    if(checked!==undefined){check(typeof checked==='boolean','checked : booléen attendu');patch.checked=checked}
    check(Object.keys(patch).length>0,'Au moins un champ à corriger est requis')
    return db.editList(list=>{
      const old=list.items[id]
      if(!old||typeof old.name!=='string')throw new Failure('Article introuvable dans la liste de courses de ce foyer',404)
      const next={...old,updatedAt:nowIso()}
      if(patch.name!==undefined){
        if(shoppingProductKey(patch.name)!==shoppingProductKey(old.name)&&Object.entries(list.items).some(([other,v])=>other!==id&&v&&typeof v.name==='string'&&shoppingProductKey(v.name)===shoppingProductKey(patch.name)))throw new Failure('Ce produit est déjà dans la liste. Aucun article modifié.',409)
        next.name=patch.name;if(normalizeName(patch.name)!==normalizeName(old.name)&&patch.aisle===undefined)delete next.aisle
      }
      if(patch.quantity!==undefined||patch.unit!==undefined){const q=parseQuantity(old.quantity);next.quantity=formatQuantity(patch.quantity??q.quantity??1,patch.unit!==undefined?patch.unit:q.unit)}
      if(patch.aisle!==undefined)next.aisle=patch.aisle
      if(patch.note!==undefined){if(patch.note)next.note=patch.note;else delete next.note}
      if(patch.checked!==undefined)next.checked=patch.checked
      return {writes:{[id]:next},result:{item:(({order,...x})=>x)(shoppingView(id,next)),updated:true}}
    })
  }
  if(name==='delete_shopping_item'){
    const id=itemId(args.item_id)
    return db.editList(list=>{
      if(!list.items[id])throw new Failure('Article introuvable dans la liste de courses de ce foyer',404)
      return {writes:{[id]:null},result:{id,deleted:true}}
    })
  }
  return db.editList(list=>{
    const ids=Object.entries(list.items).filter(([,v])=>v&&v.checked===true).map(([id])=>id)
    return {writes:ids.length?Object.fromEntries(ids.map(id=>[id,null])):null,result:{deleted:ids.length}}
  })
}
const SHOPPING=['get_shopping_list','add_shopping_items','update_shopping_item','delete_shopping_item','clear_checked_items']
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v}
async function invoke(name,args,db){
  const def=tools.find(t=>t.name===name);check(def,'Outil inconnu')
  strictObject(args,Object.keys(def.inputSchema.properties))
  if(SHOPPING.includes(name))return shopping(name,args,db)
  if(name==='delete_meal')return db.deleteMeal(args.meal_id)
  if(name==='update_meal'){
    const patch={}
    if(args.date!==undefined)patch.date=dateOf(args.date)
    if(args.type!==undefined){check(TYPES.includes(args.type),'Type de repas invalide');patch.type=args.type}
    if(args.note!==undefined)patch.note=clean(args.note,500,'note',true)
    if(args.items!==undefined){check(Array.isArray(args.items)&&args.items.length>=1&&args.items.length<=12,'Entre 1 et 12 aliments requis');patch.items=args.items.map(item)}
    check(Object.keys(patch).length>0,'Au moins un champ à corriger est requis')
    return db.editMeal(args.meal_id,patch)
  }
  const date=dateOf(args.date)
  if(name==='get_day'){
    const [meals,energy]=await Promise.all([db.meals(date),db.get('dailyEnergy/'+date)])
    const data=meals.map(m=>({id:m.id,modifiable:db.ownsMeal(m.id)&&m.uid===db.owner,type:m.type,note:m.note,items:m.items,totals:mealTotals(m.items??[])}))
    const totals=data.reduce((s,m)=>({kcal:s.kcal+m.totals.kcal,carbs:round1(s.carbs+m.totals.carbs),fat:round1(s.fat+m.totals.fat),protein:round1(s.protein+m.totals.protein),fiber:round1(s.fiber+(m.totals.fiber??0))}),{kcal:0,carbs:0,fat:0,protein:0,fiber:0})
    return {date,meals:data,totals,energy:energy??null,balanceKcal:typeof energy?.totalKcal==='number'?totals.kcal-energy.totalKcal:null}
  }
  if(name==='add_meal'){
    check(TYPES.includes(args.type),'Type de repas invalide')
    check(typeof args.request_id==='string'&&/^[A-Za-z0-9_-]{8,80}$/.test(args.request_id)&&!args.request_id.startsWith('kalpart_'),'Référence requise (préfixe kalpart_ réservé)')
    check(Array.isArray(args.items)&&args.items.length>=1&&args.items.length<=12,'Entre 1 et 12 aliments requis')
    const items=args.items.map(item)
    const record={uid:db.owner,date,type:args.type,note:clean(args.note??'',500,'note',true),items,totals:mealTotals(items)}
    return {date,...await db.addMeal('mcp_'+db.agent+'_'+args.request_id,record)}
  }
  const values={source:clean(args.source,100,'source')}
  for(const [k,max] of Object.entries({totalKcal:20000,activeKcal:15000,restingKcal:12000,steps:120000})){
    if(args[k]!==undefined){const n=finite(args[k],0,max,k);check(k!=='steps'||Number.isInteger(n),'Pas : entier attendu');values[k]=Math.round(n)}
  }
  check(Object.keys(values).length>1,'Au moins une mesure est requise')
  return {date,energy:await db.setEnergy(date,values)}
}
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,...extra}})
const rpc=(id,result)=>json({jsonrpc:'2.0',id,result})
const error=(id,code,message)=>json({jsonrpc:'2.0',id,error:{code,message}})
const result=v=>({content:[{type:'text',text:JSON.stringify(v)}],structuredContent:v})
// Workers' native fetch requires the global receiver, including after Store wraps it.
export async function handle(request,fetcher=(...args)=>globalThis.fetch(...args)){
  const url=new URL(request.url)
  if((url.pathname==='/health'||url.pathname==='/')&&request.method==='GET')return json({status:'ok',service:'kalories-mcp',version:'1.3.2'})
  if(!['/mcp','/api/mcp'].includes(url.pathname))return json({error:'Not found'},404)
  // Remote clients are server-side. No credential-bearing cross-origin browser requests.
  const origin=request.headers.get('origin')
  if(origin&&origin!==url.origin)return json({error:'Origin refused'},403)
  if(request.method!=='POST')return json({error:'POST required'},405,{allow:'POST'})
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return json({error:'JSON required'},415)
  if(Number(request.headers.get('content-length'))>65536)return json({error:'Request too large'},413)
  let message
  try{const raw=await request.text();if(raw.length>65536)return json({error:'Request too large'},413);message=JSON.parse(raw)}catch{return error(null,-32700,'JSON invalide')}
  if(!message||message.jsonrpc!=='2.0'||typeof message.method!=='string'||Array.isArray(message))return error(null,-32600,'Requête invalide')
  const id=message.id
  if(id!==undefined&&typeof id!=='string'&&typeof id!=='number'&&id!==null)return error(null,-32600,'ID invalide')
  let db
  try{db=await authenticate(request.headers.get('authorization'),fetcher)}catch(e){const status=e.status===403?401:([401,503].includes(e.status)?e.status:503);return json({error:status===401?'Clé Kalories invalide, absente ou révoquée':'Authentification indisponible'},status,status===401?{'www-authenticate':'Bearer'}:{})}
  if(id===undefined)return new Response(null,{status:202,headers:{'cache-control':'no-store'}})
  const params=message.params??{}
  switch(message.method){
    case 'initialize':return rpc(id,{protocolVersion:VERSIONS.includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:{name:'Kalories',version:'1.3.2'}})
    case 'server/discover':return rpc(id,{supportedVersions:['2026-07-28'],capabilities:{tools:{}},serverInfo:{name:'Kalories',version:'1.3.2'}})
    case 'ping':return rpc(id,{})
    case 'tools/list':return rpc(id,{tools})
    case 'tools/call':
      try{return rpc(id,result(await invoke(params.name,params.arguments??{},db)))}
      catch(e){return rpc(id,{isError:true,content:[{type:'text',text:e instanceof Failure?e.message:'Erreur Kalories, aucun résultat confirmé'}]})}
    default:return error(id,-32601,'Méthode inconnue')
  }
}
export default {fetch:request=>handle(request)}
