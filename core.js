/* Atril core: parsing, transposition, simplification, page layout. No DOM. */
(function (G) {
'use strict';
const SH = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FL = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const L2I = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const LAT = {Do:'C',Re:'D',Mi:'E',Fa:'F',Sol:'G',La:'A',Si:'B'};
const SUF = '((?:maj|Maj|MAJ|MA|ma|min|mi|m|M|dim|aum|aug|sus|add|no|omit|alt|º|°|ø|Ø|Δ|\\+|-|\\d|b|#|♯|♭|\\(|\\)|,|\\/(?=\\d))*)';
const CH_RE = new RegExp('^([A-G](?:#|b|♯|♭)?)' + SUF + '(?:\\/([A-G](?:#|b|♯|♭)?))?$');
const LT_RE = new RegExp('^(Do|Re|Mi|Fa|Sol|La|Si)(#|b|♯|♭)?' + SUF + '(?:\\/(Do|Re|Mi|Fa|Sol|La|Si)(#|b|♯|♭)?)?$');
const SYM_RE = /^(\|+|\/+|-+|%|\*+|x\d+|\d+x|\(x?\d+x?\)|N\.?C\.?|:?\|\|?:?|\.+|~+|>+)$/i;

function acc(a){return a==='♯'?'#':a==='♭'?'b':(a||'')}
function idx(n){let i=L2I[n[0]];const a=acc(n.slice(1));if(a==='#')i++;else if(a==='b')i--;return (i+12)%12}

function parseChord(tok){
  let pre='',post='',t=tok;
  const m0=t.match(/^(\(+)/);if(m0){pre=m0[1];t=t.slice(pre.length)}
  const m1=t.match(/(\]+|,|\.+)$/);if(m1&&t.length>m1[1].length){post=m1[1];t=t.slice(0,-post.length)}
  const cnt=(x,ch)=>x.split(ch).length-1;
  while(t.endsWith(')')&&cnt(t,')')>cnt(t,'(')){post=')'+post;t=t.slice(0,-1)}
  let m=t.match(CH_RE),lat=false;
  if(!m){const l=t.match(LT_RE);if(!l)return null;lat=true;
    m=[t,LAT[l[1]]+acc(l[2]),l[3],l[4]?LAT[l[4]]+acc(l[5]):undefined];}
  let suf=m[2]||'';
  if(cnt(suf,'(')!==cnt(suf,')'))return null;
  if(lat&&/^mi/.test(suf))suf='m'+suf.slice(2);
  return {pre,root:m[1][0]+acc(m[1].slice(1)),suf,bass:m[3]?m[3][0]+acc(m[3].slice(1)):'',post,lat};
}
function chordStr(c){return c.root+c.suf+(c.bass?'/'+c.bass:'')}
function isMinor(c){return /^(m(?!aj)|mi(?!n)|min|-)/.test(c.suf)&&!/^maj/.test(c.suf)}
function isSym(t){return SYM_RE.test(t)}

function useFlats(keyName){return /b/.test(keyName)||['F','Dm','Gm','Cm','Fm'].includes(keyName)}
function nameNote(i,flat){return (flat?FL:SH)[(i%12+12)%12]}
function trChord(c,n,mode,flat){
  if(!n&&mode==='auto')return chordStr(c);
  const f=mode==='b'?true:mode==='#'?false:flat;
  const r=nameNote(idx(c.root)+n,f),b=c.bass?nameNote(idx(c.bass)+n,f):'';
  return r+c.suf+(b?'/'+b:'');
}
// Auto spelling by scale degree: b2 b3 b6 b7 as flats (Eb, Bb in G), #4 as sharp, the rest as the key spells it
function spellKey(c,n,key){const ki=keyInfo(key);if(!ki)return trChord(c,n,'auto',false);
  const tf=useFlats(key),dim=/dim|°|º|o7/.test(c.suf);
  const bi=ki.minor?ki.i+3:ki.i;const nm=i=>{const off=((i-bi)%12+12)%12;if(dim&&[1,3,6,8].includes(off))return nameNote(i,false);if([1,3,8,10].includes(off))return nameNote(i,!(ki.minor&&off===8)&&true);if(off===6)return nameNote(i,false);return nameNote(i,tf)};
  return nm(idx(c.root)+n)+c.suf+(c.bass?'/'+nm(idx(c.bass)+n):'')}
// hide beat slashes: a bar that starts with slashes keeps the chord that was sounding
function beatsOff(bars){let prev=null;return bars.map(b=>{const out=[];b.forEach(k=>{if(k.t==='/'){if(!out.length&&prev)out.push(prev);return}out.push(k);if(k.c||k.t==='N.C.')prev=k});if(!out.length&&prev)out.push(prev);return out})}
// chords-only view of a section: chord rows only, identical consecutive rows merged into xN
function chordRows(items){const out=[];const sig=it=>(it.cl.bars?'B':'')+it.cl.tk.map(k=>k.t).join(' ')+'#'+normRep(it.cl.note).rest;
  for(const it0 of items){if(it0.k==='gap'||it0.k==='tx')continue;const it=it0.k==='pair'?{k:'ch',cl:it0.cl}:it0;
    const p=out[out.length-1];if(it.k==='ch'&&p&&p.k==='ch'&&sig(p)===sig(it)){const a=normRep(p.cl.note),b=normRep(it.cl.note);out[out.length-1]={k:'ch',cl:Object.assign({},p.cl,{note:repNote((a.n||1)+(b.n||1),a.rest)})};continue}
    out.push(it)}return out}
function keyInfo(k){const m=String(k||'').trim().match(/^([A-G](?:#|b)?)(m)?$/);if(!m)return null;return {i:idx(m[1]),minor:!!m[2]}}
const KEY_MAJ=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const KEY_MIN=['Cm','C#m','Dm','Ebm','Em','Fm','F#m','Gm','G#m','Am','Bbm','Bm'];
function keyName(i,minor){i=(i%12+12)%12;return (minor?KEY_MIN:KEY_MAJ)[i]}
function trKey(k,n){const ki=keyInfo(k);return ki?keyName(ki.i+n,ki.minor):''}

/* ---------- line classification ---------- */
function toks(line){const out=[];line.replace(/\S+/g,(m,i)=>{out.push({t:m,col:i});return m});return out}
// repeat marks in any spelling -> {n, rest}: x2, 2x, (x2), [x3], 3 veces, bis, (repeat), repetir...
function normRep(note){let n=0,s=String(note||'');
  s=s.replace(/(?:^|\s)[x×]\s?(\d+)\s*veces\b/gi,(m,a)=>{n=+a;return ' '});if(!n)s=s.replace(/\[\s*x\s?(\d+)\s*\]|\(\s*x\s?(\d+)\s*\)|\(\s*(\d+)\s?x\s*\)|(?:^|\s)[x×]\s?(\d+)(?=\s|$|[,;.)])|(?:^|\s)(\d+)\s?[x×](?=\s|$|[,;.)])|\b(\d+)\s?(?:veces|times)\b/gi,(m,a,b,c,d,e,f)=>{n=+(a||b||c||d||e||f);return ' '});
  if(!n)s=s.replace(/\(?\b(bis|repeat|rep|repetir|repite|repetimos|repeat twice)\b\.?\)?/i,()=>{n=2;return ' '});
  s=s.replace(/\(\s*\)|\[\s*\]/g,' ').replace(/^[\s,;·:\-]+|[\s,;·:\-]+$/g,'').replace(/\s+/g,' ').trim();return {n,rest:s}}
function repNote(n,rest){return [n>1?'x'+n:'',rest||''].filter(Boolean).join(' ')}
function dashRuns(l){return l.replace(/\S+/g,t=>{if(/[^-]-[^-]/.test(t)){const ps=t.split('-');if(ps.length>1&&ps.every(p=>p&&parseChord(p)))return ps.join(' ')}return t})}
function chordLine(line){
  let l=dashRuns(line);{const pm=l.match(/^(\s*)\(\s*([^()]+?)\s*\)\s*$/);if(pm&&pm[2].split(/\s+/).every(w=>parseChord(w)||isSym(w)))l=pm[1]+' '+pm[2]}
  if(/\|/.test(l))l=l.replace(/\|\|:|:\|\||\|:|:\||\|\||\|/g,m=>' '+m+' ');
  l=l.replace(/\S+/g,t=>{const m=t.match(/^(.+?)(\/+)$/);if(m&&parseChord(m[1]))return m[1]+' '+m[2].split('').join(' ');if(/^\/{2,}$/.test(t))return t.split('').join(' ');return t});
  const r=chordLine0(l);if(!r||!r.tk.some(k=>k.c))return r;
  const rp=/^(\(?(x\s?\d+|\d+\s?x)\)?|\[x\d+\])$/i;const tail=[];while(r.tk.length&&rp.test(r.tk[r.tk.length-1].t))tail.unshift(r.tk.pop().t);if(tail.length)r.note=(tail.join(' ')+(r.note?' '+r.note:''));
  const isBar=t=>/^(\|\|?:?|:?\|\|?)$/.test(t);
  const bars=r.tk.some(k=>isBar(k.t));
  let rep=false;const fb=r.tk.find(k=>!k.c&&k.s),lb=[...r.tk].reverse().find(k=>!k.c&&k.s);
  if(fb&&/^\|{1,2}:$/.test(fb.t)&&lb&&/^:\|{1,2}$/.test(lb.t))rep=true;
  const out=[];
  for(const k of r.tk){if(k.c){out.push(k);continue}
    let t=k.t;
    if(isBar(t)){if(bars)out.push(Object.assign({},k,{t:'|'}));continue}
    if(/^n\.?c\.?$/i.test(t)){out.push(Object.assign({},k,{t:'N.C.'}));continue}
    if(/^\*+$|^~+$/.test(t))continue;
    if(/^-+$/.test(t)){if(bars)for(let i=0;i<t.length;i++)out.push({t:'/',col:k.col+i,s:1});continue}
    if(/^\.+$/.test(t)){for(let i=0;i<t.length;i++)out.push({t:'/',col:k.col+i,s:1});continue}
    out.push(k)}
  r.tk=out;
  const nr=normRep(r.note);if(rep&&!nr.n)nr.n=2;r.note=repNote(nr.n,nr.rest);
  if(!bars&&r.tk.some(k=>k.t==='/')&&r.tk[0].c){const gs=[];for(const k of r.tk){if(k.c||k.t==='N.C.')gs.push([k]);else if(k.t==='/'&&gs.length)gs[gs.length-1].push(k);else{gs.length=0;break}}
    if(gs.length>1&&gs.every(g=>g.length===gs[0].length)&&gs[0].length>=3){r.bars=gs;r.tk=gs.flat();return r}}
  if(bars){const bs=[];let cur=[];for(const k of r.tk){if(k.t==='|'){if(cur.length)bs.push(cur);cur=[]}else cur.push(k)}if(cur.length)bs.push(cur);r.bars=bs;r.tk=r.tk.filter(k=>k.t!=='|')}
  return r}
function chordLine0(line){
  // pull out parenthetical notes that hold words
  let note='';
  let l=line.replace(/\([^()]*\)/g,(m,off)=>{
    if(off>0&&/\S/.test(line[off-1]))return m;
    const inner=m.slice(1,-1).trim();
    if(!inner)return m;
    const ws=inner.split(/\s+/);
    if(ws.every(w=>parseChord(w)||isSym(w)))return m;
    note+=(note?' ':'')+m;return ' '.repeat(m.length);
  });
  const tk=toks(l);if(!tk.length)return null;
  let ch=0,words=0,firstW=-1,lastC=-1;
  tk.forEach((k,i)=>{k.c=parseChord(k.t);if(k.c){ch++;lastC=i}else if(isSym(k.t)){k.s=1}else{words++;if(firstW<0)firstW=i}});
  if(!ch)return null;
  if(!words)return {tk,note};
  if(firstW>lastC){
    const prev=tk[firstW-1],gap=tk[firstW].col-(prev.col+prev.t.length);
    if(ch>=2||gap>=3){note=(l.slice(tk[firstW].col).trim()+(note?' '+note:''));return {tk:tk.slice(0,firstW),note}}
    return null;
  }
  if(ch>=2&&ch/(ch+words)>=0.65){tk.forEach(k=>{if(!k.c&&!k.s)k.s=1});return {tk,note}}
  return null;
}
const SEC_RE=/^((?:primera|segunda|tercera|cuarta|quinta|primeira|terceira|quarta|1[aª]|2[aª]|3[aª])\s+(?:parte|estrofa)|(?:\d\s*(?:er|era|ra|da|do|ta|to|º|ª|a|o)?\.?\s+)(?:verso|estrofa|coro|parte|vuelta|verse|chorus)|pre[\s-]?estribillo|pr[eé][\s-]?refr[aã]o|refr[aã]o|ponte\b|intro(?:ducci[oó]n)?|verso|verse|estrofa|pre[\s-]?coro|precoro|pre[\s-]?chorus|prechorus|post[\s-]?coro|post[\s-]?chorus|coro|chorus|estribillo|refr[aá]n|refrain|puente|bridge|interludio|interlude|instrumental|inst|solo|final|outro|coda|tag|ending|fin|vamp|turnaround|other|rap|breakdown|riff|hook|cierre|entrada|salida|parte|part|secci[oó]n|section|interl|intr)\b\.?/i;
function upperish(s){const L=s.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g,'');return L.length>1&&L===L.toLocaleUpperCase('es')}
function headerOf(line){
  let s=line.trim();if(!s||s.length>48)return null;
  let br=false,colon=false,tail='';
  let m=s.match(/^\[([^\]]+)\]$/)||s.match(/^\{(?:c|comment|ci|comment_italic|cb|comment_box|cr)\s*:\s*(.+)\}$/i);
  if(m){s=m[1].trim();br=true}
  const cm=s.match(/^([^:]{1,36}):\s*(.*)$/);if(cm){s=cm[1].trim();tail=cm[2].replace(/^[.\s]+$/,'').trim();colon=true}
  s=s.replace(/[.\s]+$/,'').replace(/\.(?=\S)/g,' ');
  if(!s||parseChord(s.split(/\s+/)[0])&&!SEC_RE.test(s))return null;
  const mm=s.match(SEC_RE);
  if(!mm){
    if((br||colon&&!tail)&&s.split(/\s+/).length<=4&&!/[.,;!?]/.test(s))return {name:normH(s),tail,strong:true};
    return null;
  }
  const rest=s.slice(mm[0].length).trim();
  const simple=/^(\d+|[IVX]+|[a-d])?\s*(?:x\s?\d+|\d+\s?x|\(\s*x?\s?\d+\s?x?\s*\))?\s*(\([^)]*\))?$/i.test(rest);
  if(simple||br||colon||(upperish(s)&&s.split(/\s+/).length<=5))return {name:normH(s),tail,strong:simple||br||colon};
  return null;
}
// "[Intro] D G" / "Intro: D G": a label followed by chords on the same line
function inlineLabel(s){const m=String(s).trim().match(/^\[([^\]]{1,30})\]\s*:?\s+(\S.*)$/);if(!m)return null;const h=headerOf('['+m[1]+']');if(!h)return null;const cl=chordLine(m[2]);if(!cl||!cl.tk.some(k=>k.c))return null;return {name:h.name,rest:m[2],cl}}
function normH(s){return s.replace(/\s+/g,' ').replace(/\bx\s+(\d)/gi,'x$1').toLocaleUpperCase('es').replace(/X(\d)/g,'x$1')}

/* ---------- import cleaner: raw pasted text -> canonical ---------- */
const JUNK_STRONG=/(lacuerda|ultimate[- ]?guitar|cifraclub|e-chords|acordes\.?\s*(com|net)|songselect|\bccli\b|©|copyright|all rights reserved|todos los derechos|facebook|twitter|whatsapp|instagram|pinterest|publicidad|cookies)/i;
const JUNK_SOFT=/(\d[\d,.]*\s*(views|saves|visitas|vistas)|difficulty|dificultad|\[a\]\s*\d|^speed\b|^transpose$|official version|professional ug|\[pro\]|imprimir|\bprint\b|compartir|\bshare\b|transport|autoscroll|auto ?scroll|desplazamiento|iniciar sesi|registr|\blog ?in\b|sign ?up|comentario|comment|rating|\bvotos?\b|visitas|\bviews\b|dificultad|difficulty|tutorial|\bv[ií]deo\b|afinaci|tuning|strumming|rasgueo|correcci|\benviar\b|submit|versi[oó]n\s*\d|esta versi|a[ñn]adir a|add to|favorit|playlist|descargar|download|anuncio|advert|privacidad|privacy|t[eé]rminos|\bterms\b|tab by|chords by|acordes de|letra y acordes|acordes y letra|chords for|chords and lyrics|men[uú]|buscar|search|inicio|home|top \d+|\bcapo\b|cejilla|tono original|ver m[aá]s|siguiente|anterior|p[aá]gina)/i;

function clean(raw){
  const rep={dropped:0};
  let text=String(raw||'').replace(/\r\n?/g,'\n').replace(/[   ]/g,' ').replace(/[​﻿]/g,'')
    .replace(/\[\/?(ch|tab)\]/gi,'')
    .replace(/\[([^\]\n]+)\]\((?:https?:)?\/\/[^)\s]*\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/^\s*```.*$/gm,'');
  let lines=text.split('\n').map(l=>{let o='';for(const ch of l){if(ch==='\t'){o+=' '.repeat(8-o.length%8)}else o+=ch}return o.replace(/\s+$/,'')});
  // dotted format (spaces exported as dots)
  const ne=lines.filter(l=>l.trim());
  const dotted=ne.filter(l=>!/ /.test(l.trim())&&(l.match(/\./g)||[]).length>=2).length;
  if(ne.length&&dotted/ne.length>0.3)lines=lines.map(l=>(!/ /.test(l.trim())&&/\./.test(l))?l.replace(/\./g,' ').replace(/\s+$/,''):l);
  const meta={title:'',artist:'',key:'',bpm:'',time:''};
  const out=[];// {k:'h'|'c'|'t'|'b'|'m', s}
  let lat=0;
  for(let i=0;i<lines.length;i++){
    let l=lines[i];const s=l.trim();
    if(!s){out.push({k:'b'});continue}
    let d=s.match(/^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i);
    if(d){const n=d[1].toLowerCase(),v=(d[2]||'').trim();
      if(n==='title'||n==='t')meta.title=v;else if(['subtitle','st','artist','composer'].includes(n))meta.artist=meta.artist||v;
      else if(n==='key')meta.key=v;else if(n==='tempo')meta.bpm=v.replace(/\D/g,'');else if(n==='time')meta.time=v;
      else if(['soc','start_of_chorus'].includes(n))out.push({k:'h',s:v?normH(v):'CORO'});
      else if(['sov','start_of_verse'].includes(n))out.push({k:'h',s:v?normH(v):'VERSO'});
      else if(['sob','start_of_bridge'].includes(n))out.push({k:'h',s:v?normH(v):'PUENTE'});
      else if(['c','comment','ci','comment_italic','cb','comment_box'].includes(n)){const h=headerOf('['+v+']');out.push(h&&SEC_RE.test(v)?{k:'h',s:h.name}:{k:'t',s:'('+v+')'})}
      continue}
    // inline [C] chords
    if(/\[[^\]]+\]/.test(s)&&!/^\[[^\]]+\]$/.test(s)||/^\[[^\]]+\]$/.test(s)&&parseChord(s.slice(1,-1))){
      const parts=s.split(/\[([^\]]+)\]/);let ok=true;for(let j=1;j<parts.length;j+=2)if(!parseChord(parts[j].trim())&&!isSym(parts[j].trim()))ok=false;
      if(ok){let ly='',cl='';
        for(let j=0;j<parts.length;j++){if(j%2===0){ly+=parts[j]}else{const c=parts[j].trim();let pos=ly.length;if(cl.length&&cl.length+1>pos){ly+=' '.repeat(cl.length+1-pos);pos=cl.length+1}cl=cl.padEnd(pos)+c}}
        out.push({k:'c',s:cl});if(ly.trim())out.push({k:'t',s:ly.replace(/\s+$/,'')});continue}
    }
    {const il=inlineLabel(s);if(il){out.push({k:'h',s:il.name});out.push({k:'c',s:il.rest,cl:il.cl});continue}}
    const prevC=out.length&&out[out.length-1].k==='c';
    let h=headerOf(s);if(h&&prevC&&!h.strong)h=null;
    if(h){out.push({k:'h',s:h.name});if(h.tail){const cl=chordLine(h.tail);if(cl)out.push({k:'c',s:h.tail,cl});else out.push({k:'t',s:'('+h.tail+')'})}continue}
    const cl=chordLine(l);
    if(cl){if(cl.tk.some(k=>k.c&&k.c.lat))lat++;out.push({k:'c',s:l,cl});continue}
    let m;
    if((m=s.match(/^(?:tono|tonalidad|tom|key|clave)\s*[:=]?\s*([A-G](?:#|b)?m?)\b/i))){meta.key=meta.key||m[1];continue}
    if((m=s.match(/(?:^|[\s\])])(?:Key|KEY|key|Tono|tono|Tonalidad|tonalidad)\s*:\s*([A-G](?:#|b)?)(m(?!a))?/))){meta.key=meta.key||(m[1]+(m[2]||''));continue}
    if((m=s.match(/^(?:song|title|t[ií]tulo|canci[oó]n|nombre)\s*:\s*(.+)$/i))){meta.title=m[1].trim();continue}
    if((m=s.match(/^(?:artist|artista|int[eé]rprete|autor|grupo|band)\s*:\s*(.+)$/i))){meta.artist=m[1].trim();continue}
    if(/^(?:album|[aá]lbum|author|difficulty|dificultad|speed|tuning|afinaci[oó]n|capo|cejilla|strumming|rasgueo)\s*:/i.test(s)){rep.dropped++;continue}
    if((m=s.match(/^(?:bpm|tempo)\s*[:=]?\s*(\d{2,3})/i))){meta.bpm=m[1];continue}
    if((m=s.match(/^(?:comp[aá]s|time signature|time)\s*[:=]?\s*(\d+\/\d+)/i))){meta.time=m[1];continue}
    out.push({k:'t',s:l});
  }
  // web page junk before the first section label (key selector "Cm C#m Dm…", buttons, counters): no lyrics there -> it is not the song
  {const h0=out.findIndex(o=>o.k==='h');
    if(h0>0){const pre=out.slice(0,h0);const pair=pre.some((o,i)=>o.k==='c'&&pre[i+1]&&pre[i+1].k==='t'&&/[a-záéíóúñ]{3}/i.test(pre[i+1].s)&&!JUNK_SOFT.test(pre[i+1].s));
      const single=pre.filter(o=>o.k==='c'&&o.cl&&o.cl.tk.length===1).length;
      if(!pair||single>=4)for(let i=0;i<h0;i++)if(out[i].k==='c'){out[i]={k:'b'};rep.dropped++}}}
  // body region: first..last musical line
  let first=out.findIndex(o=>o.k==='h'||o.k==='c'),last=-1;
  for(let i=out.length-1;i>=0;i--)if(out[i].k==='h'||out[i].k==='c'){last=i;break}
  if(first<0){first=0;last=out.length-1}
  // tail: keep lyric lines after last chord line until a junk line or a double blank
  let end=last;
  for(let i=last+1,bl=0;i<out.length;i++){const o=out[i];if(o.k==='b'){bl++;if(bl>=2)break;continue}if(JUNK_SOFT.test(o.s)||JUNK_STRONG.test(o.s))break;bl=0;end=i}
  // head: title / artist / meta from lines before first
  const head=out.slice(0,first).filter(o=>o.k==='t').map(o=>o.s.trim());
  {let tt='',ta='';for(const x of head){const m=x.match(/^(.+?)\s+(?:chords|acordes|tab|tabs|letra|lyrics)\s+(?:by|de|por)\s+(.+)$/i);if(m&&!tt&&!JUNK_SOFT.test(m[2])&&!/\d{2,}/.test(m[2])){tt=m[1].trim();ta=m[2].trim()}}
    if(tt){for(const x of head){const p=x.split(/\s+[-–—]\s+/);if(p.length===2&&ta.toLowerCase().startsWith(p[1].trim().toLowerCase().slice(0,6))&&tt.toLowerCase().startsWith(p[0].trim().toLowerCase())&&p[0].trim().length<tt.length){const rest=tt.slice(p[0].trim().length).trim();tt=p[0].trim()+(rest?' ('+rest+')':'');break}}
      if(!meta.title)meta.title=tt;if(!meta.artist)meta.artist=ta}}
  const UGJ=/^(?:[\d.,\s]+|key|chords|lyrics|font size|tr\.?\s*-?\d*|speed|simplify|chords?\s*only|show (?:chords|lyrics)|hide.*|edit|fix|report.*|original key\b.*)$/i;
  for(const s of head){
    if(JUNK_STRONG.test(s)||UGJ.test(s)){rep.dropped++;continue}
    let m=s.match(/^(.+?)\s*\[([^\]]*)\]\s*$/);
    if(m&&/(\d+\s*bpm|\d\/\d|^[A-G][#b]?m?\b)/i.test(m[2])){
      if(!meta.title)meta.title=m[1];
      m[2].split(',').map(x=>x.trim()).forEach(x=>{if(/bpm/i.test(x))meta.bpm=x.replace(/\D/g,'');else if(/^\d+\/\d+$/.test(x))meta.time=x;else if(/^[A-G][#b]?m?$/.test(x))meta.key=meta.key||x});continue}
    if((m=s.match(/^(?:\[[^\]]*\]\s*)?(?:by|por)\s+(.+)$/i))){meta.artist=meta.artist||m[1];continue}
    if((m=s.match(/(\d{2,3})\s*bpm/i))){meta.bpm=meta.bpm||m[1]}
    if(JUNK_SOFT.test(s)||s.length>70){rep.dropped++;continue}
    if(!meta.title){const p=s.split(/\s+[-–—|]\s+/);meta.title=p[0];if(p[1]&&!meta.artist)meta.artist=p[1];continue}
    if(!meta.artist&&s.length<=50&&!/[.!?]$/.test(s)){meta.artist=s;continue}
    rep.dropped++;
  }
  meta.title=meta.title.replace(/\s+(chords|tab|tabs|acordes|letra|ukulele chords|bass tab)(\s+(by|de|por)\s+.*)?\s*$/i,'').replace(/^(acordes|letra|chords)\s+(de|of)\s+/i,'').replace(/\s*\((acordes|chords)[^)]*\)\s*$/i,'').trim();
  if(!meta.artist){const g=splitGlued(meta.title);if(g){meta.title=g[0];meta.artist=g[1]}}
  // build canonical body
  const body=[];let blank=false;
  for(let i=first;i<=end&&i<out.length;i++){
    const o=out[i];
    if(o.k==='b'){if(body.length)blank=true;continue}
    if(o.k==='t'&&JUNK_STRONG.test(o.s)){rep.dropped++;continue}
    if(o.k==='h'){if(body.length)body.push('');body.push(o.s);blank=false;continue}
    if(blank){const pk=body[body.length-1];if(pk!==undefined&&pk!==''&&!headerOf(pk))body.push('');blank=false}
    if(o.k==='c'){body.push(respell(o.s,o.cl));continue}
    body.push(o.s.replace(/\s+$/,''));
  }
  rep.dropped+=Math.max(0,out.length-1-end)>0?out.slice(end+1).filter(o=>o.k!=='b').length:0;
  rep.latin=lat>0;
  const b=body.join('\n').replace(/^\n+|\n+$/g,'');
  const song=parseSong(b);
  if(!meta.key)meta.key=detectKey(song);
  rep.sections=song.secs.filter(s=>s.name).length;rep.chords=song.secs.reduce((a,s)=>a+s.sig.length,0);
  return {meta,body:b,report:rep};
}
// rewrite chord line in American notation, keeping columns
function respell(line,cl){
  cl=cl||chordLine(line);if(!cl)return line;
  const ct=k=>k.c?k.c.pre+chordStr(k.c)+k.c.post:k.t;
  if(cl.bars){const lead=(line.match(/^\s*/)||[''])[0];return lead+'| '+cl.bars.map(b=>b.map(ct).join(' ')).join(' | ')+' |'+(cl.note?'   '+cl.note:'')}
  let o='';
  for(const k of cl.tk){const t=k.c?k.c.pre+chordStr(k.c)+k.c.post:k.t;const pos=Math.max(k.col,o.length?o.length+1:0);o=o.padEnd(pos)+t}
  if(cl.note)o+=(o?'   ':'')+cl.note;
  return o;
}

/* ---------- canonical body -> song model ---------- */
// "G El es el León": a chord glued to the start of a lyric line goes up to the chord line
function liftLead(L){const o=[];for(let i=0;i<L.length;i++){const l=L[i];const m=l.match(/^(\s*)(\S+)(\s+)(\S.*)$/);
    if(m&&m[2]!=='A'&&parseChord(m[2])&&!chordLine(l)&&!headerOf(l.trim())&&annLine(l.trim())===null&&/[a-záéíóúñ]{2}/i.test(m[4])&&!parseChord((m[4].split(/\s+/)[0])||'')){
      const col=m[1].length,lyr=m[1]+' '.repeat(m[2].length+m[3].length)+m[4];const p=o[o.length-1];
      if(p!==undefined&&p.trim()&&chordLine(p)&&!headerOf(p.trim())&&!/\S/.test(p.slice(col,col+m[2].length+1))){const q=p.padEnd(col+m[2].length);o[o.length-1]=q.slice(0,col)+m[2]+q.slice(col+m[2].length);o.push(lyr);continue}
      if(!(p!==undefined&&p.trim()&&chordLine(p))){o.push(' '.repeat(col)+m[2]);o.push(lyr);continue}}
    o.push(l)}return o}
function parseSong(body){
  const L=liftLead(String(body||'').split('\n'));const secs=[];let cur=null;
  // "//" around lyric lines = repeat; chords + "(para ir al coro)" after the lyrics = turnaround at the end of the line
  const openAt=new Set(),closeAt=new Map(),tailAt=new Map();
  for(let i=0;i<L.length;i++){const s=L[i].trim();if(!s||headerOf(s))continue;
    const prevC=i>0&&chordLine(L[i-1])&&!headerOf(L[i-1].trim());
    if(/^\/\//.test(s)&&!chordLine(L[i])&&(prevC||/\/\/\s*(\S.*)?$/.test(s.slice(2)))){L[i]=L[i].replace('//','  ');openAt.add(i)}
    if(!chordLine(L[i])&&annLine(L[i].trim())===null){const m=L[i].match(/^(.*\S)\s*\/\/(.*)$/);if(m&&/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(m[1])){const nr=normRep(m[2]);L[i]=m[1]+(nr.n?(nr.rest?'  '+nr.rest:''):(m[2]?' '+m[2]:''));closeAt.set(i,nr.n||2)}
      const tk=toks(dashRuns(L[i]));let j=tk.length,note='';
      if(j&&/\)$/.test(tk[j-1].t)){let k=j-1;while(k>0&&!tk[k].t.startsWith('('))k--;if(tk[k].t.startsWith('(')){note=tk.slice(k,j).map(x=>x.t).join(' ').replace(/^\(|\)$/g,'');j=k}}
      let k=j;while(k>0&&parseChord(tk[k-1].t))k--;
      if(k>0&&k<j){const raw=L[i].slice(tk[k].col);const gap=tk[k].col-(tk[k-1].col+tk[k-1].t.length);
        if(/[^-\s]-[^-\s]/.test(L[i].slice(tk[k].col,tk[j-1].col+tk[j-1].t.length))||gap>=2||note){tailAt.set(i,{ch:tk.slice(k,j).map(x=>x.t),note});L[i]=L[i].slice(0,tk[k].col).replace(/\s+$/,'')}}}}
  const start=(name)=>{cur={name,items:[],note:'',reps:1};
    if(name){let n=name;const pm=n.match(/\s*(\([^)]*\))\s*$/);if(pm&&!/^\(\s*x?\s?\d+\s?x?\s*\)$/i.test(pm[1])){cur.note=pm[1].slice(1,-1);n=n.slice(0,pm.index)}
      const rm=n.match(/\s*(?:\(?\s*x\s?(\d+)\s*\)?|\(?(\d+)\s?x\)?|\[\s*x\s?(\d+)\s*\]|\(?\s*(bis|repetir|repeat)\s*\)?)\s*$/i);if(rm&&rm.index>0){cur.reps=rm[4]?2:+(rm[1]||rm[2]||rm[3]);n=n.slice(0,rm.index)}cur.name=n.trim()}
    secs.push(cur)};
  for(let i=0;i<L.length;i++){
    const l=L[i].replace(/\s+$/,''),s=l.trim();
    if(!s){if(cur&&cur.items.length)cur.items.push({k:'gap'});continue}
    const an=annLine(s);if(an!==null){if(!cur)start('');cur.items.push({k:'nt',t:an});continue}
    const ml=melLine(s);if(ml!==null){if(!cur)start('');cur.items.push({k:'mel',t:ml});continue}
    const prevC=i>0&&chordLine(L[i-1])&&!headerOf(L[i-1]);
    {const il=inlineLabel(s);if(il){start(il.name);cur.items.push({k:'ch',cl:il.cl});continue}}
    let h=headerOf(s);if(h&&prevC&&!h.strong)h=null;
    if(h){start(h.name);if(h.tail){const cl=chordLine(h.tail);cur.items.push(cl?{k:'ch',cl}:{k:'tx',t:'('+h.tail+')'})}continue}
    if(!cur)start('');
    const cl=chordLine(l);
    if(cl){const nx=L[i+1];
      if(nx!==undefined&&nx.trim()&&!chordLine(nx)&&!headerOf(nx.trim())&&annLine(nx.trim())===null&&melLine(nx)===null){splitPhrases({k:'pair',cl,t:nx.replace(/\s+$/,'')}).forEach(x=>{x.ln=i+1;cur.items.push(x)});i++}
      else cur.items.push({k:'ch',cl});continue}
    if(/^[xX]$/.test(s))continue;
    splitPhrases({k:'tx',t:l.replace(/\s+$/,'')}).forEach(x=>{x.t=x.t.trim();x.ln=i;cur.items.push(x)});
  }
  let rgN=0;for(const s of secs){let open=-1;const lyr=s.items.filter(it=>it.k==='pair'||it.k==='tx');const rgs=[];
    s.items=s.items.map(it=>{if(it.ln==null)return it;let o=it;
      const tl=tailAt.get(it.ln);if(tl&&(o.k==='pair'||o.k==='tx')){const t=o.t.replace(/\s+$/,'');const base=o.k==='pair'?o.cl.tk.slice():[];let col=t.length+2;const last=base[base.length-1];if(last)col=Math.max(col,last.col+last.t.length+1);
        tl.ch.forEach(x=>{base.push({t:x,col,c:parseChord(x)});col+=x.length+1});
        o={k:'pair',t,ln:o.ln,cl:{tk:base,note:[o.cl&&o.cl.note,tl.note].filter(Boolean).join(' · ')}}}
      if(openAt.has(it.ln))open=lyr.indexOf(it);
      if(closeAt.has(it.ln)&&open>=0){const idx=lyr.indexOf(it);
        const rn=closeAt.get(it.ln);if(open===0&&idx===lyr.length-1)s.reps*=rn;
        else{const cnt=idx-open+1;const nt='x'+rn+(cnt>1?' ('+(cnt===2?'las 2 líneas':'las '+cnt+' líneas')+')':'');if(cnt>1)rgs.push({a:lyr[open].ln,b:it.ln,id:++rgN});
          if(o.k==='pair')o=Object.assign({},o,{cl:Object.assign({},o.cl,{note:[nt,o.cl.note].filter(Boolean).join(' · ')})});else o=Object.assign({},o,{note:nt})}
        open=-1}
      return o});
    for(const g of rgs){const m=s.items.filter(x=>x.ln!=null&&x.ln>=g.a&&x.ln<=g.b);m.forEach((x,j)=>{x.rg=g.id;if(j===m.length-1)x.rgEnd=true})}}
  // trailing repeat marks in lyrics ("(repeat)", "x2", "bis") become a repeat badge
  const RPT=/\s*(\(\s*(?:x\s?\d+|\d+\s?x|bis|repeat|rep\.?|repetir|repite)\s*\)|(?:^|\s)(?:x\s?\d+|\d+x|bis))\s*$/i;
  for(const s of secs){const its=[];for(const it of s.items){
      if((it.k==='tx'||it.k==='pair')&&RPT.test(it.t||'')){const m=(it.t||'').match(RPT);const t=it.t.slice(0,m.index).replace(/\s+$/,'');const nr=normRep(m[1]);const tag=repNote(nr.n||2,'');
        if(!t.trim()){const p=[...its].reverse().find(x=>x.k==='pair'||x.k==='tx'||x.k==='ch');
          if(p&&p.cl){const a=normRep(p.cl.note);p.cl=Object.assign({},p.cl,{note:repNote(a.n?a.n:(nr.n||2),a.rest)})}else if(p)p.note=tag;continue}
        if(it.k==='pair'){const a=normRep(it.cl.note);its.push(Object.assign({},it,{t,cl:Object.assign({},it.cl,{note:repNote(a.n||nr.n||2,a.rest)})}));continue}
        its.push(Object.assign({},it,{t,note:tag}));continue}
      its.push(it)}s.items=its}
  // "x4" at the end of the last line of a stanza repeats the whole stanza: show it as a bracket so it is clear what repeats
  for(const s of secs){const isL=x=>x.k==='pair'||x.k==='tx';const rn=x=>normRep([x.cl&&x.cl.note,x.note].filter(Boolean).join(' '));
    const st=[];let c=[];for(const it of s.items){if(it.k==='gap'){if(c.length)st.push(c);c=[];continue}c.push(it)}if(c.length)st.push(c);
    const lyrAll=s.items.filter(isL);
    for(const g of st){const ly=g.filter(isL);if(ly.length<2||ly.some(x=>x.rg))continue;const last=ly[ly.length-1];const r=rn(last);if(r.n<2||r.rest)continue;
      if(ly.slice(0,-1).some(x=>rn(x).n))continue;
      const clear=x=>{if(x.cl&&normRep(x.cl.note).n)x.cl=Object.assign({},x.cl,{note:normRep(x.cl.note).rest});if(x.note&&normRep(x.note).n)x.note=normRep(x.note).rest};
      if(ly.length===lyrAll.length){s.reps*=r.n;clear(last);continue}
      const id=++rgN;const k=ly.length;g.forEach(x=>{if(isL(x)||x.k==='ch'){x.rg=id}});clear(last);last.rgEnd=true;
      const nt='x'+r.n+' ('+(k===2?'las 2 líneas':'las '+k+' líneas')+')';if(last.k==='pair')last.cl=Object.assign({},last.cl,{note:[nt,last.cl.note].filter(Boolean).join(' · ')});else last.note=[nt,last.note].filter(Boolean).join(' · ')}}
  // a lone short chord line right after a lyric line is played at the end of that line: join it there
  for(const s of secs){const its=[];for(const it of s.items){const p=its[its.length-1];
      if(it.k==='ch'&&!it.cl.bars&&!it.cl.note&&p&&p.k==='pair'&&!p.cl.note){const ch=it.cl.tk.filter(k=>k.c);
        if(ch.length&&ch.length<=2&&ch.length===it.cl.tk.length){const t=p.t.replace(/\s+$/,'');let col=t.length+2;const last=p.cl.tk[p.cl.tk.length-1];if(last)col=Math.max(col,last.col+last.t.length+1);
          const tk=p.cl.tk.slice();ch.forEach(k=>{tk.push(Object.assign({},k,{col}));col+=k.t.length+1});its[its.length-1]=Object.assign({},p,{t,cl:Object.assign({},p.cl,{tk})});continue}}
      its.push(it)}s.items=its}
  const sigOf=it=>(it.cl.bars?'B':'')+it.cl.tk.map(k=>k.t).join(' ')+'#'+normRep(it.cl.note).rest;
  for(const s of secs){const its=[];for(const it of s.items){const p=its[its.length-1];
      if(it.k==='ch'&&p&&p.k==='ch'&&sigOf(p)===sigOf(it)){const a=normRep(p.cl.note),b=normRep(it.cl.note);p.cl=Object.assign({},p.cl,{note:repNote((a.n||1)+(b.n||1),a.rest)});continue}
      its.push(it)}s.items=its;
    while(s.items.length&&s.items[s.items.length-1].k==='gap')s.items.pop();finSec(s)}
  return {secs:secs.filter(s=>s.name||s.items.length)};
}
function annLine(s){const m=s.match(/^(?:\/\/|>|!|✎|nota\s*:|note\s*:)\s*(.*)$/i);return m?m[1]:null}
const MEL_WORDS=/^(a|be|bed|bad|cab|dab|dad|deaf|face|faced|fade|faded|added|bead|beef|feed|fee|dead|deed|cafe|ace|age|aged|bag|beg|egg|ebb|gab|gag|cage|bade|decade|deface|accede|acceded)$/;
function melLine(s){let t=s.trim(),ex=false;const p=t.match(/^(?:♪|♫|mel(?:od[ií]a)?\s*:|melody\s*:)\s*/i);if(p){t=t.slice(p[0].length).trim();ex=true}
  if(!t)return null;
  if(!(ex?/^[A-Ga-g#♯♭'’,.\-|()\s\d\/x:~_]+$/:/^[a-g#♯♭'’,.\-|()\s\d\/x:~_]+$/).test(t))return null;
  const n=(t.match(/[a-gA-G]/g)||[]).length;if(n<(ex?1:4))return null;
  if(!ex&&t.split(/[\s\-|.,]+/).filter(Boolean).some(w=>MEL_WORDS.test(w)))return null;
  return t}
function trMel(t,n,flat){if(!n)return t;return t.replace(/([a-gA-G])([#♯♭]?)/g,(m,l,a)=>{const i=idx(l.toUpperCase()+(a==='♭'?'b':a==='♯'?'#':a));const nm=nameNote(i+n,flat);const o=nm[0]+(nm[1]==='#'?'#':nm[1]==='b'?'♭':'');return l===l.toLowerCase()?o.toLowerCase():o})}
function finSec(s){
  s.sig=[];s.items.forEach(it=>{if(it.cl)it.cl.tk.forEach(k=>{if(k.c)s.sig.push(chordStr(k.c))})});
  s.txt=s.items.map(it=>it.t||'').join(' ').toLowerCase().normalize('NFD').replace(/[^a-z0-9ñ]+/g,' ').trim();
  s.base=(s.name.match(SEC_RE)||[''])[0].toLowerCase().replace(/[\s-]/g,'');return s}
// split "phrase one     phrase two" (two lyric lines written on one row) into separate lines
function splitPhrases(it){
  const t=it.t||'';const cuts=[];const re=/\S(\s{3,})(?=\S)/g;let m;
  while((m=re.exec(t)))cuts.push({gs:m.index+1,ce:m.index+1+m[1].length});
  if(!cuts.length)return [it];
  const b=[{gs:0,ce:0}].concat(cuts);const parts=[];
  for(let i=0;i<b.length;i++){const st=b[i].ce,en=i+1<b.length?b[i+1].gs:t.length;parts.push({st,en,txt:t.slice(st,en)})}
  if(parts.some(p=>p.txt.trim().length<8))return [it];
  return parts.map((p,i)=>{const o={k:it.k,t:p.txt};
    if(it.cl){const lo=i?b[i].gs:-1,hi=i+1<b.length?b[i+1].gs:Infinity;
      const tk=it.cl.tk.filter(k=>k.col>=lo&&k.col<hi).map(k=>Object.assign({},k,{col:Math.max(0,k.col-p.st)}));
      o.cl={tk,note:i===parts.length-1?it.cl.note:''};if(!tk.length){o.k='tx';delete o.cl;o.t=p.txt.trim()}}
    return o});
}
// collapse a section whose lines repeat (same lyrics every p lines) into runs with "xN"
// inside one section: the same lines sung again right after -> written once with xN; if the chords change, the repeat shows chords only
function foldRepeats(s){
  const its=s.items;const ix=[];its.forEach((it,i)=>{if(it.k!=='gap')ix.push(i)});const n=ix.length;if(n<2)return s;
  const lk=i=>i.k==='ch'?'CH:'+i.cl.tk.map(k=>k.t).join(' '):(i.t||'').toLowerCase().trim().replace(/^(and|so|but|oh|y|e|pero|oh)\s+/,'').normalize('NFD').replace(/[^a-z0-9ñ]+/g,'');
  const ck=i=>i.cl?i.cl.tk.filter(k=>k.c).map(k=>chordStr(k.c)).join(' '):'';
  const lyr=i=>i.k==='pair'||i.k==='tx';
  const out=[];let j=0,changed=false;
  while(j<n){let best=null;
    for(let p=1;j+2*p<=n;p++){const blk=ix.slice(j,j+p).map(k=>its[k]);if(!blk.some(lyr)||!blk.every(x=>lyr(x)||x.k==='ch'))continue;
      const key=blk.map(lk).join('|');let r=1;while(j+(r+1)*p<=n&&ix.slice(j+r*p,j+(r+1)*p).map(k=>lk(its[k])).join('|')===key)r++;
      if(r>=2&&(!best||p*r>best.p*best.r))best={p,r}}
    if(!best){out.push(its[ix[j]]);if(j+1<n&&ix[j+1]>ix[j]+1)out.push({k:'gap'});j++;continue}
    changed=true;const {p,r}=best;const copies=[];for(let c=0;c<r;c++)copies.push(ix.slice(j+c*p,j+(c+1)*p).map(k=>its[k]));
    const runs=[];for(const cp of copies){const key=cp.map(ck).join('#'),last=runs[runs.length-1];if(last&&last.key===key)last.n++;else runs.push({key,items:cp,n:1})}
    runs.forEach((rn,q)=>{let items=rn.items;
      if(q>0){const tk=[];items.filter(x=>x.cl&&!x.cl.bars).forEach(x=>{const cs=x.cl.tk.filter(k=>k.c);if(!cs.length)return;if(tk.length)tk.push({t:'|',c:null});tk.push(...cs)});
        let col=0;tk.forEach(k=>{k.col=col;col+=k.t.length+2});items=tk.length?[{k:'ch',cl:{tk:tk.map(k=>Object.assign({},k)),note:''}}]:[]}
      items=items.map(x=>Object.assign({},x));
      const last=items[items.length-1];
      if(last){const extra=[q>0&&p>1?'misma letra':''].filter(Boolean).join(' ');
        if(rn.n>1||extra){if(last.cl){const a=normRep(last.cl.note);last.cl=Object.assign({},last.cl,{note:repNote((a.n||1)*rn.n,[a.rest,extra].filter(Boolean).join(' '))})}else last.note=repNote(rn.n,extra)}}
      out.push(...items)});
    j+=p*r;if(j<n&&ix[j]>ix[j-1]+1)out.push({k:'gap'})}
  if(!changed)return s;
  return finSec(Object.assign({},s,{items:out}))}
// condensed modes: consecutive chord-only lines go on one line
function mergeCh(s){const out=[];let ch=false;
  for(let i=0;i<s.items.length;i++){const it=s.items[i],p=out[out.length-1];
    if(it.k==='ch'&&!it.cl.bars&&p&&p.k==='ch'&&!p.cl.bars&&!p.cl.note&&ch){const tk=p.cl.tk.slice();let col=0;const l=tk[tk.length-1];if(l)col=l.col+l.t.length+2;
      it.cl.tk.forEach(k=>{tk.push(Object.assign({},k,{col}));col+=k.t.length+2});out[out.length-1]=Object.assign({},p,{cl:Object.assign({},p.cl,{tk,note:it.cl.note||''})});continue}
    if(it.k==='gap'&&p&&p.k==='ch'&&ch&&s.items[i+1]&&s.items[i+1].k==='ch'&&!s.items[i+1].cl.bars&&!p.cl.note)continue;
    ch=it.k==='ch';out.push(it)}
  return out.length===s.items.length?s:finSec(Object.assign({},s,{items:out}))}
function splitRepeats(s){
  const its=s.items.filter(i=>i.k!=='gap'),n=its.length;if(n<2)return [s];
  const lk=i=>i.k==='ch'?'CH:'+i.cl.tk.map(k=>k.t).join(' '):(i.t||'').toLowerCase().replace(/[^a-z0-9ñáéíóúü]+/g,' ').trim();
  const ck=i=>i.cl?i.cl.tk.filter(k=>k.c).map(k=>chordStr(k.c)).join(' '):'';
  for(let p=1;p<=n/2;p++){if(n%p)continue;let ok=true;for(let i=p;i<n;i++)if(lk(its[i])!==lk(its[i-p])){ok=false;break}if(!ok)continue;
    const runs=[];for(let i=0;i<n;i+=p){const r=its.slice(i,i+p),key=r.map(ck).join('#'),last=runs[runs.length-1];if(last&&last.key===key)last.count++;else runs.push({key,items:r,count:1})}
    if(runs.length===n/p&&runs.length>1&&p*runs.length===n&&runs.every(r=>r.count===1))return [s];
    return runs.map((r,j)=>finSec({name:s.name,items:r.items,reps:s.reps*r.count,note:[s.note,j?'otros acordes':''].filter(Boolean).join(' · ')}));}
  return [s];
}
// attach a second-language version: line by line when the lyric lines match, else whole section below
const CANON=[[/^(verso|verse|estrofa|(?:primera|segunda|tercera|cuarta|quinta|primeira|terceira|quarta|1[aª]|2[aª]|3[aª])\s+(?:parte|estrofa)|parte\b|\d\s*\S*\s+(?:verso|estrofa|verse))/,'v'],[/^(pre[\s-]?coro|precoro|pre[\s-]?chorus|prechorus|pre[\s-]?estribillo|pr[eé][\s-]?refr)/,'p'],[/^(coro|chorus|estribillo|refr[aáã]n|refr[aã]o|refrain|hook)/,'c'],[/^(puente|bridge|ponte)/,'b'],[/^(intro|introducci[oó]n|entrada)/,'i'],[/^(final|outro|coda|ending|fin|cierre|salida|tag)/,'o']];
function canon(s){const n=(s.name||'').toLowerCase().trim();for(const [re,k] of CANON)if(re.test(n))return k;return s.base||n}
// a list without the groups of lines that are sung again right after (same words): only the first time stays
function keepFirst(arr,f){const k=arr.map(x=>String(f(x)||'').toLowerCase().normalize('NFD').replace(/[^a-z0-9ñ]+/g,''));const out=[];let j=0;
  while(j<arr.length){let best=0,bp=0;for(let p=1;j+2*p<=arr.length;p++){let r=1;while(j+(r+1)*p<=arr.length&&k.slice(j+r*p,j+(r+1)*p).join('|')===k.slice(j,j+p).join('|'))r++;if(r>1&&p*r>best){best=p*r;bp=p}}
    if(best){out.push(...arr.slice(j,j+bp));j+=best}else{out.push(arr[j]);j++}}
  return out}
function pairSong(a,b,label,braw){
  const lyr=s=>s.items.filter(it=>(it.k==='pair'||it.k==='tx')&&(it.t||'').trim());
  const as=a.secs.filter(s=>lyr(s).length),bs=b.secs.filter(s=>lyr(s).length);const used=new Map();
  const sameShape=as.length===bs.length&&as.every((s,i)=>canon(s)===canon(bs[i]));
  // always line under line: sections matched by type (verse, chorus, bridge…), lines spread evenly when the counts differ
  as.forEach((s,i)=>{let t=null;
    if(sameShape)t=bs[i];
    else{const c=canon(s),occ=as.slice(0,i).filter(x=>canon(x)===c).length,cs=bs.filter(x=>canon(x)===c);t=cs[occ]||cs[cs.length-1]||null;
      if(!t&&as.length===bs.length)t=bs[i]}
    if(!t)return;used.set(t,s);
    const byLn=(arr,lc)=>{const g=[];for(const it of arr){const l=g[g.length-1],t=it.t.trim();if(l&&(it.ln!=null&&l.ln===it.ln||lc&&/^[a-zñáéíóú]/.test(t)&&!/[.!?;:]$/.test(l.t)))l.t+=' '+t;else g.push({ln:it.ln,t,it})}return g};
    const la=keepFirst(byLn(lyr(s)),x=>x.t).map(x=>x.it),lb=keepFirst(byLn(lyr(t),true),x=>x.t).map(x=>x.t);const na=la.length,nb=lb.length;
    if(nb<=na)lb.forEach((x,k)=>{const it=la[Math.floor(k*na/nb)];it.t2=it.t2?it.t2+' / '+x:x});
    else la.forEach((it,j)=>{const x=lb.slice(Math.floor(j*nb/na),Math.floor((j+1)*nb/na));if(x.length)it.t2=x.join(' / ')})});
  // sections that only the second version has are kept, with their own chords, after the section they follow
  const seen=new Set([...used.keys()].map(t=>t.txt));
  let after=-1;const ins=[];
  for(const t of b.secs){if(used.has(t)){after=a.secs.indexOf(used.get(t));continue}
    if(!t.items.length||!lyr(t).length||seen.has(t.txt))continue;seen.add(t.txt);
    const x=finSec({name:t.name,reps:t.reps,items:t.items,note:[t.note,'solo en '+(label||'la otra versión')].filter(Boolean).join(' · '),only2:true});ins.push({after,x})}
  for(let i=ins.length-1;i>=0;i--){const {after,x}=ins[i];a.secs.splice(after<0?a.secs.length:after+1,0,x)}
  return a;
}
// rebuild a second-language body using the primary version's chords.
// guide = the other language, with its own chords as position guide, or lyrics only.
function chordText(tk){let o='';for(const k of tk){let col=Math.max(k.col,o.length?o.length+1:0);o=o.padEnd(col,' ')+k.t}return o}
function wordStarts(t){const a=[];for(let i=0;i<t.length;i++)if(t[i]!==' '&&(i===0||t[i-1]===' '))a.push(i);return a.length?a:[0]}
function placeApprox(p,g){// p: primary pair item, g: guide lyric text
  const L=Math.max(1,(p.t||'').replace(/\s+$/,'').length),ws=wordStarts(g),out=[];let min=0;
  for(const k of p.cl.tk){let tg=Math.round(k.col/L*g.length);let best=ws.reduce((b,w)=>Math.abs(w-tg)<Math.abs(b-tg)?w:b,ws[0]);
    if(best<min){const nx=ws.find(w=>w>=min);best=nx==null?min:nx}out.push({t:k.t,col:best});min=best+k.t.length+1}
  return out}
function adoptChords(primary,guide){
  const P=parseSong(primary),G=parseSong(guide),issues=[];
  const chordIts=s=>s.items.filter(it=>it.cl&&it.cl.tk.some(k=>k.c));
  const lyrIts=s=>s.items.filter(it=>(it.k==='pair'||it.k==='tx')&&(it.t||'').trim());
  const ps=P.secs.filter(s=>s.items.length),gs=G.secs.filter(s=>s.items.length);
  const match=new Map();
  if(ps.length===gs.length)ps.forEach((s,i)=>match.set(gs[i],s));
  else{const occ={};gs.forEach(g=>{const c=canon(g);occ[c]=(occ[c]||0);const cand=ps.filter(x=>canon(x)===c)[occ[c]++];if(cand)match.set(g,cand)})}
  const used=new Set(match.values());
  const out=[];const head=s=>{if(s.name)out.push(s.name+(s.reps>1?' x'+s.reps:'')+(s.note?' ('+s.note+')':''))};
  const emitPrimary=s=>{head(s);for(const it of s.items)emit(it,null);out.push('')};
  const emit=(it,tk)=>{const cl=tk?{tk,note:it.cl?it.cl.note:''}:it.cl;
    if(it.k==='gap')out.push('');else if(it.k==='nt')out.push('// '+it.t);else if(it.k==='mel')out.push('♪ '+it.t);
    else if(it.k==='ch')out.push(chordText(cl.tk)+(cl.note?'   '+cl.note:''));
    else if(it.k==='pair'){out.push(chordText(cl.tk)+(cl.note?'   '+cl.note:''));out.push(it.t)}
    else out.push(it.t)};
  let pi=0;
  for(const g of G.secs){
    const p=match.get(g);
    // primary chord-only sections missing in the guide (intro, instrumental) go in their place
    if(p){const at=P.secs.indexOf(p);for(;pi<at;pi++){const x=P.secs[pi];if(x.items.length&&!used.has(x)&&!lyrIts(x).length)emitPrimary(x)}pi=at+1}
    head(g);
    if(!p){for(const it of g.items)emit(it,null);out.push('');continue}
    const pc=chordIts(p),gc=chordIts(g);
    if(!gc.length&&pc.length){// lyrics only: place approximately
      const pl=p.items.filter(it=>it.k==='pair'||(it.k==='tx'&&(it.t||'').trim())),gl=lyrIts(g),pch=p.items.filter(it=>it.k==='ch');
      if(pch.length&&!p.items.some(it=>it.k==='pair'))pch.forEach(it=>emit(it,null));
      let li=0;
      for(const it of g.items){
        if((it.k==='tx')&&(it.t||'').trim()){const j=gl.length===pl.length?li:Math.min(pl.length-1,Math.round(li*pl.length/Math.max(1,gl.length)));const src=pl[j];li++;
          if(src&&src.k==='pair'){const tk=placeApprox(src,it.t);out.push(chordText(tk)+(src.cl.note?'   '+src.cl.note:''));out.push(it.t);issues.push({sec:g.name,line:li,kind:'approx',text:it.t});continue}}
        emit(it,null)}
      out.push('');continue}
    const seq=(arr)=>arr.flatMap(it=>it.cl.tk.filter(k=>k.c));
    const sameLines=pc.length===gc.length,ptot=seq(pc),gtot=seq(gc);let flat=0;
    let li=0;
    for(const it of g.items){
      if(!(it.cl&&it.cl.tk.some(k=>k.c))){emit(it,null);continue}
      li++;const gk=it.cl.tk.filter(k=>k.c);
      let src=null;
      if(sameLines&&pc[li-1].cl.tk.filter(k=>k.c).length===gk.length)src=pc[li-1].cl.tk.filter(k=>k.c);
      else if(!sameLines&&ptot.length===gtot.length)src=ptot.slice(flat,flat+gk.length);
      flat+=gk.length;
      if(src){let j=0;const tk=it.cl.tk.map(k=>k.c?{t:src[j++].t,col:k.col}:k);emit(it,tk)}
      else{emit(it,null);issues.push({sec:g.name,line:li,kind:'count',text:(it.t||chordText(it.cl.tk)).trim()})}
    }
    out.push('');
  }
  for(;pi<P.secs.length;pi++){const x=P.secs[pi];if(x.items.length&&!used.has(x)&&!lyrIts(x).length)emitPrimary(x)}
  while(out.length&&!out[out.length-1].trim())out.pop();
  return {body:out.join('\n'),issues};
}
// semitones to add to `guide` so its chords match `primary` best (multiset overlap of root+quality)
function keyShift(primary,guide){
  const bag=(b,n)=>{const m={};allChords(parseSong(b)).forEach(c=>{const k=((idx(c.root)+n)%12+12)%12+(isMinor(c)?'m':'');m[k]=(m[k]||0)+1});return m};
  const P=bag(primary,0);let best=0,bs=-1;
  for(let n=0;n<12;n++){const G=bag(guide,n);let sc=0;for(const k in G)sc+=Math.min(G[k],P[k]||0);if(sc>bs||(sc===bs&&Math.abs(((n+5)%12)-5)<Math.abs(((best+5)%12)-5))){bs=sc;best=n}}
  return ((best+5)%12+12)%12-5}
// rewrite a body with its chords moved n semitones, keeping each chord at its column
function transposeBody(body,n,flat){if(!n)return body;
  return String(body).split('\n').map(l=>{if(headerOf(l.trim())||annLine(l.trim())!==null)return l;if(melLine(l)!==null)return l.replace(/^(\s*(?:♪|♫|mel(?:od[ií]a)?\s*:|melody\s*:)?\s*)(.*)$/i,(m,a,b)=>a+trMel(b,n,flat));
    const cl=chordLine(l);if(!cl)return l;
    const tr=k=>k.c?k.c.pre+trChord(k.c,n,flat?'b':'#',flat)+k.c.post:k.t;
    if(cl.bars){const lead=(l.match(/^\s*/)||[''])[0];return lead+'| '+cl.bars.map(b=>b.map(tr).join(' ')).join(' | ')+' |'+(cl.note?'   '+cl.note:'')}
    let o='';for(const k of cl.tk){const pos=Math.max(k.col,o.length?o.length+1:0);o=o.padEnd(pos)+tr(k)}if(cl.note)o+='   '+cl.note;return o}).join('\n')}
function guessLang(body){const w=String(body).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[a-zñ']+/g)||[];
  const es=new Set('que el la de tu mi yo es en por senor dios los las con mas eres se te me un una del al cuando como pues mi'.split(' ')),en=new Set('the you and my i is your lord god are will of to in me be for we all who'.split(' '));
  let a=0,b=0;w.forEach(x=>{if(es.has(x))a++;if(en.has(x))b++});return b>a*1.2?'EN':a>b*1.2?'ES':''}
function allChords(song){const a=[];song.secs.forEach(s=>s.items.forEach(it=>it.cl&&it.cl.tk.forEach(k=>k.c&&a.push(k.c))));return a}
function detectKey(song){
  const cs=allChords(song);if(!cs.length)return '';
  const maj=[[0,0],[2,1],[4,1],[5,0],[7,0],[9,1]];let best=null;
  for(let k=0;k<12;k++)for(const minor of [false,true]){
    const t=minor?(k+3)%12:k;let sc=0;
    cs.forEach(c=>{const r=(idx(c.root)-t+12)%12,mi=isMinor(c);if(maj.some(([d,m])=>d===r&&!!m===mi))sc+=1});
    const f=cs[0],l=cs[cs.length-1],tonic=c=>idx(c.root)===k&&isMinor(c)===minor;
    if(tonic(f))sc+=2.5;if(tonic(l))sc+=2;if(minor)sc-=0.6;
    if(!best||sc>best.sc)best={sc,k,minor};
  }
  const spelled=cs.find(c=>idx(c.root)===best.k);
  const nm=spelled?spelled.root:keyName(best.k,false).replace('m','');
  return nm+(best.minor?'m':'');
}

/* ---------- simplification into display blocks ---------- */
function buildBlocks(song,mode){
  const full=[],blocks=[];
  const findName=(name)=>{for(let i=full.length-1;i>=0;i--)if(full[i].name===name)return full[i];
    const b=(name.match(SEC_RE)||[''])[0].toLowerCase().replace(/[\s-]/g,'');
    if(b)for(let i=full.length-1;i>=0;i--)if(full[i].base===b)return full[i];return null};
  for(const s of (mode==='full'?song.secs:song.secs.flatMap(splitRepeats).map(foldRepeats).map(mergeCh))){
    let target=null,endNote='';
    if(!s.items.length){target=findName(s.name);
      if(!target){blocks.push({name:s.name,reps:s.reps,note:s.note,items:[],ref:true});continue}
      // instrumental parts always show their chords
      if(chordOnly(target)){const tg=target.alias||target;blocks.push({name:s.name,reps:s.reps,note:s.note,items:tg.items,src:tg,inst:true,same:true});continue}}
    else if(chordOnly(s)){const t=full.find(t=>chordOnly(t)&&t.sig.join()===s.sig.join());
      if(t){const tg=t.alias||t;s.alias=tg;full.push(s);blocks.push({name:s.name,reps:s.reps,note:s.note,items:tg.items,src:tg,inst:true,same:true});continue}
      full.push(s);blocks.push({name:s.name,reps:s.reps,note:s.note,items:s.items,src:s,inst:true});continue}
    else{
      target=full.find(t=>t.sig.join()===s.sig.join()&&t.txt===s.txt)||null;
      if(!target&&mode!=='full'){
        const t=full.find(t=>t.txt===s.txt&&t.sig.length===s.sig.length&&s.sig.length>1&&t.sig.slice(0,-1).join()===s.sig.slice(0,-1).join());
        if(t){target=t;endNote=s.sig[s.sig.length-1]}
      }
    }
    if(target){
      if(mode==='full'&&!endNote)blocks.push({name:s.name,reps:s.reps,note:s.note,items:s.items.length?s.items:target.items,alt:s.items.length?s.alt:target.alt,src:target});
      else blocks.push({name:s.name,reps:s.reps,note:s.note,items:[],ref:true,src:target,endChord:endNote?findLast(s):null});
      continue}
    let lyricsOnly=false,like=null;
    if((mode==='compact'||mode==='ultra'||mode==='chords')&&s.sig.length){like=full.find(t=>t.base&&t.base===s.base&&t.sig.join()===s.sig.join());
      if(like&&mode!=='compact'){blocks.push({name:s.name,reps:s.reps,note:s.note,items:[],ref:true,src:like,like:like.name===s.name?null:like.name});continue}
      if(!like&&mode==='ultra'&&s.txt)like=full.find(t=>t.base&&t.base===s.base&&t.txt===s.txt)||null;
      if(like&&mode!=='compact'){blocks.push({name:s.name,reps:s.reps,note:s.note,items:[],ref:true,src:like,like:like.name===s.name?null:like.name});continue}
      if(like)lyricsOnly=true}
    full.push(s);blocks.push({name:s.name,reps:s.reps,note:s.note,items:s.items,alt:s.alt,src:s,lyricsOnly,like:like&&like.name});
  }
  // merge consecutive repeats of the same section
  const out=[];
  for(const b of blocks){const p=out[out.length-1];
    if(p&&b.src&&p.src===b.src&&p.name===b.name&&(b.ref||(b.inst&&b.same&&p.inst))){p.reps+=b.reps;if(b.endChord)p.endChord=b.endChord,p.endLast=true;else p.endLast=false;continue}
    out.push(Object.assign({},b,{endLast:!!b.endChord}));}
  const res=mode==='ultra'?ultraChords(out):out;
  // no double blank lines, none at the start or end of a part
  return res.map(b=>{if(!b.items||!b.items.some(i=>i.k==='gap'))return b;const it=[];for(const x of b.items){if(x.k==='gap'&&(!it.length||it[it.length-1].k==='gap'))continue;it.push(x)}while(it.length&&it[it.length-1].k==='gap')it.pop();return Object.assign({},b,{items:it})});
}
// Ultra: a chord progression is written once; when the following lines repeat it (in the same part,
// or in a later part of the same kind) only their lyrics are shown
function ultraChords(blocks){const seen=new Map();
  // ultra: a chord progression is written once; what is played again with the same chords keeps only a cue (first words), not the lyrics
  const isL=i=>i.k==='pair'||i.k==='tx';const key=i=>i.cl?i.cl.tk.filter(k=>k.c).map(k=>chordStr(k.c)).join(' '):'';
  const repN=its=>{for(let q=its.length-1;q>=0;q--){const i=its[q];if(!isL(i))continue;const r=normRep([i.cl&&i.cl.note,i.note].filter(Boolean).join(' '));if(r.n)return r.n;return 0}return 0};
  const cue=(its)=>{const f=its.find(isL);const w=(f.t||'').trim().split(/\s+/);const n=repN(its);return {k:'tx',cue:true,t:w.slice(0,5).join(' ')+(w.length>5?'…':''),note:(n>1?'x'+n+' · ':'')+'mismos acordes'}};
  return blocks.map(b=>{if(b.ref||b.inst||!b.items||!b.items.length)return b;
    const lyr=b.items.filter(isL);if(!lyr.length)return b;const ks=lyr.map(key);const allC=!ks.some(k=>!k);
    const base=(b.name.match(SEC_RE)||[''])[0].toLowerCase().replace(/[\s-]/g,'');
    let per=0;if(allC)for(let p=1;p<ks.length;p++){let ok=true;for(let i=p;i<ks.length;i++)if(ks[i]!==ks[i-p]){ok=false;break}if(ok){per=p;break}}
    if(allC&&base){const pat=per?ks.slice(0,per).join('|'):ks.join('|');const prev=seen.get(base+'#'+pat);
      if(prev){const v=per?Math.ceil(ks.length/per):1;return Object.assign({},b,{items:[],like:prev+(v>1?' ('+v+' vueltas)':''),lyricsOnly:true})}
      seen.set(base+'#'+pat,b.name)}
    // stanzas (separated by blank lines)
    const st=[];let c=[];for(const it of b.items){if(it.k==='gap'){if(c.length)st.push(c);c=[];continue}c.push(it)}if(c.length)st.push(c);
    const sigs=new Set();const out=[];let changed=false;
    for(const g of st){if(out.length)out.push({k:'gap'});const ly=g.filter(isL);const gk=ly.map(key);const ok=ly.length&&!gk.some(k=>!k);
      const sig=gk.join('|');
      if(ok&&sigs.has(sig)){out.push(cue(g));changed=true;continue}if(ok)sigs.add(sig);
      // a progression repeated inside the stanza: chords + lyrics once, then one cue per turn
      let p=0;if(ok&&ly.length>=2)for(let q=1;q<ly.length;q++){let o=true;for(let i=q;i<ly.length;i++)if(gk[i]!==gk[i-q]){o=false;break}if(o){p=q;break}}
      if(!p||ly.some(x=>x.rg)){out.push(...g);continue}
      let n=0,chunk=[];const flush=()=>{if(chunk.length){out.push(cue(chunk));chunk=[]}};
      for(const it of g){if(!isL(it)){if(n<=p)out.push(it);continue}const idx=n++;if(idx<p){out.push(it);continue}chunk.push(it);if((idx+1)%p===0)flush()}flush();changed=true}
    return changed?Object.assign({},b,{items:out}):b})}
function chordOnly(s){return s.items.length>0&&s.items.some(i=>i.cl)&&!s.items.some(i=>(i.k==='pair'||i.k==='tx')&&(i.t||'').trim())}
function findLast(s){for(let i=s.items.length-1;i>=0;i--){const it=s.items[i];if(it.cl){const cs=it.cl.tk.filter(k=>k.c);if(cs.length)return cs[cs.length-1].c}}return null}

/* ---------- segments for chord-over-lyric rendering ---------- */
function segs(item,fmt){
  // lyric indented under its first chord: drop the indent and pull the chords left with it, so the chord stays above the first word
  let t=item.t||'',tk=item.cl.tk;const raw=[];const ld=(t.match(/^\s*/)||[''])[0].length;
  if(ld&&t.trim()){t=t.slice(ld);let pc=-1;tk=tk.map(k=>{let c=Math.max(0,k.col-ld);if(c<=pc)c=pc+1;pc=c+(c<ld?0:0);return Object.assign({},k,{col:c})})}
  if(tk.length&&tk[0].col>0)raw.push({c:null,t:t.slice(0,tk[0].col)});
  tk.forEach((k,i)=>{const end=i+1<tk.length?tk[i+1].col:Infinity;raw.push({c:k.c?fmt(k.c):k.t,sym:!k.c,t:t.slice(k.col,end)})});
  // split long texts into word pieces so lines can wrap
  const out=[];
  for(const r of raw){const parts=r.t.match(/\S+\s*|\s+/g)||[''];
    const need=r.c?Math.ceil(r.c.length*1.35)+1:0;let j=1,first=parts[0];
    while(j<parts.length&&first.length<need){first+=parts[j];j++}
    out.push({c:r.c,sym:r.sym,t:first});for(;j<parts.length;j++)out.push({c:null,t:parts[j]});}
  for(let i=0;i<out.length;i++){const a=out[i],b=out[i+1];a.join=!!(b&&a.t&&/\S$/.test(a.t)&&/^\S/.test(b.t))}
  // a chord after the end of the text stays on the same row as the last word
  const fo=out.filter(s=>s.c||s.t);const L=fo[fo.length-1];if(fo.length>1&&L.c&&!L.t.trim())fo[fo.length-2].glue=true;
  return fo;
}

/* ---------- page layout (points) ---------- */
// opts: {W,H,margin,size,cols,measure(text,bold,size), extra:{...}, showMeta, colors}
function layoutPages(model,opts){
  const {W,H,margin:M}=opts,sz=opts.size,gapC=18;
  const lh={hd:sz*1.05,ch:sz*1.12,ly:sz*1.28,tx:sz*1.32,gap:sz*0.45,sec:sz*0.75};
  const pages=[];let page,y,col,colX,colW,top;
  const cols=opts.cols;colW=(W-2*M-(cols-1)*gapC)/cols;
  const newPage=(first)=>{page={ops:[]};pages.push(page);y=M;
    if(first)headerOps();else if(model.title){page.ops.push({k:'nt',x:M,y:y+9,t:model.title+' (cont.)',s:9});y+=18}
    top=y;col=0;colW=(W-2*M-(cols-1)*gapC)/cols;colX=M;};
  const headerOps=()=>{
    const ts=Math.max(16,sz*1.75),ms=Math.max(9,sz*0.82);
    const right=model.metaRight||'';
    const rw=right?opts.measure(right,true,ms):0;
    let title=model.title||'Sin título';
    page.ops.push({k:'ti',x:M,y:y+ts*0.82,t:title,s:ts});
    if(right)page.ops.push({k:'mr',x:W-M-rw,y:y+ts*0.82,t:right,s:ms});
    y+=ts*1.05;
    if(model.metaLeft){page.ops.push({k:'ml',x:M,y:y+ms*0.95,t:model.metaLeft,s:ms});y+=ms*1.35}
    if(model.notes){for(const ln of wrapText(model.notes,W-2*M,false,ms*0.95)){page.ops.push({k:'nt',x:M,y:y+ms*0.95,t:ln,s:ms*0.95});y+=ms*1.3}}
    if(model.setNote){for(const ln of wrapText('Nota del set: '+model.setNote,W-2*M,true,ms)){page.ops.push({k:'an',x:M,y:y+ms*0.95,t:ln,s:ms,b:true});y+=ms*1.35}}
    y+=4;page.ops.push({k:'rule',x:M,y:y,x2:W-M});y+=sz*0.9;
  };
  const wrapText=(text,w,bold,s)=>{const words=text.split(/\s+/);const lines=[];let cur='';
    for(const wd of words){const t=cur?cur+' '+wd:wd;if(opts.measure(t,bold,s)>w&&cur){lines.push(cur);cur=wd}else cur=t}if(cur)lines.push(cur);return lines};
  // build rows per block
  const blocksRows=model.blocks.map(b=>{
    const rows=[];const s2=sz*0.9;
    const addT2=(t)=>{for(const ln of wrapText(t,colW,false,s2))rows.push({h:s2*1.25,ops:[{k:'l2',x:0,dy:s2*0.92,t:ln,s:s2}]})};
    let label=b.name+(b.reps>1?' x'+b.reps:'');
    const nts=[];if(b.note)nts.push(b.note);if(b.endChord)nts.push((b.reps>1&&b.endLast?'último ':'')+'termina en '+opts.fmt(b.endChord));if(b.like)nts.push((b.lyricsOnly?'acordes como ':'como ')+b.like);
    if(b.name){const ops=[{k:'hd',x:0,dy:lh.hd*0.82,t:label,s:sz,ref:!!b.ref,cw:colW}];
      if(nts.length){const lw=opts.measure(label+'  ',true,sz)+sz*0.6;ops.push({k:'nt',x:lw,dy:lh.hd*0.82,t:nts.join(' · '),s:sz*0.85})}
      rows.push({h:lh.hd+(b.items.length?sz*0.3:0),ops})}
    const co=opts.chordsOnly&&b.items.some(i=>i.cl);
    for(let it of (co?chordRows(b.items):b.items)){
      if(it.k==='gap'){if(!co)rows.push({h:lh.gap,ops:[]});continue}
      if(co){if(it.k==='tx')continue;if(it.k==='pair')it={k:'ch',cl:it.cl}}
      if(it.cl&&!opts.beats){if(it.cl.bars)it=Object.assign({},it,{cl:Object.assign({},it.cl,{bars:beatsOff(it.cl.bars)})});else if(it.k==='ch'&&it.cl.tk.some(k=>k.t==='/'))it=Object.assign({},it,{cl:Object.assign({},it.cl,{tk:it.cl.tk.filter(k=>k.t!=='/')})})}
      if(it.k==='nt'){if(opts.showAnn===false)continue;for(const ln of wrapText(it.t,colW,false,sz*0.88))rows.push({h:sz*1.22,ops:[{k:'an',x:0,dy:sz*0.9,t:ln,s:sz*0.88}]});continue}
      if(it.k==='mel'){if(opts.showMel===false)continue;const t=opts.mel?opts.mel(it.t):it.t;for(const ln of wrapText(t,colW,false,sz))rows.push({h:sz*1.32,ops:[{k:'mel',x:0,dy:sz,t:ln,s:sz}]});continue}
      if(it.k==='tx'||(b.lyricsOnly&&it.k==='pair')){const t=it.k==='tx'?it.t:it.t.trim();
        for(const ln of wrapText(t,colW,false,sz))rows.push({h:lh.tx,ops:[{k:'ly',x:0,dy:sz,t:ln,s:sz}]});
        if(it.note&&rows.length){const r=rows[rows.length-1],lo=r.ops[r.ops.length-1];if(lo&&lo.k==='ly')r.ops.push({k:'nt',x:lo.x+opts.measure(lo.t,false,sz)+sz*0.6,dy:sz,t:it.note,s:sz*0.85})}
        if(it.t2)addT2(it.t2);continue}
      if(b.lyricsOnly&&it.k==='ch')continue;
      if(it.k==='ch'&&it.cl.bars){let x=0,ops=[];const g=opts.measure(' ',false,sz),cellMin=opts.measure('Am7/G',true,sz)+g*4;
        for(const b of it.cl.bars){const parts=b.map(k=>{const t=k.c?opts.fmt(k.c):k.t;return {k,t,w:opts.measure(t,!!k.c&&opts.bold,sz)}});
          const cw=Math.max(cellMin,g*2+parts.reduce((a,q)=>a+q.w+g*1.8,0)+g);
          if(x+cw>colW&&x>0){ops.push({k:'sym',x,dy:sz,t:'|',s:sz});rows.push({h:lh.tx,ops});ops=[];x=0}
          ops.push({k:'sym',x,dy:sz,t:'|',s:sz});let xx=x+g*2;for(const q of parts){ops.push({k:q.k.c?'ch':'sym',x:xx,dy:sz,t:q.k.c?q.k.c.pre+q.t+q.k.c.post:q.t,s:sz});xx+=q.w+g*1.8}x+=cw}
        ops.push({k:'sym',x,dy:sz,t:'|',s:sz});x+=g*2;
        if(it.cl.note){const w=opts.measure(it.cl.note,true,sz*0.85);if(x+w>colW&&x>0){rows.push({h:lh.tx,ops});ops=[];x=0}ops.push({k:'nt',x,dy:sz,t:it.cl.note,s:sz*0.85})}
        rows.push({h:lh.tx,ops});continue}
      if(it.k==='ch'){let x=0,ops=[];const g=opts.measure('  ',false,sz);
        for(const k of it.cl.tk){const t=k.c?opts.fmt(k.c):k.t,w=opts.measure(t,!!k.c&&opts.bold,sz);
          if(x+w>colW&&x>0){rows.push({h:lh.tx,ops});ops=[];x=0}
          ops.push({k:k.c?'ch':'sym',x,dy:sz,t:k.c?k.c.pre+t+k.c.post:t,s:sz});x+=w+g*1.4}
        if(it.cl.note){const w=opts.measure(it.cl.note,false,sz*0.85);if(x+w>colW&&x>0){rows.push({h:lh.tx,ops});ops=[];x=0}ops.push({k:'nt',x,dy:sz,t:it.cl.note,s:sz*0.85})}
        rows.push({h:lh.tx,ops});continue}
      // pair
      const ss=segs(it,opts.fmt);
      // group by join
      const groups=[];let g=[];ss.forEach(s=>{g.push(s);if(!s.join&&!s.glue){groups.push(g);g=[]}});if(g.length)groups.push(g);
      let x=0,ops=[];const sp=opts.measure(' ',false,sz);
      const flush=()=>{const hc=ops.some(o=>o.k==='ch'||o.k==='sym');if(!hc)ops.forEach(o=>{o.dy-=lh.ch*0.85});rows.push({h:(hc?lh.ch:lh.ch*0.15)+lh.ly,ops});ops=[];x=0};
      for(const gr of groups){
        const ws=gr.map(s=>{const lw=opts.measure(s.t,false,sz),cw=s.c?opts.measure(s.c,opts.bold&&!s.sym,sz)+sp*1.2:0;return {lw,cw,w:Math.max(lw,cw)}});
        let gw=ws.reduce((a,w)=>a+w.w,0);
        if(x+gw>colW&&x>0)flush();
        gr.forEach((s,j)=>{const w=ws[j];
          if(s.c)ops.push({k:s.sym?'sym':'ch',x,dy:lh.ch*0.85,t:s.c,s:sz});
          if(s.t.trim())ops.push({k:'ly',x,dy:lh.ch+sz*0.98,t:s.t.replace(/\s+$/,''),s:sz});
          if(s.join&&w.cw>w.lw+sp*1.5)ops.push({k:'dash',x:x+w.lw+(w.w-w.lw)/2-sp*0.35,dy:lh.ch+sz*0.98,t:'-',s:sz});
          x+=w.w});
      }
      if(it.cl.note){const w=opts.measure(it.cl.note,false,sz*0.85);if(x+w+sp*2>colW&&x>0)flush();ops.push({k:'nt',x:x+sp*2,dy:lh.ch*0.85,t:it.cl.note,s:sz*0.85})}
      if(ops.length)flush();
      if(it.t2)addT2(it.t2);
    }
    if(b.alt&&b.alt.length&&b.items.length){rows.push({h:sz*0.35,ops:[]});b.alt.forEach(addT2)}
    return rows;
  });
  newPage(true);
  const colH=()=>H-M-top;
  const place=(rows,bh)=>{for(const r of rows){if(y+r.h>H-M){nextCol()}for(const o of r.ops){const op=Object.assign({},o,{x:colX+o.x,y:y+o.dy});delete op.dy;page.ops.push(op)}y+=r.h}};
  const nextCol=()=>{col++;if(col>=cols){newPage(false)}else{colX=M+col*(colW+gapC);y=top}};
  blocksRows.forEach((rows,i)=>{
    const bh=rows.reduce((a,r)=>a+r.h,0);
    if(y+bh>H-M&&y>top&&bh<=colH())nextCol();
    else if(y+bh>H-M&&y>top&&rows.length>1&&y+rows[0].h+(rows[1]?rows[1].h:0)>H-M)nextCol();
    place(rows,bh);y+=lh.sec;
  });
  return pages;
}

/* ---------- setlist text ---------- */
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9ñ ]+/g,' ').replace(/\s+/g,' ').trim()}
function parseSetText(text){
  let parts=String(text||'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
  if(parts.length===1&&/,/.test(parts[0]))parts=parts[0].split(/\s*,\s*/);
  return parts.map(p=>{p=p.replace(/^\s*(\d+[.)-]|[-*•])\s*/,'');
    const m=p.match(/^(.*?)(?:\s*[-–—:(]\s*|\s+en\s+|\s+in\s+|\s+)\(?([A-G](?:#|b)?m?)\)?\s*$/);
    return m&&m[1].trim()?{title:m[1].trim(),key:m[2]}:{title:p.trim(),key:''}});
}
function matchSong(title,songs){
  const q=norm(title);if(!q)return null;let best=null,bs=0;
  for(const s of songs){const t=norm(s.title);let sc=0;
    if(t===q)sc=10;else if(t.startsWith(q)||q.startsWith(t))sc=6;else if(t.includes(q)||q.includes(t))sc=4;
    else{const a=new Set(q.split(' ')),b=t.split(' ');const hit=b.filter(w=>a.has(w)&&w.length>2).length;sc=hit/Math.max(a.size,b.length)*4}
    if(sc>bs){bs=sc;best=s}}
  return bs>=1.6?best:null;
}


/* ---------- "Mejorar formato": deeper normalisation of pasted / saved text ---------- */
const TAB_RE=/^\s*[eEBGDAbgda]\s*[|)]\s*[-\d|hpbrsx\/\\~^().=*<> ]*-{3,}[-\d|hpbrsx\/\\~^().=*<> ]*\|?\s*$/;
function aDecode(l){const s=l.replace(/\s+$/,'');if(!s||/\s/.test(s.trim())||!/a{3,}|^a+$/.test(s.trim()))return null;
  let o='',i=0;while(i<s.length){const ch=s[i];if(ch==='a'||ch===' '){o+=' ';i++;continue}
    if(/[A-G]/.test(ch)){let best=0;for(let k=Math.min(s.length,i+14);k>i;k--){const t=s.slice(i,k);if(/a$/.test(t))continue;if(k<s.length&&!/[aA-G]/.test(s[k]))continue;if(parseChord(t)){best=k;break}}
      if(!best)return null;o+=s.slice(i,best);i=best;continue}
    return null}
  return o.replace(/\s+$/,'')}
const STD={es:{i:'INTRO',v:'VERSO',p:'PRE-CORO',c:'CORO',q:'POST-CORO',b:'PUENTE',n:'INTERLUDIO',s:'INSTRUMENTAL',o:'FINAL',t:'TAG'},en:{i:'INTRO',v:'VERSE',p:'PRE-CHORUS',c:'CHORUS',q:'POST-CHORUS',b:'BRIDGE',n:'INTERLUDE',s:'INSTRUMENTAL',o:'OUTRO',t:'TAG'}};
const ORD={primera:1,segunda:2,tercera:3,cuarta:4,quinta:5,primeira:1,terceira:3,quarta:4,'1a':1,'2a':2,'3a':3,'1ª':1,'2ª':2,'3ª':3};
function stdLabel(name,lang){const L=STD[lang==='EN'?'en':'es'];let n=String(name||'').trim();
  let suf='';const rm=n.match(/\s*((?:\(?\s*x\s?\d+\s*\)?|\(?\d+\s?x\)?|\(\s*bis\s*\))?\s*(?:\([^)]*\))?)\s*$/i);if(rm&&rm[1].trim()){suf=' '+rm[1].trim();n=n.slice(0,rm.index)}
  const k=n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[:.\-–—]+$/,'').trim();
  let m,id='',num='',fin=false;
  if((m=k.match(/^(primera|segunda|tercera|cuarta|quinta|primeira|terceira|quarta|[1-5][aª])\s+(?:parte|estrofa|verso)$/))){id='v';num=ORD[m[1]]||m[1][0]}
  else if((m=k.match(/^(\d)\s*(?:er|era|ra|da|do|ta|to|º|ª|a|o)?\.?\s+(verso|estrofa|verse)$/))){id='v';num=m[1]}
  else{const mm=k.match(/^(.*?)(?:\s+(\d+|final))?$/);let b=mm[1],x=mm[2]||'';if(x==='final')fin=true;else num=x;
    b=b.replace(/\s+/g,' ');
    if(/^(intro|introduccion|introduction|entrada)$/.test(b))id='i';
    else if(/^(verso|verse|estrofa|parte|part|v)$/.test(b))id='v';
    else if(/^(pre[\s-]?coro|precoro|pre[\s-]?chorus|prechorus|pre[\s-]?estribillo|pre[\s-]?refrao|pc)$/.test(b))id='p';
    else if(/^(coro|chorus|estribillo|refran|refrao|refrain|c)$/.test(b))id='c';
    else if(/^(post[\s-]?coro|post[\s-]?chorus|post[\s-]?estribillo|postcoro)$/.test(b))id='q';
    else if(/^(puente|bridge|ponte|b)$/.test(b))id='b';
    else if(/^(interludio|interlude|interl)$/.test(b))id='n';
    else if(/^(instrumental|inst|solo)$/.test(b))id='s';
    else if(/^(final|outro|ending|fin|cierre|salida|coda)$/.test(b))id='o';
    else if(/^tag$/.test(b))id='t'}
  if(!id)return null;
  let out=L[id];if(fin)out=lang==='EN'?'FINAL '+out:out+' FINAL';if(num)out+=' '+num;return out+suf}
function preTidy(raw,rep){
  let text=String(raw||'').replace(/\r\n?/g,'\n').replace(/[   ]/g,' ').replace(/[​﻿︎️]/g,'');
  text=text.replace(/\s*\((?:acordes|chords?|cifra)\s+verificad[oa]s?\)\s*/gi,'\n');
  let L=text.split('\n');const meta={};
  // spaces drawn as "a"
  if(L.filter(l=>aDecode(l)!==null).length>=3)L=L.map(l=>{const d=aDecode(l);return d===null?l:d});
  const out=[];
  const songMap=/^\s*song map\s*$/im.test(text)||(text.match(/^\s*\d+ bars\b/gim)||[]).length>=2;
  for(let i=0;i<L.length;i++){let l=L[i].replace(/^\s*#{1,6}\s+/,'').replace(/(^\s*|\S)\/{3,}(?=\s|$)/g,'$1//').replace(/(^|\s)\/{3,}(?=\S)/g,'$1//');const s=l.trim();
    if(/^(last (updated|checked) by|corregir$|desconocido$|letra de\b|.*\(transposable\)|.*\bchords\s*\/\s*audio\b)/i.test(s)){rep.dropped++;continue}
    if(/\|/.test(l)){let l2=l.replace(/(^|\s)x(?=\s|$)/g,'$1 ');const t2=l2.trim();if(/[^|\s]/.test(t2.slice(t2.lastIndexOf('|')+1))||/[^|\s]/.test(t2.slice(0,t2.indexOf('|'))))l2=l2.replace(/\|/g,' ');if(chordLine(l2))l=l2.replace(/\s+$/,'')}
    if(/^.{0,60}\blyrics\s*:\s*$/i.test(s)){rep.dropped++;continue}
    if(/^[xX]$/.test(s)){rep.dropped++;continue}
    if(/\s+corregir$/i.test(s))l=l.replace(/\s+corregir$/i,'');
    if(/^\(?\s*(para ir al?|para volver al?|ir al?|volver al?|vuelve al?|regresa al?|se repite|repetir|repite|to go (back )?to|go to|back to|repeat)\b[^()]*\)?\.?$/i.test(s)&&!chordLine(l)){out.push('// '+s.replace(/^\(|\)$/g,''));continue}
    // key "Tono: Eb (con forma de D) Capo: 1"
    let m=s.match(/^(?:tono|tom|tonalidad|key)\s*:\s*([A-G][#b]?m?)\s*\(\s*(?:con forma de|forma dos acordes no tom de|shape of|forma de)\s*([A-G][#b]?m?)\s*\)\s*(.*)$/i);
    if(m){meta.key=m[2];meta.sounds=m[1];const c=m[3].match(/(\d+)/);if(c&&/capo|cejilla/i.test(m[3]))meta.capo=c[1];out.push('Tono: '+m[2]);continue}
    if((m=s.match(/^(?:capo(?:traste)?|cejilla)\s*:?\s*(?:en\s+(?:el\s+)?|na\s+)?(\d+)/i))){meta.capo=m[1];rep.dropped++;continue}
    if((m=s.match(/^(\d{2,3})\s*b[mp]{2}$/i))){out.push('BPM: '+m[1]);continue}
    if(/^(tuning|afinaci[oó]n|afina[cç][aã]o|capotraste|transpose (plus|minus)|speed|author|difficulty|dificultad)\b/i.test(s)){rep.dropped++;continue}
    if(/^(cifrado|transportar|transponer|transpose|tonalidad original|cambiar tono)\s*:?\s*$/i.test(s)){rep.dropped++;let k=0;while(k<5&&i+1<L.length&&/^\s*(americano|latino|ingl[eé]s|[-+]?\s*\d+|[A-G][#b]?m?)\s*$/i.test(L[i+1])){i++;k++;rep.dropped++}continue}
    if(/^\s*(\*\s*)?(\[[^\]]*\]\([^)]*\)\s*)+$/.test(l)||/^\s*\*\s*$/.test(l)){rep.dropped++;continue}
    if(/^\s*(▶|►)|^(lyrics only|text\s*[–-]\s*reset|chords \+ lyrics|autoscroll|share|print)\b/i.test(s)){rep.dropped++;continue}
    if(/^\s*([A-G]\S*)\s+[xX\d]{6}\s*$/.test(l)&&parseChord(s.split(/\s+/)[0])){rep.dropped++;continue}
    {const tk=s.split(/\s+/).filter(Boolean);const nr=tk.filter(t=>/^[A-G][#b]?$/.test(t));if(nr.length>=8&&nr.length>=tk.length*0.6&&new Set(nr).size>=7){rep.dropped++;continue}}
    if(/^\[?tab\b.*\]?$/i.test(s)&&!/[a-z]{4,}\s+[a-z]{4,}/i.test(s.replace(/^\[?tab\b/i,''))&&s.length<30){rep.dropped++;continue}
    if(/^parte \d+ de \d+$/i.test(s)){rep.dropped++;continue}
    if(TAB_RE.test(l)){rep.tabs=(rep.tabs||0)+1;
      // drop the chord labels written just above the tab
      let j=out.length-1;while(j>=0&&!out[j].trim())j--;if(j>=0&&chordLine(out[j])&&out.length-1-j<=1&&!TAB_RE.test(out[j]))out.splice(j);
      while(i+1<L.length&&(TAB_RE.test(L[i+1])||/^\s*$/.test(L[i+1])&&i+2<L.length&&TAB_RE.test(L[i+2])))i++;continue}
    // banners: ---1er VUELTA---, -CORO-, (CORO)
    if((m=s.match(/^[-=_*~]{1,}\s*([^-=_*~].*?)\s*[-=_*~]{1,}$/))&&/[A-Za-z]/.test(m[1])&&s.length<40){l=m[1];if(/^\d+\s*veces$/i.test(l.trim()))l='x'+l.match(/\d+/)[0]}
    else if((m=s.match(/^\(\s*([^()]{2,30}?)\s*\)$/))&&SEC_RE.test(m[1])&&headerOf('['+m[1]+']')&&!chordLine(s))l=m[1];
    out.push(l)}
  L=out;
  if(songMap){const o=[];const UI=/^(key|capo|bpm|chords|lyrics|guitar|piano|ukulele|strumming|full|easy|down|up|worship|song map|autoscroll|share|main pattern.*|how to count it|practice it.*|gap:.*|, pick another key|a b c|i iv v|do re mi|\d+(:\d+)?|\d+\/\d+|[a-z]+–[a-z]+|.*\bbars\s*·.*|[A-G][#b]?(m|m7b5|7)?|d u · .*|[A-Z]{1,2}|.*BridgeBridge|beginner.*|intermediate.*|advanced.*)$/i;
    for(let i=0;i<L.length;i++){const s=L[i].trim();
      if(/^[A-Z]{1,2}$/.test(s)&&i+2<L.length&&/^\d+ bars$/i.test(L[i+2].trim())&&headerOf(L[i+1].trim())){let h=L[i+1].trim().toUpperCase();i+=2;if(i+1<L.length&&/^[×x]\s?\d+$/.test(L[i+1].trim())){h+=' x'+L[i+1].trim().replace(/\D/g,'');i++}o.push('',h);continue}
      if(/^key$/i.test(s)&&i+1<L.length&&/^[A-G][#b]?m?$/.test(L[i+1].trim())&&!meta.key){meta.key=L[i+1].trim();i++;continue}
      if(UI.test(s)){rep.dropped++;continue}
      const p=o[o.length-1];
      if(s&&p&&p.trim()&&(/\s$/.test(L[i-1]||'')||/^[a-z]/.test(s))&&!headerOf(p.trim()))o[o.length-1]=p.replace(/\s+$/,'')+' '+s;else o.push(s?L[i].replace(/\s+$/,''):'')}
    L=o}
  // chord line, blank, lyric (spacing sites): pull the lyric up under its chords
  {let cb=0,cd=0;for(let i=0;i+1<L.length;i++){if(!chordLine(L[i])||headerOf(L[i].trim()))continue;if(L[i+1].trim()&&!chordLine(L[i+1]))cd++;else if(!L[i+1].trim()&&L[i+2]&&L[i+2].trim()&&!chordLine(L[i+2])&&!headerOf(L[i+2].trim()))cb++}
    if(cb>=3&&cb>cd*2){const o=[];for(let i=0;i<L.length;i++){o.push(L[i]);if(chordLine(L[i])&&!headerOf(L[i].trim())&&L[i+1]!==undefined&&!L[i+1].trim()&&L[i+2]&&L[i+2].trim()&&!chordLine(L[i+2])&&!headerOf(L[i+2].trim())){i++}}L=o}}
  return {text:L.join('\n'),meta}}
// lines -> items for post-processing
function tItems(lines){const it=[];for(let i=0;i<lines.length;i++){const l=lines[i],s=l.trim();
    if(!s){it.push({k:'b'});continue}
    const h=headerOf(s);if(h&&!chordLine(l)){it.push({k:'h',s:l,h});continue}
    // "//text" opening a repeat bracket is a sung line, not a note (same rule as the parser)
    const brk=x=>/^\/\//.test(x)&&/\/\/\s*(\S.*)?$/.test(x.slice(2));
    if((annLine(s)!==null&&!brk(s))||melLine(s)!==null){it.push({k:'o',s:l});continue}
    const cl=chordLine(l);
    if(cl){const nx=lines[i+1];if(nx!==undefined&&nx.trim()&&!chordLine(nx)&&!headerOf(nx.trim())&&(annLine(nx.trim())===null||/^\/\//.test(nx.trim()))&&melLine(nx)===null){it.push({k:'p',c:l,t:nx,cl});i++}else it.push({k:'c',c:l,cl});continue}
    it.push({k:'t',t:l})}return it}
function tLines(it){const o=[];for(const x of it){if(x.k==='b')o.push('');else if(x.k==='h'||x.k==='o')o.push(x.s);else if(x.k==='p'){o.push(x.c);o.push(x.t)}else if(x.k==='c')o.push(x.c);else o.push(x.t)}return o}
// glue several chord+lyric pairs into one line, keeping chord positions
function joinPairs(ps,sep){let t='',c='';
  for(const p of ps){const lyr=(p.t||'').replace(/\s+$/,'');const lead=(lyr.match(/^\s*/)||[''])[0].length;let base=t?t+sep:'';let off=base.length-lead;
    const tk=p.cl?p.cl.tk:[];
    if(tk.length&&c.length){const mn=Math.min(...tk.map(k=>k.col));if(off+mn<c.length+1){const pad=c.length+1-(off+mn);base+=' '.repeat(pad);off+=pad}}
    for(const k of tk){const col=Math.max(0,k.col+off,c.length?c.length+1:0);c=c.padEnd(col)+k.t}
    t=base+lyr.slice(lead)}
  return {k:c?'p':'t',c,t,cl:c?chordLine(c):null}}
const nrm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-zñ0-9]+/g,'');
function inferSections(it,lang,rep){
  const L=STD[lang==='EN'?'en':'es'];
  const secs=[];let cur={h:null,its:[]};for(const x of it){if(x.k==='h'){secs.push(cur);cur={h:x,its:[]}}else cur.its.push(x)}secs.push(cur);
  const isLyr=x=>x.k==='p'||x.k==='t';
  const nameOf=S=>S.h?(stdLabel(S.h.h?S.h.h.name:S.h.s,lang)||S.h.s.trim()).toUpperCase():'';
  const out=[];let did=false;
  for(const S of secs){const nm=nameOf(S);const intro=/^INTRO\b/.test(nm);
    if(!(S.its.some(isLyr)&&(!S.h||intro))){if(S.h)out.push(S.h);out.push(...S.its);continue}
    const paras=[];let pp=[];for(const x of S.its){if(x.k==='b'){if(pp.length)paras.push(pp);pp=[]}else pp.push(x)}if(pp.length)paras.push(pp);
    const lyrParas=paras.filter(p=>p.some(isLyr));if(lyrParas.length<3){if(S.h)out.push(S.h);out.push(...S.its);continue}
    let k0=0;if(intro){if(S.h)out.push(S.h);while(k0<paras.length&&!paras[k0].some(isLyr)){out.push(...paras[k0],{k:'b'});k0++}}
    const sg=p=>p.filter(isLyr).map(x=>nrm(x.t)).join('|'),cs=p=>p.map(x=>x.cl?x.cl.tk.map(k=>k.t).join(' '):'').join('|');
    const cnt=new Map();paras.slice(k0).forEach(p=>{if(p.some(isLyr)){const k=sg(p);cnt.set(k,(cnt.get(k)||0)+1)}});
    // group paragraphs into parts
    const parts=[];for(const p of paras.slice(k0)){const lyr=p.some(isLyr);const kind=!lyr?'i':cnt.get(sg(p))>1?'c':'u';const last=parts[parts.length-1];
      if(last&&last.kind===kind&&kind!=='i')last.ps.push(p);else parts.push({kind,ps:[p]})}
    if(!parts.some(x=>x.kind==='c')){if(S.h&&!intro)out.push(S.h);paras.slice(k0).forEach(p=>out.push(...p,{k:'b'}));continue}
    did=true;let vn=0,cseen=0,first=null;const firstC=parts.findIndex(x=>x.kind==='c');
    const nVerse=parts.filter(x=>x.kind==='u').length;
    for(let q=0;q<parts.length;q++){const P=parts[q];let name;
      if(P.kind==='c'){cseen++;name=L.c;const key=P.ps.map(p=>sg(p)+'#'+cs(p)).join('/');
        if(first&&first===key){out.push({k:'h',s:name},{k:'b'});continue}if(!first)first=key}
      else if(P.kind==='i')name=q===parts.length-1?L.o:L.n;
      else name=cseen>=2?L.b:L.v+(nVerse>1||cseen?' '+(++vn):'');
      out.push({k:'h',s:name});P.ps.forEach(p=>out.push(...p,{k:'b'}))}
  }
  if(did)rep.inferred=1;
  // tidy blanks: one before each label
  const o=[];for(const x of out){if(x.k==='h'&&o.length&&o[o.length-1].k!=='b')o.push({k:'b'});if(x.k==='b'&&(!o.length||o[o.length-1].k==='b'||o[o.length-1].k==='h'))continue;o.push(x)}
  return o}
function postTidy(body,rep){
  let lines=body.split('\n');const lang=guessLang(body)||'ES';
  // labels to one standard set
  lines=lines.map(l=>{const s=l.trim();const h=headerOf(s);if(!h||chordLine(l))return l;if(/^TAB\b/.test(h.name))return '';const st=stdLabel(h.name,lang);if(st&&st!==s){rep.labels=(rep.labels||0)+1;return st}return l});
  let it=tItems(lines);
  // lines wrapped by the web page width
  {const o=[];for(let i=0;i<it.length;i++){const a=o[o.length-1],b=it[i];
      if(a&&(a.k==='p'||a.k==='t')&&(b.k==='p'||b.k==='t')&&!(a.cl&&a.cl.note)&&!(b.cl&&b.cl.note)){const at=a.t.replace(/\s+$/,''),bt=b.t.trim();
        const wide=Math.max(at.length,(a.c||'').replace(/\s+$/,'').length);
        if(wide>=60&&!/[.!?,;:)]$/.test(at)&&(/^[a-zñáéíóú]/.test(bt)||wide>=72)){o[o.length-1]=joinPairs([a,b],' ');rep.wraps=(rep.wraps||0)+1;continue}}
      o.push(b)}it=o}
  // songs pasted without labels: find the chorus (stanzas sung again), verses, bridge and instrumental parts
  it=inferSections(it,lang,rep);
  // identical chord-only lines in a row -> one line xN
  {const o=[];for(const x of it){const p=o[o.length-1];
      if(x.k==='c'&&p&&p.k==='c'&&!x.cl.bars&&!p.cl.bars){const sg=c=>c.tk.map(k=>k.t).join(' ');if(sg(x.cl)===sg(p.cl)){const a=normRep(p.cl.note),b=normRep(x.cl.note);if(a.rest===b.rest){const n=(a.n||1)+(b.n||1);const line=respell(p.c,Object.assign({},p.cl,{note:''}));const c2=line+'   '+repNote(n,a.rest);o[o.length-1]={k:'c',c:c2,cl:chordLine(c2)};rep.rows=(rep.rows||0)+1;continue}}}
      o.push(x)}it=o}
  // short repeated lyric lines ("A - men", "Amén") -> one line separated by commas
  {const o=[];for(let i=0;i<it.length;i++){const x=it[i];const ok=y=>y&&(y.k==='p'||y.k==='t')&&!(y.cl&&y.cl.note)&&y.t.trim().length<=22&&nrm(y.t);
      if(ok(x)){let j=i+1;while(j<it.length&&ok(it[j])&&nrm(it[j].t)===nrm(x.t))j++;
        if(j-i>=2){const run=it.slice(i,j);let grp=[];const flush=()=>{if(grp.length)o.push(grp.length>1?joinPairs(grp,', '):grp[0]);grp=[]};
          const n=run.length,w=Math.max(...run.map(y=>y.t.trim().length))+2;let g=1;for(let d=n;d>=2;d--)if(n%d===0&&d*w<=50){g=d;break}
          if(g===1)g=Math.max(2,Math.floor(50/w));
          for(const y of run){if(grp.length>=g)flush();grp.push(y)}flush();rep.merged=(rep.merged||0)+run.length;i=j-1;continue}}
      o.push(x)}it=o}
  // identical stanzas one after another -> written once, xN
  {const secs=[];let cur={h:null,its:[]};for(const x of it){if(x.k==='h'){secs.push(cur);cur={h:x,its:[]}}else cur.its.push(x)}secs.push(cur);
    for(const S of secs){const paras=[];let pp=[];for(const x of S.its){if(x.k==='b'){if(pp.length)paras.push(pp);pp=[]}else pp.push(x)}if(pp.length)paras.push(pp);
      if(paras.length<2)continue;
      const sig=p=>p.map(x=>(x.cl?x.cl.tk.map(k=>k.t).join(' ')+'|'+x.cl.note:'')+'\n'+nrm(x.t||x.s||'')).join('\n');
      const out=[];let i=0,changed=false;
      while(i<paras.length){let done=false;
        for(let k=1;k<=3&&!done;k++){if(i+2*k>paras.length)break;const blk=paras.slice(i,i+k).map(sig).join('\n\n');let r=1;
          while(i+(r+1)*k<=paras.length&&paras.slice(i+r*k,i+(r+1)*k).map(sig).join('\n\n')===blk)r++;
          if(r>=2){const ps=paras.slice(i,i+k);
            if(i===0&&r*k===paras.length&&S.h){const nm=S.h.s.trim();const rm=nm.match(/\s*x(\d+)\s*$/i);S.h={k:'h',s:rm?nm.slice(0,rm.index)+' x'+(+rm[1]*r):nm+' x'+r};out.push(...ps);done=true;changed=true;i+=r*k;break}
            const fl=ps.flat().filter(x=>x.k==='p'||x.k==='t');const first=fl[0],last=fl[fl.length-1];
            if(first&&last&&first.k==='p'&&first!==last){const a=Object.assign({},first,{t:'//'+first.t.replace(/^\s\s?/,'')});const b=Object.assign({},last,{t:last.t.replace(/\s+$/,'')+' // x'+r});
              out.push(...ps.map(p=>p.map(x=>x===first?a:x===last?b:x)));done=true;changed=true;i+=r*k;break}}}
        if(!done){out.push(paras[i]);i++}}
      if(changed){rep.stanzas=(rep.stanzas||0)+1;S.its=[];out.forEach((p,j)=>{if(j)S.its.push({k:'b'});S.its.push(...p)})}}
    // repeated lines inside one stanza
    const rowSig=x=>(x.cl?x.cl.tk.map(k=>k.t).join(' ')+'|'+x.cl.note:'')+'\n'+nrm(x.t||x.s||'');
    for(const S of secs){const o=[];let i=0;const its=S.its;
      const isL=x=>x&&(x.k==='p'||x.k==='t')&&!/\/\//.test(x.t);
      while(i<its.length){let done=false;
        for(let k=1;k<=4&&!done;k++){const blk=its.slice(i,i+k);if(blk.length<k||!blk.every(isL)||blk[0].k!=='p')continue;const bs=blk.map(rowSig).join('\n');let r=1;
          while(i+(r+1)*k<=its.length&&its.slice(i+r*k,i+(r+1)*k).every(isL)&&its.slice(i+r*k,i+(r+1)*k).map(rowSig).join('\n')===bs)r++;
          if(r>=2&&i===0&&r*k===its.filter(x=>x.k!=="b").length&&S.h){const nm=S.h.s.trim();const rm=nm.match(/\s*x(\d+)\s*$/i);S.h={k:'h',s:rm?nm.slice(0,rm.index)+' x'+(+rm[1]*r):nm+' x'+r};o.push(...blk);i+=r*k;done=true;rep.lines=(rep.lines||0)+1;break}
          if(r>=2){const a=Object.assign({},blk[0],{t:'//'+blk[0].t.replace(/^\s\s?/,'')});const last=k===1?a:blk[k-1];const b=Object.assign({},last,{t:last.t.replace(/\s+$/,'')+' // x'+r});
            o.push(...(k===1?[b]:[a,...blk.slice(1,k-1),b]));i+=r*k;done=true;rep.lines=(rep.lines||0)+1}}
        if(!done){o.push(its[i]);i++}}
      S.its=o}
    it=[];secs.forEach(S=>{if(S.h){if(it.length)it.push({k:'b'});it.push(S.h)}it.push(...S.its)})}
  it=it.map(x=>x.k==='c'&&!x.cl.bars?Object.assign({},x,{c:x.c.trim()}):x);
  let b=tLines(it).join('\n').replace(/\n{3,}/g,'\n\n').replace(/^\n+|\n+$/g,'');
  // labels with nothing under them before another label (left from tabs)
  return b}
function tidy(raw,opt){const rep={dropped:0};const pre=preTidy(raw,rep);const r=clean(pre.text);
  const meta=Object.assign({},r.meta);if(pre.meta.key)meta.key=pre.meta.key;if(pre.meta.capo)meta.capo=pre.meta.capo;if(pre.meta.sounds)meta.sounds=pre.meta.sounds;
  if(meta.capo&&!meta.sounds){const dk=detectKey(parseSong(r.body));const c=+meta.capo;
    // same tonality (relative major/minor count as the same)
    const pc=k=>{const ki=keyInfo(k);return ki?((ki.i+(ki.minor?3:0))%12):-1};
    if(meta.key&&dk&&pc(trKey(meta.key,-c))===pc(dk)){meta.sounds=meta.key;meta.key=trKey(meta.key,-c)}
    else if(dk&&(!meta.key||pc(meta.key)===pc(dk))){meta.key=meta.key||dk;meta.sounds=trKey(meta.key,c)}}
  {const m=(meta.title||'').match(/^(.+?)\s+(?:by|de|por)\s+(.+)$/i);if(m&&/\s(by|chords|acordes)\b/i.test(meta.title)){meta.title=m[1].replace(/\s+(chords|acordes)$/i,'');meta.artist=m[2]}}
  meta.artist=String(meta.artist||'').replace(/\s*\[a\]\s*\d.*$/i,'').replace(/\s*(?:dificultad|difficulty)\s*:.*$/i,'').trim();
  const body=opt&&opt.light?r.body:postTidy(r.body,rep);rep.dropped+=r.report.dropped;rep.latin=r.report.latin;rep.sections=r.report.sections;rep.chords=r.report.chords;
  return {meta,body,report:rep}}

// "Cordero y LeónEvan Craft" -> title + artist glued by the web page
function splitGlued(t){const m=String(t||'').match(/^(.{3,}?[a-záéíóúñü)])([A-ZÁÉÍÓÚÑ][a-záéíóúñü]+(?:[\s&.,'-]+[A-ZÁÉÍÓÚÑ0-9][\wáéíóúñü.'-]*)*)$/);return m?[m[1].trim(),m[2].trim()]:null}
function junkLine(t){t=String(t||'');return JUNK_SOFT.test(t)||JUNK_STRONG.test(t)}

/* ---------- PDF text (items with x/y) -> chords-over-lyrics text ---------- */
// items: [{s,x,y,w,h}] of one or more pages (y grows upwards inside a page; pages given in order with y offset already applied)
function pdfToText(pages){
  // pages: [[{s,x,y,w,h}]] ; stack them so the top of a page follows the bottom of the previous one
  if(pages.length&&!Array.isArray(pages[0]))pages=[pages];const items=[];let bottom=null;
  for(const pg of pages){const its0=pg.filter(i=>i.s!=null&&i.s!=='');if(!its0.length)continue;const top=Math.max(...its0.map(i=>i.y)),h=Math.max(...its0.map(i=>i.h||0))||11;
    const shift=bottom==null?0:(bottom-h*2)-top;its0.forEach(i=>items.push(Object.assign({},i,{y:i.y+shift})));bottom=Math.min(...its0.map(i=>i.y+shift))}
  const its=items;if(!its.length)return {text:'',title:''};
  // group into lines by y
  its.sort((a,b)=>b.y-a.y||a.x-b.x);const lines=[];
  for(const it of its){const L=lines[lines.length-1];if(L&&Math.abs(L.y-it.y)<=Math.max(2,(it.h||10)*0.35))L.items.push(it);else lines.push({y:it.y,h:it.h||0,items:[it]})}
  for(const L of lines){L.items.sort((a,b)=>a.x-b.x);L.h=Math.max(...L.items.map(i=>i.h||0));
    // characters with their x position
    const ch=[];let lastEnd=null;
    for(const it of L.items){const str=it.s;if(!str)continue;const cw=str.length?(it.w||0)/str.length:0;
      if(lastEnd!=null&&it.x-lastEnd>Math.max(1.5,cw*0.6)&&ch.length&&ch[ch.length-1].c!==' '&&str[0]!==' ')ch.push({c:' ',x:lastEnd});
      for(let k=0;k<str.length;k++)ch.push({c:str[k],x:it.x+k*cw});lastEnd=it.x+(it.w||0)}
    // collapse runs of spaces
    L.ch=ch.filter((c,i)=>!(c.c===' '&&(i===0||ch[i-1].c===' ')));while(L.ch.length&&L.ch[L.ch.length-1].c===' ')L.ch.pop();
    L.text=L.ch.map(c=>c.c).join('');
    L.toks=[];let cur=null;L.ch.forEach((c,i)=>{if(c.c===' '){cur=null;return}if(!cur){cur={t:'',x:c.x};L.toks.push(cur)}cur.t+=c.c});
    L.chord=L.toks.length>0&&L.toks.every(t=>parseChord(t.t)||/^[|\/x\d()-]+$/i.test(t.t))&&L.toks.some(t=>parseChord(t.t))}
  const gaps=[];for(let i=1;i<lines.length;i++)gaps.push(lines[i-1].y-lines[i].y);
  const sg=gaps.filter(g=>g>0).sort((a,b)=>a-b);const base=sg.length?sg[Math.floor(sg.length*0.3)]:12;
  // title: first line clearly bigger than the rest
  const hs=lines.map(l=>l.h).sort((a,b)=>a-b),hMed=hs[Math.floor(hs.length/2)]||10;let title='',start=0;
  if(lines.length>1&&lines[0].h>hMed*1.4&&!lines[0].chord){title=lines[0].text.trim();start=1}
  // entries: pair {lyr, ch:[{i,t}]} | raw text | '' (blank)
  const ent=[];const isLab=t=>/^\[.*\]$/.test(t.trim())||!!headerOf(t.trim());
  for(let i=start;i<lines.length;i++){const L=lines[i];
    if(i>start&&lines[i-1].y-L.y>base*1.7&&ent.length&&ent[ent.length-1]!=='')ent.push('');
    if(L.chord){const N=lines[i+1];
      if(N&&!N.chord&&L.y-N.y<base*2.3&&N.ch.length&&!isLab(N.text)){
        const xs=N.ch.map(c=>c.x),cw=(N.ch.length>1?(xs[xs.length-1]-xs[0])/(N.ch.length-1):5)||5;const ch=[];
        for(const t of L.toks){let lo=0,hi=xs.length-1;while(lo<hi){const m=(lo+hi)>>1;if(xs[m]<t.x-0.5)lo=m+1;else hi=m}
          let col=lo;if(t.x>xs[xs.length-1]+3)col=xs.length+Math.max(1,Math.round((t.x-xs[xs.length-1])/cw));ch.push({i:col,t:t.t})}
        ent.push({lyr:N.text,ch});i++;continue}
      ent.push(L.toks.map(t=>t.t).join('  '));continue}
    const tk=L.toks.map(t=>t.t);const lab=tk.length>1&&tk.slice(1).every(t=>parseChord(t))&&/^[A-Za-zÁÉÍÓÚáéíóú]{3,}$/.test(tk[0])&&!parseChord(tk[0]);
    if(isLab(L.text)||lab||!/[a-záéíóúñ]/i.test(L.text))ent.push(lab?tk[0]+'  '+tk.slice(1).join('  '):L.text);else ent.push({lyr:L.text,ch:[]})}
  // lines that the PDF only wrapped (next one starts in lowercase) are joined, then cut again at the phrases
  const KEEP=/^(ti|tu|tú|tus|te|dios|señor|jesús|jesus|cristo|espíritu|santo|padre|rey|él|su|sus|lord|god|you|your|he|his|i|holy|spirit|king|me)$/i;
  const FUNC=/^(de|del|a|al|en|y|e|o|que|con|por|para|el|la|los|las|mi|mis|un|una|se|lo|le|the|to|of|and|my|in|on|a|an|is|for|with|no|tan|muy|más)$/i;
  const outE=[];
  for(let k=0;k<ent.length;k++){let e=ent[k];
    if(typeof e!=='object'){outE.push(e);continue}
    let lyr=e.lyr.replace(/\s+,/g,',').replace(/,(?=\S)/g,', '),ch=e.ch.slice();
    while(typeof ent[k+1]==='object'&&/^[a-záéíóúñ¿¡]/.test(ent[k+1].lyr.trim())){const n=ent[++k];const off=lyr.length+1;
      ch=ch.map(c=>c.i>=lyr.length?Object.assign({},c,{i:Math.min(c.i,lyr.length)}):c);lyr+=' '+n.lyr;n.ch.forEach(c=>ch.push({i:c.i+off,t:c.t}))}
    // phrase cuts
    const words=[];lyr.replace(/\S+/g,(w,at)=>{words.push({w,at})});const cuts=[0];
    for(let w=1;w<words.length;w++){const prev=words[w-1].w,cur=words[w].w,segLen=words[w].at-cuts[cuts.length-1];
      const punct=/[,.;:!?]$/.test(prev),cap=/^[A-ZÁÉÍÓÚÑ¿¡]/.test(cur)&&!KEEP.test(cur.replace(/[^\wáéíóúñ]/gi,''))&&!FUNC.test(prev.replace(/[^\wáéíóúñ]/gi,''));
      const restLen=lyr.length-words[w].at;
      if((punct||cap)&&segLen>=14&&restLen>=10)cuts.push(words[w].at)}
    cuts.push(lyr.length+1);
    for(let c=0;c<cuts.length-1;c++){const a=cuts[c],b=cuts[c+1],last=c===cuts.length-2;const seg=lyr.slice(a,b).trim();
      const cs=ch.filter(x=>x.i>=a&&(x.i<b||last)).map(x=>({i:x.i-a,t:x.t}));
      let line='';for(const x of cs){let col=x.i;if(line.length&&col<line.length+1)col=line.length+1;line=line.padEnd(col)+x.t}
      if(line.trim())outE.push(line.replace(/\s+$/,''));outE.push(seg)}}
  const out=outE;
  return {text:(title?title+'\n':'')+out.join('\n'),title}}
G.Atril={pdfToText,tidy,junkLine,splitGlued,stdLabel,inlineLabel,annLine,melLine,trMel,parseChord,chordStr,trChord,useFlats,trKey,keyInfo,keyName,KEY_MAJ,KEY_MIN,chordLine,headerOf,clean,parseSong,detectKey,buildBlocks,pairSong,normRep,spellKey,beatsOff,chordRows,keyShift,transposeBody,guessLang,adoptChords,segs,layoutPages,parseSetText,matchSong,norm,isMinor};
})(typeof window!=='undefined'?window:globalThis);
