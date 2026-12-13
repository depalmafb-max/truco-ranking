import { db } from './firebase.js'
import {
  collection, doc, addDoc, deleteDoc, setDoc,
  onSnapshot, query, orderBy
} from 'firebase/firestore'

let partidos = [], sedes = [], playerColorMap = {}, colorIndex = 0
let menSeg = 'total', rankSeg = 'total'
let rankSort = {key:'score', dir:'desc'}
let unsubPartidos = null, unsubSedes = null

const FP_PORCENTAJE = 0.25

const PLAYER_COLORS = [
  {bg:'#E6F1FB',text:'#0C447C'},{bg:'#EAF3DE',text:'#27500A'},
  {bg:'#FAECE7',text:'#712B13'},{bg:'#FBEAF0',text:'#72243E'},
  {bg:'#FAEEDA',text:'#633806'},{bg:'#EEEDFE',text:'#3C3489'},
  {bg:'#E1F5EE',text:'#085041'},{bg:'#FCEBEB',text:'#791F1F'},
  {bg:'#F1EFE8',text:'#444441'},
]
const TOT_ICONS = {1:'👑', 2:'🏅', 3:'🎖️'}
const MOD_ICONS = {1:'🥇', 2:'🥈', 3:'🥉'}

function getPlayerColor(n){if(!playerColorMap[n]){playerColorMap[n]=PLAYER_COLORS[colorIndex%PLAYER_COLORS.length];colorIndex++;}return playerColorMap[n];}
function avatarHTML(name,size=30){const c=getPlayerColor(name);const ini=name.split(' ').map(w=>w[0]).join('').substring(0,2).toUpperCase();return`<div class="avatar" style="width:${size}px;height:${size}px;background:${c.bg};color:${c.text}">${ini}</div>`;}
function escAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}
function showSave(){const el=document.getElementById('save-ind');el.classList.add('show');setTimeout(()=>el.classList.remove('show'),2000);}
function setOnline(v){document.getElementById('conn-dot').className='conn-dot'+(v?' online':'');document.getElementById('conn-label').textContent=v?'En línea':'Sin conexión';}

function populateSedeSelects(){
  const allOpts='<option value="">Todas</option>'+sedes.map(s=>`<option value="${s.nombre}">${s.nombre}</option>`).join('')
  const pickOpts=sedes.length?sedes.map(s=>`<option value="${s.nombre}">${s.nombre}</option>`).join(''):'<option value="">Sin sedes</option>'
  ;['rank-sede','men-sede','gan-sede','hist-sede','jug-sede','rankpar-sede'].forEach(id=>{
    const el=document.getElementById(id);if(!el)return
    const prev=el.value;el.innerHTML=allOpts;if(prev)el.value=prev
  })
  ;['sede','edit-sede'].forEach(id=>{
    const el=document.getElementById(id);if(!el)return
    const prev=el.value;el.innerHTML=pickOpts;if(prev)el.value=prev
  })
}

function init(){
  document.getElementById('fecha').value=new Date().toISOString().split('T')[0]

  unsubSedes = onSnapshot(collection(db,'sedes'),(snap)=>{
    sedes=snap.docs.map(d=>({id:d.id,...d.data()}))
    sedes.sort((a,b)=>a.nombre.localeCompare(b.nombre))
    populateSedeSelects()
  },(e)=>{ console.error(e); setOnline(false) })

  unsubPartidos = onSnapshot(
    query(collection(db,'partidos'), orderBy('id','asc')),
    (snap)=>{
      partidos=snap.docs.map(d=>({fbKey:d.id,...d.data()}))
      playerColorMap={};colorIndex=0
      partidos.forEach(p=>[...p.teamA,...p.teamB].forEach(n=>getPlayerColor(n)))
      document.getElementById('loading-screen').style.display='none'
      document.getElementById('main-content').style.display='block'
      setOnline(true)
      updatePlayerFields()
      refreshActiveTab()
    },
    (e)=>{ console.error(e); setOnline(false); document.getElementById('loading-screen').innerHTML='<div class="loading">Error de conexión con Firestore.</div>' }
  )
}

function refreshActiveTab(){
  const ids=['cargar','ranking','mensual','ganadores','sedes','historial','jugadores','parejas','rankingparejas']
  const active=document.querySelector('.tab.active')
  if(!active)return
  const id=ids[[...document.querySelectorAll('.tab')].indexOf(active)]
  if(id==='ranking') renderRanking()
  if(id==='rankingparejas') renderRankingParejas()
  if(id==='mensual') renderMensual()
  if(id==='ganadores') renderGanadores()
  if(id==='sedes') renderSedes()
  if(id==='historial') renderHistorial()
  if(id==='jugadores'){renderJugadorSelect();if(document.getElementById('jugador-select').value)renderJugador()}
}

window.showTab=function(id){
  const ids=['cargar','ranking','mensual','ganadores','sedes','historial','jugadores','parejas','rankingparejas']
  document.querySelectorAll('.tab').forEach((t,i)=>t.classList.toggle('active',ids[i]===id))
  document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'))
  document.getElementById('sec-'+id).classList.add('active')
  if(id==='ranking') renderRanking()
  if(id==='rankingparejas') renderRankingParejas()
  if(id==='mensual') renderMensual()
  if(id==='ganadores') renderGanadores()
  if(id==='sedes') renderSedes()
  if(id==='historial') renderHistorial()
  if(id==='jugadores') renderJugadorSelect()
  if(id==='parejas'){updatePairSelectors();document.getElementById('pareja-stats').innerHTML=''}
}

function getPlayers(){const s=new Set();partidos.forEach(p=>[...p.teamA,...p.teamB].forEach(n=>s.add(n)));return[...s].sort()}

window.updatePlayerFields=function(){
  const n=parseInt(document.getElementById('modalidad').value)
  ;['a','b'].forEach(team=>{
    const div=document.getElementById('team-'+team+'-inputs');if(!div)return
    div.innerHTML='';for(let i=0;i<n;i++) div.innerHTML+=buildSlotHTML(team,i,'cargar')
  })
}

function buildSlotHTML(team,idx,prefix){
  const players=getPlayers()
  let html=`<div style="margin-bottom:12px"><div style="font-size:12px;color:#64748b;margin-bottom:5px">Jugador ${idx+1}</div>`
  html+=`<div class="players-list" id="ptags-${prefix}-${team}-${idx}">`
  players.forEach(p=>{
    const c=getPlayerColor(p)
    html+=`<button type="button" class="player-tag" id="ptag-${prefix}-${team}-${idx}-${p.replace(/[^a-zA-Z0-9]/g,'_')}" style="background:${c.bg};color:${c.text}" onclick="selectPlayer('${prefix}','${team}','${idx}','${p.replace(/'/g,"\\'")}')">${p}</button>`
  })
  html+=`<button type="button" class="add-new-btn" onclick="showNewInput('${prefix}','${team}','${idx}')">+ Nuevo</button></div>`
  html+=`<div id="newrow-${prefix}-${team}-${idx}" style="display:none" class="new-player-row"><input type="text" id="newname-${prefix}-${team}-${idx}" placeholder="Nombre"><button type="button" class="btn btn-sm btn-primary" onclick="confirmNew('${prefix}','${team}','${idx}')">OK</button></div>`
  html+=`<input type="hidden" id="sel-${prefix}-${team}-${idx}" value=""></div>`
  return html
}

window.selectPlayer=function(prefix,team,idx,name){
  const hidden=document.getElementById(`sel-${prefix}-${team}-${idx}`)
  const allTags=document.querySelectorAll(`#ptags-${prefix}-${team}-${idx} .player-tag`)
  if(hidden.value===name){hidden.value='';allTags.forEach(t=>t.classList.remove('selected'))}
  else{hidden.value=name;allTags.forEach(t=>t.classList.remove('selected'));const el=document.getElementById(`ptag-${prefix}-${team}-${idx}-${name.replace(/[^a-zA-Z0-9]/g,'_')}`);if(el)el.classList.add('selected')}
  updateDisabledTags(prefix)
}

function getN(prefix){return parseInt(document.getElementById(prefix==='cargar'?'modalidad':'edit-modalidad-val').value)}

function updateDisabledTags(prefix){
  const n=getN(prefix)
  const selected=new Set()
  ;['a','b'].forEach(t=>{for(let i=0;i<n;i++){const v=document.getElementById(`sel-${prefix}-${t}-${i}`);if(v&&v.value)selected.add(v.value)}})
  ;['a','b'].forEach(t=>{for(let i=0;i<n;i++){
    const cur=document.getElementById(`sel-${prefix}-${t}-${i}`)
    const curVal=cur?cur.value:''
    document.querySelectorAll(`#ptags-${prefix}-${t}-${i} .player-tag`).forEach(tag=>{
      tag.classList.toggle('disabled',selected.has(tag.textContent.trim())&&tag.textContent.trim()!==curVal)
    })
  }})
}

window.showNewInput=function(prefix,team,idx){document.getElementById(`newrow-${prefix}-${team}-${idx}`).style.display='flex';document.getElementById(`newname-${prefix}-${team}-${idx}`).focus()}

window.confirmNew=function(prefix,team,idx){
  const inp=document.getElementById(`newname-${prefix}-${team}-${idx}`)
  const name=inp.value.trim();if(!name)return
  getPlayerColor(name);const c=getPlayerColor(name)
  const tagsDiv=document.getElementById(`ptags-${prefix}-${team}-${idx}`)
  const addBtn=tagsDiv.querySelector('.add-new-btn')
  document.querySelectorAll(`#ptags-${prefix}-${team}-${idx} .player-tag`).forEach(t=>t.classList.remove('selected'))
  const btn=document.createElement('button')
  btn.type='button';btn.className='player-tag selected'
  btn.id=`ptag-${prefix}-${team}-${idx}-${name.replace(/[^a-zA-Z0-9]/g,'_')}`
  btn.style.background=c.bg;btn.style.color=c.text;btn.textContent=name
  btn.onclick=()=>window.selectPlayer(prefix,team,idx,name)
  tagsDiv.insertBefore(btn,addBtn)
  document.getElementById(`sel-${prefix}-${team}-${idx}`).value=name
  document.getElementById(`newrow-${prefix}-${team}-${idx}`).style.display='none'
  inp.value='';updateDisabledTags(prefix)
}

window.guardarPartido=async function(){
  const n=parseInt(document.getElementById('modalidad').value)
  const fecha=document.getElementById('fecha').value
  const sa=parseInt(document.getElementById('score-a').value)
  const sb=parseInt(document.getElementById('score-b').value)
  const sede=document.getElementById('sede').value
  const msg=document.getElementById('form-msg')
  if(!fecha){msg.textContent='Ingresá la fecha.';msg.style.color='#A32D2D';return}
  if(!sede){msg.textContent='Seleccioná una sede.';msg.style.color='#A32D2D';return}
  if(isNaN(sa)||isNaN(sb)||sa<0||sb<0||sa>30||sb>30){msg.textContent='Puntajes inválidos.';msg.style.color='#A32D2D';return}
  if(sa===sb){msg.textContent='Tiene que haber un ganador.';msg.style.color='#A32D2D';return}
  const teamA=[],teamB=[]
  for(let i=0;i<n;i++){
    const va=document.getElementById(`sel-cargar-a-${i}`).value
    const vb=document.getElementById(`sel-cargar-b-${i}`).value
    if(!va||!vb){msg.textContent='Seleccioná todos los jugadores.';msg.style.color='#A32D2D';return}
    if(teamA.includes(va)||teamB.includes(vb)||teamA.includes(vb)||teamB.includes(va)){msg.textContent='Jugadores repetidos.';msg.style.color='#A32D2D';return}
    teamA.push(va);teamB.push(vb)
  }
  try{
    await addDoc(collection(db,'partidos'),{id:Date.now(),fecha,teamA,teamB,scoreA:sa,scoreB:sb,modalidad:n,sede})
    showSave();msg.textContent='Partido guardado.';msg.style.color='#3B6D11'
    updatePlayerFields()
    document.getElementById('fecha').value=new Date().toISOString().split('T')[0]
    document.getElementById('score-a').value=30;document.getElementById('score-b').value=15
    setTimeout(()=>{msg.textContent=''},3000)
  }catch(e){console.error(e);msg.textContent='Error al guardar.';msg.style.color='#A32D2D'}
}

window.showAddSede=function(){document.getElementById('sede-modal').classList.add('active');document.getElementById('new-sede-name').value='';setTimeout(()=>document.getElementById('new-sede-name').focus(),100)}
window.closeSedeModal=function(){document.getElementById('sede-modal').classList.remove('active')}
window.confirmarSede=async function(){
  const nombre=document.getElementById('new-sede-name').value.trim();if(!nombre)return
  if(sedes.some(s=>s.nombre===nombre)){closeSedeModal();return}
  try{await addDoc(collection(db,'sedes'),{nombre});showSave();closeSedeModal()}catch(e){alert('Error.')}
}

window.openEditModal=function(fbKey){
  const p=partidos.find(x=>x.fbKey===fbKey);if(!p)return
  document.getElementById('edit-fbkey').value=fbKey
  document.getElementById('edit-modalidad-val').value=p.modalidad
  document.getElementById('edit-score-a').value=p.scoreA
  document.getElementById('edit-score-b').value=p.scoreB
  document.getElementById('edit-fecha').value=p.fecha
  populateSedeSelects()
  document.getElementById('edit-sede').value=p.sede||''
  const tA=document.getElementById('edit-team-a')
  const tB=document.getElementById('edit-team-b')
  tA.innerHTML='';tB.innerHTML=''
  for(let i=0;i<p.modalidad;i++){tA.innerHTML+=buildSlotHTML('a',i,'edit');tB.innerHTML+=buildSlotHTML('b',i,'edit')}
  p.teamA.forEach((name,i)=>{const h=document.getElementById(`sel-edit-a-${i}`);if(h){h.value=name;const el=document.getElementById(`ptag-edit-a-${i}-${name.replace(/[^a-zA-Z0-9]/g,'_')}`);if(el)el.classList.add('selected')}})
  p.teamB.forEach((name,i)=>{const h=document.getElementById(`sel-edit-b-${i}`);if(h){h.value=name;const el=document.getElementById(`ptag-edit-b-${i}-${name.replace(/[^a-zA-Z0-9]/g,'_')}`);if(el)el.classList.add('selected')}})
  updateDisabledTags('edit')
  document.getElementById('edit-msg').textContent=''
  document.getElementById('edit-modal').classList.add('active')
}
window.closeEditModal=function(){document.getElementById('edit-modal').classList.remove('active')}
window.guardarEdicion=async function(){
  const fbKey=document.getElementById('edit-fbkey').value
  const n=parseInt(document.getElementById('edit-modalidad-val').value)
  const fecha=document.getElementById('edit-fecha').value
  const sa=parseInt(document.getElementById('edit-score-a').value)
  const sb=parseInt(document.getElementById('edit-score-b').value)
  const sede=document.getElementById('edit-sede').value
  const msg=document.getElementById('edit-msg')
  if(!fecha){msg.textContent='Ingresá la fecha.';msg.style.color='#A32D2D';return}
  if(isNaN(sa)||isNaN(sb)||sa<0||sb<0||sa>30||sb>30){msg.textContent='Puntajes inválidos.';msg.style.color='#A32D2D';return}
  if(sa===sb){msg.textContent='Tiene que haber un ganador.';msg.style.color='#A32D2D';return}
  const teamA=[],teamB=[]
  for(let i=0;i<n;i++){
    const va=document.getElementById(`sel-edit-a-${i}`).value
    const vb=document.getElementById(`sel-edit-b-${i}`).value
    if(!va||!vb){msg.textContent='Seleccioná todos.';msg.style.color='#A32D2D';return}
    teamA.push(va);teamB.push(vb)
  }
  try{
    const p=partidos.find(x=>x.fbKey===fbKey)
    await setDoc(doc(db,'partidos',fbKey),{id:p.id,fecha,teamA,teamB,scoreA:sa,scoreB:sb,modalidad:n,sede})
    showSave();closeEditModal()
  }catch(e){msg.textContent='Error al guardar.';msg.style.color='#A32D2D'}
}
window.eliminarPartido=async function(fbKey){
  if(!confirm('¿Eliminar este partido?'))return
  try{await deleteDoc(doc(db,'partidos',fbKey));showSave()}catch(e){alert('Error.')}
}

function filterBySede(fp,sede){return sede?fp.filter(p=>p.sede===sede):fp}

function calcStats(fp){
  const stats={}
  fp.forEach(p=>{
    const g=p.scoreA>p.scoreB
    ;[...p.teamA].forEach(n=>{if(!stats[n])stats[n]={jugados:0,ganados:0,perdidos:0};stats[n].jugados++;if(g)stats[n].ganados++;else stats[n].perdidos++})
    ;[...p.teamB].forEach(n=>{if(!stats[n])stats[n]={jugados:0,ganados:0,perdidos:0};stats[n].jugados++;if(!g)stats[n].ganados++;else stats[n].perdidos++})
  })
  return stats
}

// Factor de presencia: 100% desde el 25% de los partidos totales (del conjunto que se está viendo);
// por debajo de ese umbral es proporcional: partidos jugados / umbral.
function calcRanking(stats,fp){
  const names=Object.keys(stats);if(!names.length)return[]
  const umbral=(fp?fp.length:0)*FP_PORCENTAJE
  const rows=names.map(name=>{
    const{jugados,ganados,perdidos}=stats[name]
    const wr=jugados>0?ganados/jugados:0
    const factor=umbral<=0?1:Math.min(1,jugados/umbral)
    return{name,jugados,ganados,perdidos,winRate:wr,factor,score:wr*factor}
  })
  rows.sort((a,b)=>{if(Math.abs(b.score-a.score)>0.0001)return b.score-a.score;if(b.ganados!==a.ganados)return b.ganados-a.ganados;return a.perdidos-b.perdidos})
  return rows
}

function rankOf(fp){return calcRanking(calcStats(fp),fp)}

window.sortRanking=function(key){
  if(rankSort.key===key){rankSort.dir=rankSort.dir==='desc'?'asc':'desc'}
  else{rankSort={key:key,dir:'desc'}}
  renderRanking()
}

window.verJugador=function(name){
  const sedeRank=document.getElementById('rank-sede').value
  showTab('jugadores')
  document.getElementById('jug-sede').value=sedeRank
  document.getElementById('jugador-select').value=name
  renderJugador()
  window.scrollTo({top:0,behavior:'smooth'})
}

function rankingTable(ranking,interactive){
  if(!ranking.length)return'<div class="empty-state">No hay datos.</div>'
  const rows=ranking.map((r,i)=>({...r,pos:i+1}))
  if(interactive){
    const field={score:'score',jugados:'jugados',ganados:'ganados',perdidos:'perdidos',fp:'factor'}[rankSort.key]||'score'
    const mult=rankSort.dir==='desc'?-1:1
    rows.sort((a,b)=>{const d=(a[field]-b[field])*mult;return Math.abs(d)>0.0001?d:a.pos-b.pos})
  }
  const th=(key,label,title)=>interactive
    ?`<th class="sortable${rankSort.key===key?' sorted':''}" title="${title}" onclick="sortRanking('${key}')">${label}${rankSort.key===key?(rankSort.dir==='desc'?' ▼':' ▲'):''}</th>`
    :`<th title="${title}">${label}</th>`
  return`<table><thead><tr><th>#</th><th>Jugador</th>${th('jugados','PJ','Partidos jugados')}${th('ganados','PG','Partidos ganados')}${th('perdidos','PP','Partidos perdidos')}<th>% Vic.</th>${th('fp','FP','Factor de presencia')}${th('score','Puntuación','Puntuación')}</tr></thead><tbody>${rows.map(r=>{
    const m=r.pos===1?'🥇':r.pos===2?'🥈':r.pos===3?'🥉':`<span style="color:#64748b">${r.pos}</span>`
    const nameCell=interactive
      ?`<div class="player-row player-link" data-name="${escAttr(r.name)}" onclick="verJugador(this.dataset.name)">${avatarHTML(r.name)}${r.name}</div>`
      :`<div class="player-row">${avatarHTML(r.name)}${r.name}</div>`
    return`<tr><td>${m}</td><td>${nameCell}</td><td>${r.jugados}</td><td>${r.ganados}</td><td>${r.perdidos}</td><td>${(r.winRate*100).toFixed(0)}%</td><td>${(r.factor*100).toFixed(0)}%</td><td><strong>${(r.score*100).toFixed(1)}</strong></td></tr>`
  }).join('')}</tbody></table>`
}

window.setRankSeg=function(val){
  rankSeg=val
  document.querySelectorAll('#rank-seg .seg-tab').forEach((t,i)=>t.classList.toggle('active',['total','2','3'][i]===val))
  renderRanking()
}

function renderRanking(){
  const sede=document.getElementById('rank-sede').value
  let fp=filterBySede(partidos,sede)
  if(rankSeg!=='total') fp=fp.filter(p=>String(p.modalidad)===rankSeg)
  const label=rankSeg==='total'?'Total':rankSeg+'v'+rankSeg
  document.getElementById('rank-table-title').textContent='Ranking general — '+label
  const stats=calcStats(fp);const ranking=calcRanking(stats,fp);const players=Object.keys(stats)
  const minPJ=Math.ceil(fp.length*FP_PORCENTAJE)
  document.getElementById('gen-metrics').innerHTML=`<div class="metric"><div class="metric-label">Partidos</div><div class="metric-value">${fp.length}</div></div><div class="metric"><div class="metric-label">Jugadores</div><div class="metric-value">${players.length}</div></div><div class="metric"><div class="metric-label">PJ para FP 100%</div><div class="metric-value">${minPJ}</div></div>`
  const desc=document.getElementById('rank-desc')
  if(desc) desc.textContent='Puntuación = (PG/PJ) × FP. El FP es 100% desde '+minPJ+' partidos jugados (25% de los '+fp.length+' partidos totales) y por debajo es proporcional. Tocá PJ, PG, PP, FP o Puntuación para ordenar (otro toque invierte el orden) y tocá un jugador para ver su ficha.'
  document.getElementById('gen-ranking-table').innerHTML=rankingTable(ranking,true)
}

function calcPairStats(fp){
  const stats={}
  fp.forEach(p=>{
    const g=p.scoreA>p.scoreB
    const kA=[...p.teamA].sort().join('|'),kB=[...p.teamB].sort().join('|')
    if(!stats[kA])stats[kA]={key:kA,names:[...p.teamA].sort(),jugados:0,ganados:0,perdidos:0}
    if(!stats[kB])stats[kB]={key:kB,names:[...p.teamB].sort(),jugados:0,ganados:0,perdidos:0}
    stats[kA].jugados++;if(g)stats[kA].ganados++;else stats[kA].perdidos++
    stats[kB].jugados++;if(!g)stats[kB].ganados++;else stats[kB].perdidos++
  })
  return stats
}

function calcPairRanking(stats){
  const entries=Object.values(stats);if(!entries.length)return[]
  const avg=entries.reduce((s,e)=>s+e.jugados,0)/entries.length
  return entries.map(e=>{
    const{jugados,ganados,perdidos,names,key}=e
    const wr=jugados>0?ganados/jugados:0
    const factor=jugados>=avg?1:(avg>0?jugados/avg:0)
    return{key,names,jugados,ganados,perdidos,winRate:wr,factor,score:wr*factor}
  }).sort((a,b)=>{if(Math.abs(b.score-a.score)>0.0001)return b.score-a.score;if(b.ganados!==a.ganados)return b.ganados-a.ganados;return a.perdidos-b.perdidos})
}

function pairNameHTML(names,size=20){return names.map(n=>`<span style="display:inline-flex;align-items:center;gap:2px;margin-right:3px">${avatarHTML(n,size)}<span style="font-size:12px">${n}</span></span>`).join('')}

function renderRankingParejas(){
  const sede=document.getElementById('rankpar-sede').value
  const mod=document.getElementById('rankpar-mod').value
  let fp=filterBySede(partidos,sede)
  if(mod) fp=fp.filter(p=>String(p.modalidad)===mod)
  const stats=calcPairStats(fp);const ranking=calcPairRanking(stats)
  const pairs=Object.keys(stats).length
  const avg=pairs>0?Object.values(stats).reduce((s,e)=>s+e.jugados,0)/pairs:0
  document.getElementById('rankpar-metrics').innerHTML=`<div class="metric"><div class="metric-label">Partidos</div><div class="metric-value">${fp.length}</div></div><div class="metric"><div class="metric-label">Parejas</div><div class="metric-value">${pairs}</div></div><div class="metric"><div class="metric-label">Promedio PJ</div><div class="metric-value">${avg.toFixed(1)}</div></div>`
  if(!ranking.length){document.getElementById('rankpar-table').innerHTML='<div class="empty-state">No hay datos.</div>';return}
  document.getElementById('rankpar-table').innerHTML=`<table><thead><tr><th>#</th><th>Pareja</th><th>PJ</th><th>PG</th><th>PP</th><th>% Vic.</th><th>Factor</th><th>Puntuación</th></tr></thead><tbody>${ranking.map((r,i)=>{
    const m=i===0?'🥇':i===1?'🥈':i===2?'🥉':`<span style="color:#64748b">${i+1}</span>`
    return`<tr><td>${m}</td><td>${pairNameHTML(r.names)}</td><td>${r.jugados}</td><td>${r.ganados}</td><td>${r.perdidos}</td><td>${(r.winRate*100).toFixed(0)}%</td><td>${(r.factor*100).toFixed(0)}%</td><td><strong>${(r.score*100).toFixed(1)}</strong></td></tr>`
  }).join('')}</tbody></table>`
}

function getMonths(fp){const m=new Set();(fp||partidos).forEach(p=>{if(p.fecha)m.add(p.fecha.substring(0,7))});return[...m].sort().reverse()}

function populateMonthSelect(selId,fp){
  const sel=document.getElementById(selId);if(!sel)return
  const months=getMonths(fp);const prev=sel.value
  sel.innerHTML=months.length===0?'<option value="">Sin datos</option>':months.map(m=>`<option value="${m}">${m}</option>`).join('')
  if(prev&&months.includes(prev))sel.value=prev
}

window.setMenSeg=function(val){
  menSeg=val
  document.querySelectorAll('#men-seg .seg-tab').forEach((t,i)=>t.classList.toggle('active',['total','2','3'][i]===val))
  renderMensual()
}

function renderMensual(){
  const sede=document.getElementById('men-sede').value
  const fpAll=filterBySede(partidos,sede)
  populateMonthSelect('mes-select',fpAll)
  const mes=document.getElementById('mes-select').value
  let fp=fpAll.filter(p=>p.fecha&&p.fecha.startsWith(mes))
  if(menSeg!=='total') fp=fp.filter(p=>String(p.modalidad)===menSeg)
  const label=menSeg==='total'?'Total':menSeg+'v'+menSeg
  document.getElementById('men-table-title').textContent='Ranking mensual — '+label
  const stats=calcStats(fp);const ranking=calcRanking(stats,fp);const keys=Object.keys(stats)
  const minPJ=Math.ceil(fp.length*FP_PORCENTAJE)
  document.getElementById('men-metrics').innerHTML=`<div class="metric"><div class="metric-label">Partidos</div><div class="metric-value">${fp.length}</div></div><div class="metric"><div class="metric-label">Jugadores</div><div class="metric-value">${keys.length}</div></div><div class="metric"><div class="metric-label">PJ para FP 100%</div><div class="metric-value">${minPJ}</div></div>`
  document.getElementById('men-ranking-table').innerHTML=rankingTable(ranking)
}

function getPodio(ranking){
  if(!ranking.length)return[]
  const podio=[];let i=0,pos=1
  while(i<ranking.length&&pos<=3){
    const grupo=[ranking[i]]
    while(i+1<ranking.length&&Math.abs(ranking[i+1].score-ranking[i].score)<0.0001&&ranking[i+1].ganados===ranking[i].ganados&&ranking[i+1].perdidos===ranking[i].perdidos){i++;grupo.push(ranking[i])}
    podio.push({pos,grupo});pos+=grupo.length;i++
    if(grupo.length>=3&&podio.length===1)break
  }
  return podio.filter(p=>p.pos<=3)
}

function podioHTML(podio,iconMap){
  if(!podio.length)return'<div style="color:#64748b;font-size:13px">Sin datos</div>'
  return podio.map(({pos,grupo})=>`<div class="podio-row"><div class="podio-medal">${iconMap[pos]||pos+'°'}</div><div class="podio-names">${grupo.map(r=>`<span style="display:inline-flex;align-items:center;gap:3px;margin-right:4px">${avatarHTML(r.name,20)}<span>${r.name}</span></span>`).join('')}</div></div>`).join('')
}

function getMesTitulos(stats){
  if(!Object.keys(stats).length)return{cabra:[],abono:[],aprendiz:[]}
  const names=Object.keys(stats)
  function winners(key){const best=Math.max(...names.map(n=>stats[n][key]));return best>0?names.filter(n=>stats[n][key]===best):[]}
  return{cabra:winners('ganados'),abono:winners('jugados'),aprendiz:winners('perdidos')}
}

function titulosHTML(stats){
  const{cabra,abono,aprendiz}=getMesTitulos(stats)
  if(!cabra.length&&!abono.length&&!aprendiz.length)return'<div class="empty-state">Sin datos.</div>'
  function tc(emoji,titulo,sub,ws){if(!ws.length)return'';return`<div class="title-card"><div class="title-card-header"><span class="title-emoji">${emoji}</span><div><div class="title-name">${titulo}</div><div style="font-size:12px;color:#64748b">${sub}</div></div></div><div class="title-winners">${ws.map(n=>`<span style="display:inline-flex;align-items:center;gap:4px;margin-right:8px">${avatarHTML(n,24)}<span style="font-size:13px;font-weight:500">${n}</span></span>`).join('')}</div></div>`}
  return tc('🐐','Modo Cabra','Más partidos ganados',cabra)+tc('📅','Abono Mensual','Más partidos jugados',abono)+tc('📚','Aprendiz Eterno','Más partidos perdidos',aprendiz)
}

function buildMedallero(sede){
  const months=getMonths()
  const med={}
  const blank=()=>({corona:0,copaplata:0,copabronze:0,oro2:0,plata2:0,bronce2:0,oro3:0,plata3:0,bronce3:0,cabra:0,abono:0,aprendiz:0})
  months.forEach(mes=>{
    const fp=filterBySede(partidos.filter(p=>p.fecha&&p.fecha.startsWith(mes)),sede)
    if(!fp.length)return
    const stats=calcStats(fp)
    getPodio(calcRanking(stats,fp)).forEach(({pos,grupo})=>{grupo.forEach(r=>{if(!med[r.name])med[r.name]=blank();if(pos===1)med[r.name].corona++;else if(pos===2)med[r.name].copaplata++;else if(pos===3)med[r.name].copabronze++;})})
    getPodio(rankOf(fp.filter(p=>p.modalidad===2))).forEach(({pos,grupo})=>{grupo.forEach(r=>{if(!med[r.name])med[r.name]=blank();if(pos===1)med[r.name].oro2++;else if(pos===2)med[r.name].plata2++;else if(pos===3)med[r.name].bronce2++;})})
    getPodio(rankOf(fp.filter(p=>p.modalidad===3))).forEach(({pos,grupo})=>{grupo.forEach(r=>{if(!med[r.name])med[r.name]=blank();if(pos===1)med[r.name].oro3++;else if(pos===2)med[r.name].plata3++;else if(pos===3)med[r.name].bronce3++;})})
    const{cabra,abono,aprendiz}=getMesTitulos(stats)
    cabra.forEach(n=>{if(!med[n])med[n]=blank();med[n].cabra++})
    abono.forEach(n=>{if(!med[n])med[n]=blank();med[n].abono++})
    aprendiz.forEach(n=>{if(!med[n])med[n]=blank();med[n].aprendiz++})
  })
  return med
}

function renderGanadores(){
  const sede=document.getElementById('gan-sede').value
  const fp=filterBySede(partidos,sede)
  const months=getMonths(fp)
  const div=document.getElementById('ganadores-content')
  if(!months.length){div.innerHTML='<div class="empty-state">No hay datos.</div>';return}
  const med=buildMedallero(sede)
  const players=Object.keys(med).sort((a,b)=>{
    const ma=med[a],mb=med[b]
    if(mb.corona!==ma.corona)return mb.corona-ma.corona
    if(mb.copaplata!==ma.copaplata)return mb.copaplata-ma.copaplata
    if(mb.copabronze!==ma.copabronze)return mb.copabronze-ma.copabronze
    return(mb.oro2+mb.oro3)-(ma.oro2+ma.oro3)
  })
  let html=''
  if(players.length){
    html+=`<div class="card"><div class="section-title" style="margin-bottom:6px">Medallero histórico</div><div style="font-size:12px;color:#64748b;margin-bottom:10px">👑🏅🎖️ = podio total &nbsp;|&nbsp; 🥇🥈🥉 = podio 2v2 y 3v3</div><div class="medallero-grid">`
    players.forEach(name=>{
      const m=med[name]
      const totSyms=[],modSyms=[],premios=[]
      for(let i=0;i<m.corona;i++)totSyms.push('👑')
      for(let i=0;i<m.copaplata;i++)totSyms.push('🏅')
      for(let i=0;i<m.copabronze;i++)totSyms.push('🎖️')
      for(let i=0;i<m.oro2;i++)modSyms.push('🥇')
      for(let i=0;i<m.plata2;i++)modSyms.push('🥈')
      for(let i=0;i<m.bronce2;i++)modSyms.push('🥉')
      for(let i=0;i<m.oro3;i++)modSyms.push('🥇')
      for(let i=0;i<m.plata3;i++)modSyms.push('🥈')
      for(let i=0;i<m.bronce3;i++)modSyms.push('🥉')
      if(m.cabra)premios.push(`🐐×${m.cabra}`)
      if(m.abono)premios.push(`📅×${m.abono}`)
      if(m.aprendiz)premios.push(`📚×${m.aprendiz}`)
      html+=`<div class="medallero-card">${avatarHTML(name,36)}<div class="medallero-name">${name}</div>${totSyms.length?`<div style="font-size:11px;color:#64748b">Total</div><div class="medallero-medals">${totSyms.join('')}</div>`:''} ${modSyms.length?`<div style="font-size:11px;color:#64748b">2v2/3v3</div><div class="medallero-medals">${modSyms.join('')}</div>`:''} ${premios.length?`<div style="margin-top:3px">${premios.map(p=>`<span class="premio-pill">${p}</span>`).join('')}</div>`:''}</div>`
    })
    html+=`</div></div>`
  }
  months.forEach(mes=>{
    const fpMes=filterBySede(partidos.filter(p=>p.fecha&&p.fecha.startsWith(mes)),sede)
    if(!fpMes.length)return
    const stats=calcStats(fpMes)
    const rT=calcRanking(stats,fpMes)
    const r2=rankOf(fpMes.filter(p=>p.modalidad===2))
    const r3=rankOf(fpMes.filter(p=>p.modalidad===3))
    html+=`<div class="mes-bloque"><div class="mes-bloque-header">${mes}</div><div class="mes-bloque-body"><div class="section-title" style="margin-bottom:10px">Podio</div><div class="ganadores-grid"><div class="ganadores-col"><div class="ganadores-col-title" style="color:#185FA5">2 vs 2 🥇🥈🥉</div>${podioHTML(getPodio(r2),MOD_ICONS)}</div><div class="ganadores-col"><div class="ganadores-col-title" style="color:#993C1D">3 vs 3 🥇🥈🥉</div>${podioHTML(getPodio(r3),MOD_ICONS)}</div><div class="ganadores-col"><div class="ganadores-col-title" style="color:#0C447C">Total 👑🏅🎖️</div>${podioHTML(getPodio(rT),TOT_ICONS)}</div></div><div class="section-title" style="margin-bottom:8px;margin-top:4px">Títulos</div>${titulosHTML(stats)}</div></div>`
  })
  div.innerHTML=html
}

function renderSedes(){
  const div=document.getElementById('sedes-content')
  if(!sedes.length){div.innerHTML='<div class="empty-state">No hay sedes cargadas.</div>';return}
  let html=''
  sedes.forEach(sede=>{
    const fp=partidos.filter(p=>p.sede===sede.nombre)
    const stats=calcStats(fp);const ranking=calcRanking(stats,fp)
    const players=Object.keys(stats).length
    const minPJ=Math.ceil(fp.length*FP_PORCENTAJE)
    html+=`<div class="sede-card"><div class="sede-card-header"><span>${sede.nombre}</span><span style="font-size:13px;opacity:.85">${fp.length} partidos · ${players} jugadores</span></div><div class="sede-card-body"><div class="metric-grid" style="margin-bottom:12px"><div class="metric"><div class="metric-label">Partidos</div><div class="metric-value">${fp.length}</div></div><div class="metric"><div class="metric-label">Jugadores</div><div class="metric-value">${players}</div></div><div class="metric"><div class="metric-label">PJ para FP 100%</div><div class="metric-value">${minPJ}</div></div></div>${rankingTable(ranking)}</div></div>`
  })
  div.innerHTML=html
}

function renderHistorial(){
  const sede=document.getElementById('hist-sede').value
  const fp=filterBySede(partidos,sede)
  const tbl=document.getElementById('historial-table')
  if(!fp.length){tbl.innerHTML='<div class="empty-state">Aún no hay partidos.</div>';return}
  const sorted=[...fp].sort((a,b)=>b.fecha.localeCompare(a.fecha))
  tbl.innerHTML=`<table><thead><tr><th>Fecha</th><th>Sede</th><th>Mod.</th><th>Equipo A</th><th>Res.</th><th>Equipo B</th><th>Ganador</th><th></th></tr></thead><tbody>${sorted.map(p=>{
    const gA=p.scoreA>p.scoreB
    const tA=p.teamA.map(n=>`<span style="display:inline-flex;align-items:center;margin-right:2px">${avatarHTML(n,16)}<span style="font-size:11px">${n}</span></span>`).join('')
    const tB=p.teamB.map(n=>`<span style="display:inline-flex;align-items:center;margin-right:2px">${avatarHTML(n,16)}<span style="font-size:11px">${n}</span></span>`).join('')
    return`<tr class="${gA?'row-win':'row-lose'}"><td>${p.fecha}</td><td style="font-size:11px;color:#64748b">${p.sede||'—'}</td><td><span class="badge badge-mod">${p.modalidad}v${p.modalidad}</span></td><td>${tA}</td><td style="text-align:center;font-weight:500">${p.scoreA}–${p.scoreB}</td><td>${tB}</td><td><span class="badge ${gA?'badge-win':'badge-lose'}">${gA?'Eq. A':'Eq. B'}</span></td><td style="white-space:nowrap"><button class="edit-btn" onclick="window.openEditModal('${p.fbKey}')">✏️</button><button class="delete-btn" onclick="window.eliminarPartido('${p.fbKey}')">✕</button></td></tr>`
  }).join('')}</tbody></table>`
}

function getPlayerMedals(playerName,sede){
  const months=getMonths()
  const res={corona:0,copaplata:0,copabronze:0,oro2:0,plata2:0,bronce2:0,oro3:0,plata3:0,bronce3:0,cabra:0,abono:0,aprendiz:0,detalle:[]}
  months.forEach(mes=>{
    const fpAll=filterBySede(partidos.filter(p=>p.fecha&&p.fecha.startsWith(mes)),sede)
    if(!fpAll.length)return
    const stats=calcStats(fpAll)
    let totSym='',mod2Sym='',mod3Sym=''
    getPodio(calcRanking(stats,fpAll)).forEach(({pos,grupo})=>{if(grupo.some(r=>r.name===playerName)){totSym=TOT_ICONS[pos]||'';if(pos===1)res.corona++;else if(pos===2)res.copaplata++;else if(pos===3)res.copabronze++}})
    getPodio(rankOf(fpAll.filter(p=>p.modalidad===2))).forEach(({pos,grupo})=>{if(grupo.some(r=>r.name===playerName)){mod2Sym=MOD_ICONS[pos]||'';if(pos===1)res.oro2++;else if(pos===2)res.plata2++;else if(pos===3)res.bronce2++}})
    getPodio(rankOf(fpAll.filter(p=>p.modalidad===3))).forEach(({pos,grupo})=>{if(grupo.some(r=>r.name===playerName)){mod3Sym=MOD_ICONS[pos]||'';if(pos===1)res.oro3++;else if(pos===2)res.plata3++;else if(pos===3)res.bronce3++}})
    const{cabra,abono,aprendiz}=getMesTitulos(stats)
    const premios=[]
    if(cabra.includes(playerName)){res.cabra++;premios.push('🐐 Modo Cabra')}
    if(abono.includes(playerName)){res.abono++;premios.push('📅 Abono Mensual')}
    if(aprendiz.includes(playerName)){res.aprendiz++;premios.push('📚 Aprendiz Eterno')}
    if(totSym||mod2Sym||mod3Sym||premios.length) res.detalle.push({mes,totSym,mod2Sym,mod3Sym,premios})
  })
  return res
}

function renderJugadorSelect(){
  const sel=document.getElementById('jugador-select');const players=getPlayers();const prev=sel.value
  sel.innerHTML='<option value="">-- Elegí un jugador --</option>'+players.map(p=>`<option value="${p}">${p}</option>`).join('')
  if(prev&&players.includes(prev)){sel.value=prev;renderJugador()}
  else document.getElementById('jugador-stats').innerHTML=''
}

window.renderJugador=function(){
  const name=document.getElementById('jugador-select').value
  const sede=document.getElementById('jug-sede').value
  const div=document.getElementById('jugador-stats')
  if(!name){div.innerHTML='';return}
  const mp=filterBySede(partidos,sede).filter(p=>[...p.teamA,...p.teamB].includes(name)).sort((a,b)=>b.fecha.localeCompare(a.fecha))
  const stats=calcStats(mp);const st=stats[name]||{jugados:0,ganados:0,perdidos:0}
  const wr=st.jugados>0?st.ganados/st.jugados:0
  const byMonth={}
  mp.forEach(p=>{const m=p.fecha.substring(0,7);if(!byMonth[m])byMonth[m]={jugados:0,ganados:0};byMonth[m].jugados++;const gA=p.scoreA>p.scoreB,inA=p.teamA.includes(name);if((inA&&gA)||(!inA&&!gA))byMonth[m].ganados++})
  const c=getPlayerColor(name)
  const lg=getPlayerMedals(name,sede)
  const totPills=[];if(lg.corona)totPills.push(`👑×${lg.corona}`);if(lg.copaplata)totPills.push(`🏅×${lg.copaplata}`);if(lg.copabronze)totPills.push(`🎖️×${lg.copabronze}`)
  const modPills=[];if(lg.oro2||lg.oro3)modPills.push(`🥇×${lg.oro2+lg.oro3}`);if(lg.plata2||lg.plata3)modPills.push(`🥈×${lg.plata2+lg.plata3}`);if(lg.bronce2||lg.bronce3)modPills.push(`🥉×${lg.bronce2+lg.bronce3}`)
  const titPills=[];if(lg.cabra)titPills.push(`🐐×${lg.cabra}`);if(lg.abono)titPills.push(`📅×${lg.abono}`);if(lg.aprendiz)titPills.push(`📚×${lg.aprendiz}`)
  const allPills=[...totPills,...modPills,...titPills]
  div.innerHTML=`
    <div class="card" style="border-left:3px solid ${c.text}">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:${allPills.length?'10px':'0'}">${avatarHTML(name,40)}<div><div style="font-size:16px;font-weight:500">${name}</div><div style="font-size:12px;color:#64748b">${st.jugados} partidos jugados</div></div></div>
      ${allPills.length?`<div style="display:flex;flex-wrap:wrap;gap:5px">${allPills.map(s=>`<span style="font-size:13px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:20px;padding:3px 10px">${s}</span>`).join('')}</div>`:''}
    </div>
    <div class="metric-grid"><div class="metric"><div class="metric-label">PJ</div><div class="metric-value">${st.jugados}</div></div><div class="metric"><div class="metric-label">PG</div><div class="metric-value">${st.ganados}</div></div><div class="metric"><div class="metric-label">PP</div><div class="metric-value">${st.perdidos}</div></div><div class="metric"><div class="metric-label">% Victorias</div><div class="metric-value">${(wr*100).toFixed(0)}%</div></div></div>
    ${lg.detalle.length?`<div class="card"><div class="section-title">Historial de logros</div><table><thead><tr><th>Mes</th><th>Total</th><th>2v2</th><th>3v3</th><th>Premios</th></tr></thead><tbody>${lg.detalle.map(d=>`<tr><td>${d.mes}</td><td style="font-size:16px">${d.totSym||'—'}</td><td style="font-size:16px">${d.mod2Sym||'—'}</td><td style="font-size:16px">${d.mod3Sym||'—'}</td><td>${d.premios.map(p=>`<span class="premio-pill">${p}</span>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>`:''}
    <div class="card"><div class="section-title">Evolución mensual</div>${Object.keys(byMonth).sort().reverse().map(m=>{const b=byMonth[m];const bwr=b.jugados>0?b.ganados/b.jugados:0;return`<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:3px"><span>${m}</span><span style="color:#64748b">${b.ganados}/${b.jugados} — ${(bwr*100).toFixed(0)}%</span></div><div class="progress-bar-bg"><div class="progress-bar" style="width:${(bwr*100).toFixed(0)}%;background:${c.text}"></div></div></div>`}).join('')}</div>
    <div class="card"><div class="section-title">Últimos partidos</div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Sede</th><th>Compañeros</th><th>Rivales</th><th>Resultado</th><th></th></tr></thead><tbody>${mp.slice(0,10).map(p=>{
      const inA=p.teamA.includes(name),gA=p.scoreA>p.scoreB,gano=(inA&&gA)||(!inA&&!gA)
      const comp=(inA?p.teamA:p.teamB).filter(n=>n!==name),rival=inA?p.teamB:p.teamA
      const rP=inA?p.scoreA:p.scoreB,rR=inA?p.scoreB:p.scoreA
      return`<tr class="${gano?'row-win':'row-lose'}"><td>${p.fecha}</td><td style="font-size:11px;color:#64748b">${p.sede||'—'}</td><td>${comp.length?comp.map(n=>`<span style="display:inline-flex;align-items:center;gap:2px;margin-right:3px">${avatarHTML(n,16)}<span style="font-size:11px">${n}</span></span>`).join(''):'—'}</td><td>${rival.map(n=>`<span style="display:inline-flex;align-items:center;gap:2px;margin-right:3px">${avatarHTML(n,16)}<span style="font-size:11px">${n}</span></span>`).join('')}</td><td>${rP}–${rR}</td><td><span class="badge ${gano?'badge-win':'badge-lose'}">${gano?'Ganó':'Perdió'}</span></td></tr>`
    }).join('')}</tbody></table></div></div>`
}

function updatePairSelectors(){
  const n=parseInt(document.getElementById('pair-size').value);const players=getPlayers();const div=document.getElementById('pair-selectors');div.innerHTML=''
  for(let i=1;i<=n;i++){const sel=document.createElement('select');sel.id='pair-p'+i;sel.style.minWidth='140px';sel.innerHTML='<option value="">Jugador '+i+'</option>'+players.map(p=>`<option value="${p}">${p}</option>`).join('');div.appendChild(sel)}
  document.getElementById('pareja-stats').innerHTML=''
}

window.buscarPareja=function(){
  const n=parseInt(document.getElementById('pair-size').value);const names=[]
  for(let i=1;i<=n;i++){const v=document.getElementById('pair-p'+i).value;if(!v){document.getElementById('pareja-stats').innerHTML='<div class="card"><div class="empty-state">Seleccioná todos los jugadores.</div></div>';return}if(names.includes(v)){document.getElementById('pareja-stats').innerHTML='<div class="card"><div class="empty-state">Jugador repetido.</div></div>';return}names.push(v)}
  const sorted=[...names].sort()
  const fp=partidos.filter(p=>{const tA=[...p.teamA].sort().join('|'),tB=[...p.teamB].sort().join('|'),target=sorted.join('|');return tA===target||tB===target})
  if(!fp.length){document.getElementById('pareja-stats').innerHTML='<div class="card"><div class="empty-state">No hay partidos para esta pareja.</div></div>';return}
  let gan=0,per=0,pF=0,pC=0
  fp.forEach(p=>{const inA=[...p.teamA].sort().join('|')===sorted.join('|'),gA=p.scoreA>p.scoreB;if((inA&&gA)||(!inA&&!gA))gan++;else per++;pF+=inA?p.scoreA:p.scoreB;pC+=inA?p.scoreB:p.scoreA})
  const tot=gan+per,wrate=tot>0?gan/tot:0
  const s2=[...fp].sort((a,b)=>b.fecha.localeCompare(a.fecha))
  document.getElementById('pareja-stats').innerHTML=`
    <div class="card" style="border-top:3px solid #0C447C"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${names.map(n=>`<span style="display:inline-flex;align-items:center;gap:4px">${avatarHTML(n,28)}<span style="font-weight:500;font-size:13px">${n}</span></span>`).join('<span style="color:#64748b;margin:0 4px">+</span>')}</div></div>
    <div class="metric-grid"><div class="metric"><div class="metric-label">PJ</div><div class="metric-value">${tot}</div></div><div class="metric"><div class="metric-label">Ganados</div><div class="metric-value">${gan}</div></div><div class="metric"><div class="metric-label">Perdidos</div><div class="metric-value">${per}</div></div><div class="metric"><div class="metric-label">% Vic.</div><div class="metric-value">${(wrate*100).toFixed(0)}%</div></div><div class="metric"><div class="metric-label">Pts. favor</div><div class="metric-value">${pF}</div></div><div class="metric"><div class="metric-label">Pts. contra</div><div class="metric-value">${pC}</div></div></div>
    <div class="card"><div class="section-title">Historial</div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Sede</th><th>Rival</th><th>Resultado</th><th></th></tr></thead><tbody>${s2.map(p=>{
      const inA=[...p.teamA].sort().join('|')===sorted.join('|'),gA=p.scoreA>p.scoreB,gano=(inA&&gA)||(!inA&&!gA)
      const rival=inA?p.teamB:p.teamA,rP=inA?p.scoreA:p.scoreB,rR=inA?p.scoreB:p.scoreA
      return`<tr class="${gano?'row-win':'row-lose'}"><td>${p.fecha}</td><td style="font-size:11px;color:#64748b">${p.sede||'—'}</td><td>${rival.map(n=>`<span style="display:inline-flex;align-items:center;gap:2px;margin-right:3px">${avatarHTML(n,16)}<span style="font-size:11px">${n}</span></span>`).join('')}</td><td style="font-weight:500">${rP}–${rR}</td><td><span class="badge ${gano?'badge-win':'badge-lose'}">${gano?'Ganó':'Perdió'}</span></td></tr>`
    }).join('')}</tbody></table></div></div>`
}

init()
