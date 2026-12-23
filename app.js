{
const $=i=>document.getElementById(i);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PLAY='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>',STOP='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',LOCK='<svg viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="나만 보기"><path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10zm3 0h6V7a3 3 0 0 0-6 0z"/></svg>';

// 카테고리 정의: [이름, 비공개 여부, 입력 칸들]. 입력 칸: [저장 이름, 표시 이름, 종류]
const KIND={
scenarios:{n:'시나리오',f:[['summary','한 줄 소개'],['body','내용 ("장면"으로 시작하는 줄은 소제목이 돼요)','long']]},
characters:{n:'캐릭터',name:'이름 (예: 서무관_v01)',group:1,pics:1,f:[['role','역할'],['nature','성격'],['look','생김새'],['prompt','사용한 프롬프트 (방문자에게는 앞 3분의 1만 보여요)','area']]},
backgrounds:{n:'배경',name:'이름',pics:1,f:[['when','시간과 장소'],['look','구성'],['prompt','사용한 프롬프트 (방문자에게는 앞 3분의 1만 보여요)','area']]},
films:{n:'완성본',f:[['url','유튜브 링크','url'],['length','영상 길이 (예: 3:42)'],['summary','작품 설명','area'],['note','제작 기록 (방문자에게도 보여요)','area']]},
bgm:{n:'BGM',lock:1,file:['MP3 파일','audio/mpeg,.mp3'],f:[['mood','분위기'],['source','출처와 라이선스']]},
skills:{n:'스킬',lock:1,file:['스킬 파일',''],f:[['summary','언제 쓰는 스킬인지'],['body','사용법','area'],['prompt','예시 프롬프트','area']]}};
const PICS=20,LIMIT=1024**3,MAX=25*1024**2,PICMAX=50*1024**2;
const{owner:OWNER='',site:SITE,vault:VAULT}=window.SITE||{},RAW=OWNER&&`https://raw.githubusercontent.com/${OWNER}/${SITE}/HEAD/`;
let key='',who=null,store={},ready=false;const local={}; // local: 방금 올린 파일의 임시 주소
let items=[],links=[],me=false,editing=null,dirty=false,busy=false,tt;
let bag=[]; // 올리기 창에서 고른 그림이나 곡: 저장된 것은 {path,thumb,label}, 새 것은 {file,url,label}
const audio=new Audio();let playing=null;

const of=k=>items.filter(x=>x.kind===k),get=id=>items.find(x=>x.id===id);
const day=d=>{const[y,m,n]=d.split('-');return `${y}. ${+m}. ${+n}.`};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const tube=u=>(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?![\w-])/.exec((u||'').trim())||[])[1];
const hid=x=>!!(KIND[x.kind].lock||x.draft); // 비공개 보관함에만 두는 자료
const pub=p=>local[p]||(me?RAW:'')+p;
const toast=m=>{$('toast').textContent=m;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,4500)};
const why=e=>{const m=String(e?.message||e),t=e?.status;
if(t===401)return '열쇠가 맞지 않거나 기간이 끝났어요. 로그아웃한 뒤 새 열쇠로 들어와 주세요.';
if(e?.wait||t===429)return 'GitHub에 짧은 시간 동안 너무 많이 요청했어요. 잠시 뒤 다시 해주세요.';
if(t===403||t===404)return '이 열쇠로는 저장할 수 없어요. 열쇠에 두 보관함의 Contents 읽기와 쓰기 권한이 있는지 확인해 주세요.';
if(t===413)return '파일이 너무 커요.';if(t===409||t===422)return 'GitHub가 저장을 받아주지 않았어요. 잠시 뒤 다시 해주세요.';if(t>=500)return 'GitHub에 잠시 문제가 있어요. 조금 뒤 다시 해주세요.';
if(/fetch|network/i.test(m))return '인터넷이나 GitHub에 연결하지 못했어요. 잠시 뒤 다시 해주세요.';return /^[가-힣"\d]/.test(m)?m:'문제가 생겼어요: '+m};

const pics=x=>x.info.images||(x.file_path?[{path:x.file_path,thumb:x.thumb_path,label:''}]:[]);
// ---- 화면 조각 ----
const img=(x,big)=>{const v=x.kind==='films'&&tube(x.info.url),s=v?`https://i.ytimg.com/vi/${v}/${big?'maxresdefault':'hqdefault'}.jpg`:x.file_path&&pub(big?x.file_path:x.thumb_path||x.file_path);
return s?`<img src="${esc(s)}" alt="" loading="${big?'eager':'lazy'}"${big&&v?` data-small="https://i.ytimg.com/vi/${v}/hqdefault.jpg"`:''}>`:''};
const card=x=>`<a href="#item-${x.id}"><div class="pic">${img(x)}${x.info.length?`<span class="len">${esc(x.info.length)}</span>`:''}</div><h3>${esc(x.title)}</h3><p class="sub">${esc(x.kind==='films'?day(x.made_on):x.info.role||x.info.when)}</p></a>`;
const row=x=>`<a class="row" href="#item-${x.id}"><div><h2>${esc(x.title)}</h2><p class="sub">${esc(x.info.summary)}</p></div><span class="sub">${x.draft?'임시저장, 나만 보임':day(x.made_on)}</span></a>`;
const own=x=>me?`<div class="own">${x.kind==='bgm'?`<button class="btn" data-song="${x.id}">내려받기</button>`:''}<button class="btn" data-edit="${x.id}">수정</button><button class="btn" data-del="${x.id}">삭제</button></div>`:'';
const track=x=>`<div class="track"><button class="rnd" data-play="${x.id}" aria-pressed="false" aria-label="${esc(x.title)} 듣기">${PLAY}</button><div><h3>${esc(x.title)}</h3><p class="sub">${esc([x.info.mood,x.info.source&&'출처: '+x.info.source].filter(Boolean).join(', '))}</p><input class="seek" type="range" min="0" max="1000" value="0" aria-label="${esc(x.title)} 재생 위치" disabled></div><span class="sub">${esc(x.info.length)}</span>${own(x)}</div>`;
const prompt=x=>x.info.prompt?`<h2 class="small">${x.kind==='skills'?'예시 프롬프트':'사용한 프롬프트'}</h2><pre>${esc(x.info.prompt)}${x.info.more&&!me?'...':''}</pre>${!x.info.more?'':me?'<p class="sub" style="margin-bottom:12px">방문자에게는 앞 3분의 1만 보여요.</p>':'<p class="sub">프롬프트는 일부만 공개해요.</p>'}${x.info.more&&!me?'':`<button class="btn" data-copy="${x.id}">프롬프트 복사</button>`}`:'';
const skill=x=>{const v=x.info.versions||[];return `<details class="skill" id="s-${x.id}"><summary><h2>${esc(x.title)}</h2> <span class="sub">${v[0]?'버전 '+v[0].v:''}</span><p class="sub">${esc(x.info.summary)}</p></summary>${x.info.body?`<h3>사용법</h3><p class="text">${esc(x.info.body)}</p>`:''}${prompt(x)}${v.length?`<h2 class="small">버전 기록</h2>${v.map((y,i)=>`<div class="ver"><div>버전 ${y.v}, ${day(y.at)}<p class="sub">${esc(y.note)}</p></div><button class="btn" data-down="${x.id}" data-i="${i}">내려받기</button></div>`).join('')}`:''}${own(x)}</details>`};
const DRAW={scenarios:row,characters:card,backgrounds:card,films:card,bgm:track,skills:skill},BOX={characters:'cast',backgrounds:'films duo',films:'films'};
const box=(k,l)=>`<div class="${BOX[k]||''}" data-list>${l.map(DRAW[k]).join('')}</div>`;
const empty=k=>`<div class="empty"><h2>아직 올린 ${k==='films'?'작품이':'자료가'} 없어요</h2>${me?`<button class="btn main" data-add="${k}">${KIND[k].n} 올리기</button>`:''}</div>`;
// 캐릭터 폴더: 같은 폴더 이름(info.group)을 가진 자료를 한 칸으로 묶어 보여준다
const inside=g=>of('characters').filter(x=>g&&x.info.group===g).sort((a,b)=>a.title.localeCompare(b.title,'ko',{numeric:true}));
const groups=()=>[...new Set(of('characters').map(x=>x.info.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
const link=g=>'#group-'+encodeURIComponent(g),up=x=>x.info.group?link(x.info.group):'#'+x.kind;
const folder=g=>{const l=inside(g);return `<a class="fold" href="${esc(link(g))}"><div class="pic">${img(of('characters').find(x=>x.info.group===g))}</div><h3>${esc(g)}</h3><p class="sub">${l.length}개</p><span hidden>${l.map(x=>esc(x.title)).join(' ')}</span></a>`};
const people=()=>{const seen=new Set;return of('characters').map(x=>{const g=x.info.group;if(!g)return card(x);if(seen.has(g))return '';seen.add(g);return folder(g)}).join('')};
const shelf=g=>{const l=inside(g);return l.length?`<div class="wrap page"><a class="back" href="#characters">캐릭터 목록으로</a><h1 tabindex="-1">${esc(g)}</h1>${me?`<div class="own"><button class="btn" data-into="${esc(g)}">이 폴더에 올리기</button><button class="btn" data-rename="${esc(g)}">폴더 이름 바꾸기</button></div>`:''}<div class="cast" style="margin-top:28px">${l.map(card).join('')}</div></div>`:null};
const here=()=>{const h=location.hash.slice(1);if(!h.startsWith('group-'))return null;try{return decodeURIComponent(h.slice(6))}catch{return ''}};
const listing=k=>`<div class="wrap page"><h1 tabindex="-1">${KIND[k].n}</h1>${of(k).length?`<div class="find"><input id="q" type="search" placeholder="${KIND[k].n} 검색" aria-label="${KIND[k].n} 검색"></div>${k==='characters'?`<div class="cast" data-list>${people()}</div>`:box(k,of(k))}<p id="none" class="sub" hidden>찾는 자료가 없어요. 다른 단어로 검색해 보세요.</p>`:empty(k)}</div>`;
const ART={gate:'gate.webp',l:'door-l.webp',r:'door-r.webp',wood:'wood.webp',logs:'logs.webp'};
// 황천문: 그림(gate)과 떼어낸 문짝(door-l, door-r)을 겹쳐 놓고, 메뉴를 누르면 문이 열리며 들어간다.
const gate=()=>`<div class="yard"><div class="stage" id="stage"><div class="art"><img class="pic0" src="${ART.gate}" alt=""><div class="void"><i></i></div><img class="leaf dl" src="${ART.l}" alt=""><img class="leaf dr" src="${ART.r}" alt=""><h1 tabindex="-1" aria-label="황천문"><span>황</span><span>천</span><span>문</span></h1><img class="logs" src="${ART.logs}" alt=""></div><nav class="ways" aria-label="들어가기">${[['films','작품보기'],['scenarios','시나리오'],['characters','캐릭터'],['backgrounds','배경']].map(([k,n])=>`<a href="#${k}"${k==='films'?' class="big"':''} style="--wood:url('${ART.wood}')"><span>${n}</span></a>`).join('')}</nav></div><svg style="position:absolute;width:0;height:0;pointer-events:none" aria-hidden="true"><filter id="worn" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4" result="a"/><feDisplacementMap in="SourceGraphic" in2="a" scale="2" result="b"/><feTurbulence type="fractalNoise" baseFrequency=".32 .1" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 7.1" result="c"/><feComposite in="b" in2="c" operator="in"/></filter></svg></div>`;
let going=null;
const arrive=()=>{if(!going)return;const{v,t}=going;going=null;clearTimeout(t);document.documentElement.classList.remove('entering');$('app').classList.add('arrive');v.classList.add('out');setTimeout(()=>{v.remove();$('app').classList.remove('arrive')},950)};
const enter=k=>{if(going)return;if(matchMedia('(prefers-reduced-motion:reduce)').matches){location.hash=k;return}
const v=document.createElement('div');v.className='veil';v.innerHTML='<i></i><b></b>';const q=document.querySelector('.void').getBoundingClientRect();v.style.setProperty('--x',q.x+q.width/2+'px');v.style.setProperty('--y',q.y+q.height/2+'px');document.body.append(v);$('stage').classList.add('go');document.documentElement.classList.add('entering');
const pass=()=>{location.hash=k};going={v,t:setTimeout(pass,1750)};v.onclick=pass};
document.addEventListener('click',e=>{const a=e.target.closest?.('.ways a');if(!a||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();enter(a.getAttribute('href').slice(1))});
// 새 화면이 어둠 뒤에서 다 그려진 다음에 걷어낸다
addEventListener('hashchange',()=>{if(going)requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(arrive,60)))});
const home=gate;
const gallery=x=>{const p=pics(x);if(!p.length)return '';const many=p.length>1;
return `<div class="gal"><div class="reel" tabindex="${many?0:-1}" aria-label="${esc(x.title)} 그림 ${p.length}장">${p.map((y,i)=>`<figure><img src="${esc(pub(y.path))}" alt="${esc(y.label||x.title)}" loading="${i?'lazy':'eager'}">${y.label||me?`<figcaption>${y.label?`<span>${esc(y.label)}</span>`:''}${me?`<button class="btn" data-pic="${x.id}" data-i="${i}">${raws()[y.path]?'원본 받기':'줄인 그림 PNG로 받기'}</button>`:''}</figcaption>`:''}</figure>`).join('')}</div>${many?`<div class="turn"><button class="btn" data-turn="-1" aria-label="이전 그림">이전</button><span class="sub"><b class="now">1</b> / ${p.length}</span><button class="btn" data-turn="1" aria-label="다음 그림">다음</button></div><div class="thumbs">${p.map((y,i)=>`<button data-go="${i}"${i?'':' aria-current="true"'} aria-label="${esc(y.label||i+1+'번째 그림')}"><img src="${esc(pub(y.thumb||y.path))}" alt="" loading="lazy"></button>`).join('')}</div>`:''}</div>`};
const slide=(g,i)=>{const q=g.querySelector('.reel');q.scrollTo({left:i*q.clientWidth,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
const at=g=>{const q=g.querySelector('.reel');return Math.round(q.scrollLeft/q.clientWidth)};
const script=t=>(t||'').split(/\n+/).filter(l=>l.trim()).map(l=>/^\s*(#|장면)/.test(l)?`<h2>${esc(l.replace(/^\s*#+\s*/,''))}</h2>`:`<p>${esc(l)}</p>`).join('');
const facts=a=>{const b=a.filter(x=>x[1]);return b.length?`<dl>${b.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`:''};
const usedIn=x=>{const l=links.filter(y=>y.item_id===x.id).map(y=>get(y.film_id)).filter(Boolean);return l.length?`<section><h2 style="margin-bottom:18px">${x.kind==='characters'?'출연작':'사용한 작품'}</h2>${box('films',l)}</section>`:''};
const detail=x=>{const i=x.info,back=x.info.group?`<a class="back" href="#characters">캐릭터</a><span class="sub" aria-hidden="true"> › </span><a class="back" href="${esc(up(x))}">${esc(x.info.group)}</a>`:`<a class="back" href="#${x.kind}">${KIND[x.kind].n} 목록으로</a>`,h=`<h1 tabindex="-1">${esc(x.title)}</h1>`,w=b=>`<div class="wrap page">${b}</div>`;
if(x.kind==='characters')return w(`${back}<div class="two char" style="margin-top:12px"><div>${gallery(x)}</div><div>${h}${facts([['역할',i.role],['성격',i.nature],['생김새',i.look]])}${prompt(x)}${own(x)}</div></div>${usedIn(x)}`);
if(x.kind==='backgrounds')return w(`${back}${h}<div class="full">${gallery(x)}</div><div class="two"><div>${facts([['시간과 장소',i.when],['구성',i.look]])}${own(x)}</div><div>${prompt(x)}</div></div>${usedIn(x)}`);
if(x.kind==='scenarios')return w(`${back}${h}<p class="sub" style="margin-top:10px">${x.draft?'임시저장, 나만 보임. ':''}${esc(i.summary)}</p>${own(x)}<article class="script">${script(i.body)}</article>${usedIn(x)}`);
if(x.kind!=='films')return null;
const l=links.filter(y=>y.film_id===x.id).map(y=>get(y.item_id)).filter(Boolean),v=tube(i.url);
return w(`${back}${h}<p class="sub" style="margin-top:8px">${esc([day(x.made_on),i.length&&'길이 '+i.length].filter(Boolean).join(' '))}</p><div class="two"><div>${v?`<button class="play" data-tube="${v}" aria-label="${esc(x.title)} 재생">${img(x,1)}<i>${PLAY}</i></button>`:'<p>영상 링크가 없어요.</p>'}<p class="text" style="margin-top:20px">${esc(i.summary)}</p>${i.note?`<h2 class="small">제작 기록</h2><p class="sub text">${esc(i.note)}</p>`:''}${own(x)}</div><div class="side">${['characters','backgrounds','scenarios','bgm','skills'].map(k=>{const a=l.filter(y=>y.kind===k);return a.length?`<div><h2>${k==='characters'?'등장 캐릭터':k==='scenarios'?'시나리오':'사용한 '+KIND[k].n}${KIND[k].lock?' (나만 보임)':''}</h2>${a.map(y=>`<a class="link" href="#${KIND[k].lock?k:'item-'+y.id}">${y.file_path&&!KIND[k].lock?`<span>${img(y)}</span>`:''}<span>${esc(y.title)}</span></a>`).join('')}</div>`:''}).join('')}</div></div>`)};

const draw=focus=>{stop();let h=location.hash.slice(1)||'home',x=h.startsWith('item-')&&get(h.slice(5)),g=here(),k=x?x.kind:g!==null?'characters':h;
if(KIND[k]?.lock&&!me){h=k='home';x=null}
const lost=g!==null&&!inside(g).length;$('app').innerHTML=x&&detail(x)||g!==null&&shelf(g)||(KIND[k]&&!lost?listing(k):lost||h.startsWith('item-')?'<div class="wrap page"><h1 tabindex="-1">자료를 찾을 수 없어요</h1><p style="margin:16px 0">삭제됐거나 볼 수 없는 자료예요.</p><a class="btn" href="#home">첫 화면으로</a></div>':home());
const atHome=!x&&!KIND[k]&&!h.startsWith('item-');
$('nav').innerHTML=Object.entries(KIND).filter(([,c])=>c.lock?me:!atHome).map(([a,c])=>`<a href="#${a}"${a===k?' aria-current="page"':''}>${a==='films'?'작품보기':c.n}${c.lock?LOCK:''}</a>`).join('');
$('add').hidden=!me;$('login').textContent=me?'로그아웃':'로그인';$('login').hidden=false;
const mb=n=>(used(n)/1024**2).toFixed(1)+'MB';$('usage').textContent=me?`공개 ${mb(SITE)}, 비공개 ${mb(VAULT)} 사용. 각각 1024MB까지${Math.max(used(SITE),used(VAULT))>LIMIT*.8?'. 거의 찼어요.':''}`:'';
if(focus){scrollTo(0,0);document.querySelector('h1')?.focus({preventScroll:true})}};

// ---- GitHub 저장소 ----
// 공개 자료는 사이트 보관함(SITE), BGM·스킬·임시저장은 비공개 보관함(VAULT)에 둔다.
// 저장할 때마다 파일과 목록(data.json)을 커밋 하나로 묶어, 중간에 끊겨도 반쪽만 남지 않는다.
const LIST='data.json',blank=()=>({items:[],links:[]});
const api=async(path,o={})=>{const r=await fetch('https://api.github.com'+path,{method:o.method||'GET',cache:'no-store',headers:{Authorization:'Bearer '+key,Accept:o.raw?'application/vnd.github.raw+json':'application/vnd.github+json'},body:o.body&&JSON.stringify(o.body)});
if(!r.ok){const m=await r.json().catch(()=>({}));throw Object.assign(Error(m.message||'HTTP '+r.status),{status:r.status,wait:r.headers.get('x-ratelimit-remaining')==='0'||/rate limit/i.test(m.message||'')})}return o.raw?r.blob():r.json()};
const at_=n=>`/repos/${OWNER}/${n}`;
const info_=async n=>{const m=await api(at_(n));if(n===VAULT&&!m.private)throw Error('비공개 보관함이 공개로 되어 있어요. GitHub에서 비공개(Private)로 바꾼 뒤 다시 해주세요.');return m};
const look=async(n,m)=>{let head;try{head=(await api(`${at_(n)}/git/ref/heads/${m.default_branch}`)).object.sha}catch(e){if(e.status===404||e.status===409)return{m,head:null,files:new Map,data:blank()};throw e}
const root=(await api(`${at_(n)}/git/commits/${head}`)).tree.sha,t=await api(`${at_(n)}/git/trees/${root}?recursive=1`);
const files=new Map(t.tree.filter(f=>f.type==='blob').map(f=>[f.path,f])),l=files.get(LIST);
return{m,head,root,files,data:l?JSON.parse(await(await api(`${at_(n)}/git/blobs/${l.sha}`,{raw:1})).text()):blank()}};
const found=n=>api(`${at_(n)}/contents/${LIST}`,{method:'PUT',body:{message:'보관함 준비',content:btoa(JSON.stringify(blank())),author:who,committer:who}});
// 빈 보관함은 파일을 받지 못하므로 첫 파일 전에 목록부터 만든다
const prep=async n=>{if(store[n].head)return;const m=await info_(n);if(!(await look(n,m)).head)await found(n);store[n]=await look(n,m)};
const commit=async(n,{edit,puts=[],drops=[]})=>{const m=await info_(n);
for(let i=0;;i++){const s=await look(n,m);
if(!s.head){if(i>2)throw Error('보관함을 준비하지 못했어요. 잠시 뒤 다시 해주세요.');await found(n);continue}
const d=edit(structuredClone(s.data));
if(n===SITE&&(d.items.some(hid)||puts.some(p=>!/^files\/(characters|backgrounds)\//.test(p.path))))throw Error('비공개 자료가 공개 보관함에 들어가려고 해서 멈췄어요.');
const gone=drops.filter(p=>s.files.has(p)),entry=x=>({mode:'100644',type:'blob',...x});
const tree=await api(`${at_(n)}/git/trees`,{method:'POST',body:{base_tree:s.root,tree:[entry({path:LIST,content:JSON.stringify(d,null,1)}),...puts.map(p=>entry({path:p.path,sha:p.sha})),...gone.map(p=>entry({path:p,sha:null}))]}});
const c=await api(`${at_(n)}/git/commits`,{method:'POST',body:{message:'자료 정리',tree:tree.sha,parents:[s.head],author:who,committer:who}});
try{await api(`${at_(n)}/git/refs/heads/${m.default_branch}`,{method:'PATCH',body:{sha:c.sha,force:false}})}
catch(e){if((e.status===422||e.status===409)&&i<4){await new Promise(r=>setTimeout(r,400*(i+1)));continue}throw e} // 다른 기기가 먼저 저장했으면 최신 목록에 다시 얹는다
puts.forEach(p=>s.files.set(p.path,p));gone.forEach(p=>s.files.delete(p));store[n]={...s,head:c.sha,root:tree.sha,data:d};return}};
const b64=b=>new Promise((y,n)=>{const f=new FileReader;f.onload=()=>y(f.result.slice(f.result.indexOf(',')+1));f.onerror=()=>n(f.error);f.readAsDataURL(b)});
const send=async(k,blob,ext)=>{const n=KIND[k]&&!KIND[k].lock?SITE:VAULT;await prep(n);const path=`files/${k}/${crypto.randomUUID()}.${ext}`,{sha}=await api(`${at_(n)}/git/blobs`,{method:'POST',body:{content:await b64(blob),encoding:'base64'}});local[path]=URL.createObjectURL(blob);return{path,sha,size:blob.size}};
const used=n=>{const s=store[n];return s?Math.max((s.m.size||0)*1024,[...s.files.values()].reduce((a,f)=>a+(f.size||0),0)):0};
// 같은 자료가 양쪽에 있으면(옮기다 끊긴 경우) 공개된 쪽을 보여준다
const sync=()=>{const a=store[SITE].data,b=store[VAULT]?.data||blank(),seen=new Set(a.items.map(x=>x.id));
const f=fulls();items=[...a.items.map(x=>x.info.more&&f[x.id]!==undefined?{...x,info:{...x.info,prompt:f[x.id]}}:x),...b.items.filter(x=>!seen.has(x.id))].sort((x,y)=>y.made_on.localeCompare(x.made_on)||y.created_at.localeCompare(x.created_at));
links=[...new Map([...a.links,...b.links].map(l=>[l.film_id+l.item_id,l])).values()]};
const has=(n,id)=>store[n].data.items.some(x=>x.id===id);
// 자료 하나를 제자리에 저장하고, 반대쪽에 남은 것을 정리한다. want: 작품에 연결할 자료들
const keep=async(rec,{want,puts,drops}={})=>{const to=hid(rec)?VAULT:SITE,from=to===SITE?VAULT:SITE,mk=y=>({film_id:rec.id,item_id:y});
const move=want?[]:store[from].data.links.filter(l=>l.item_id===rec.id),here=want?.filter(y=>!hid(get(y))),there=want?.filter(y=>hid(get(y)));
await commit(to,{puts,drops,edit:d=>{const i=d.items.findIndex(x=>x.id===rec.id),y=to===SITE?open_(rec):rec;i<0?d.items.push(y):d.items[i]=y;
if(want)d.links=[...d.links.filter(l=>l.film_id!==rec.id),...here.map(mk)];else d.links.push(...move.filter(l=>!d.links.some(o=>o.film_id===l.film_id&&o.item_id===l.item_id)));return d}});
editing=rec;const had=store[from].data.links.filter(l=>l.film_id===rec.id).map(l=>l.item_id).sort().join();
if(has(from,rec.id)||move.length||want&&had!==[...there].sort().join())try{await commit(from,{edit:d=>{d.items=d.items.filter(x=>x.id!==rec.id);d.links=want?[...d.links.filter(l=>l.film_id!==rec.id),...there.map(mk)]:d.links.filter(l=>l.item_id!==rec.id);return d}})}
catch(e){sync();throw Error((to===VAULT?'임시저장은 했지만 공개된 글을 내리지 못해서 아직 공개 상태예요. ':'자료는 저장했지만 마무리하지 못했어요. ')+'한 번 더 저장해 주세요. '+why(e))}};
const drop=async x=>{const n=has(SITE,x.id)?SITE:VAULT,o=n===SITE?VAULT:SITE,near=l=>l.film_id===x.id||l.item_id===x.id,edit=d=>({...d,items:d.items.filter(y=>y.id!==x.id),links:d.links.filter(l=>!near(l))});
const drops=[...new Set([x.file_path,x.thumb_path,...(x.info.versions||[]).map(v=>v.path),...pics(x).flatMap(p=>[p.path,p.thumb])].filter(Boolean))];
await commit(n,{edit,drops});if(has(o,x.id)||store[o].data.links.some(near))await commit(o,{edit});waste.push(...pics(x).map(p=>p.path));await vaultRaw([]);await hoard({[x.id]:undefined})};
const grab=async(n,p,type)=>local[p]||(local[p]=URL.createObjectURL(new Blob([await api(`${at_(n)}/contents/${p}`,{raw:1})],{type})));
const secret=(p,type)=>grab(VAULT,p,type);
// 프롬프트: 공개 목록에는 앞 3분의 1만 두고(info.more), 전문은 비공개 목록의 prompts에 둔다
const teaser=t=>{const a=[...(t||'')];if(a.length<3)return{prompt:t||'',more:false};let p=a.slice(0,Math.ceil(a.length/3)).join('');const w=p.search(/\s\S*$/);if(w>0&&p.length-w<=20)p=p.slice(0,w);return{prompt:p.replace(/[\s.…]+$/,''),more:true}};
const open_=x=>KIND[x.kind].pics?{...x,info:{...x.info,...teaser(x.info.prompt)}}:x;
const fulls=()=>store[VAULT]?.data.prompts||{};
const hoard=async m=>{const n=Object.entries(m).filter(([i,t])=>fulls()[i]!==t);if(n.length)await commit(VAULT,{edit:d=>{d.prompts={...d.prompts};for(const[i,t]of n)t===undefined?delete d.prompts[i]:d.prompts[i]=t;return d}})};
// 예전에 전문이 공개된 자료: 전문을 비공개로 옮긴 다음에만 공개 쪽을 줄인다
const conceal=async()=>{const m=Object.fromEntries(store[SITE].data.items.filter(x=>KIND[x.kind].pics&&!x.info.more&&teaser(x.info.prompt).more).map(x=>[x.id,x.info.prompt]));if(!Object.keys(m).length)return;
await hoard(m);await commit(SITE,{edit:d=>{d.items=d.items.map(x=>!x.info.more&&m[x.id]!==undefined&&m[x.id]===x.info.prompt?open_(x):x);return d}})};
// 그림 원본: 비공개 목록의 originals에 {공개 그림 경로: {path, name}}로 적어, 공개 목록에는 흔적이 남지 않는다
const raws=()=>store[VAULT]?.data.originals||{};
let waste=[]; // 지운 그림의 공개 경로. 원본 정리가 끝날 때까지 기억한다
const vaultRaw=async add=>{const cut=waste.filter(p=>raws()[p]);if(!add.length&&!cut.length){waste=[];return}
await commit(VAULT,{puts:add.map(a=>a.raw),drops:cut.map(p=>raws()[p].path),edit:d=>{d.originals={...d.originals};for(const p of cut)delete d.originals[p];for(const a of add)d.originals[a.sent[0].path]={path:a.raw.path,name:a.file.name};return d}});waste=[]};
// 줄인 그림은 WebP로 저장돼 있어, 받을 때 같은 크기의 PNG로 바꾼다
const givePng=async(url,name)=>{const i=new Image();i.src=url;await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);const b=await new Promise(r=>c.toBlob(r,'image/png'));if(!b)throw Error('PNG로 바꾸지 못했어요. 다시 눌러 주세요.');const u=URL.createObjectURL(b);give(u,name);setTimeout(()=>URL.revokeObjectURL(u),60000)};
const give=(url,name)=>{const a=document.createElement('a');a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click()};

// ---- 불러오기와 로그인 ----
const KEY='hwangcheonmun-key',box_=f=>{try{return f()}catch{return null}};
const forget=()=>{key='';me=false;store={};box_(()=>sessionStorage.removeItem(KEY));box_(()=>localStorage.removeItem(KEY))};
const enterOwner=async()=>{const u=await api('/user');if(u.login.toLowerCase()!==OWNER.toLowerCase())throw Error('이 열쇠는 사이트 주인의 것이 아니에요.');
who={name:u.login,email:`${u.id}+${u.login}@users.noreply.github.com`}; // 공개 기록에 실제 이메일이 남지 않게 한다
const got=await Promise.all([SITE,VAULT].map(async n=>{let m;try{m=await info_(n)}catch(e){throw e.status===404||e.status===403?Error(`이 열쇠로는 ${n===SITE?'사이트':'비공개'} 보관함을 볼 수 없어요. 열쇠를 만들 때 보관함 두 개를 모두 골랐는지 확인해 주세요.`):e}return[n,await look(n,m)]}));
store=Object.fromEntries(got);me=true;try{await conceal()}catch(e){console.error(e);setTimeout(()=>toast('예전 프롬프트를 아직 가리지 못했어요. '+why(e)),300)}};
const refresh=async focus=>{try{let note='';
if(key)try{await enterOwner()}catch(e){if(e.status!==401)throw e;forget();note=why(e).replace('로그아웃한 뒤 ','')}
if(!me){const r=await fetch(LIST,{cache:'no-cache'});if(!r.ok&&r.status!==404)throw Error('network');store={[SITE]:{data:r.ok?await r.json():blank()}}}
sync();ready=true;draw(focus);if(note)toast(note);return true
}catch(e){console.error(e);$('app').innerHTML=`<div class="wrap page"><h1 tabindex="-1">자료를 불러오지 못했어요</h1><p style="margin:16px 0">${esc(why(e))}</p><div class="own"><button class="btn" id="retry">다시 불러오기</button>${key?'<button class="btn" id="leave">로그아웃</button>':''}</div></div>`;$('retry').onclick=()=>refresh();if(key)$('leave').onclick=()=>{forget();refresh(true)};return false}};
$('login').onclick=async()=>{if(!me){$('lerr').textContent='';$('ldlg').showModal();return}forget();$('fields').innerHTML='';await refresh(true)};
$('ldlg').onclose=()=>{$('key').value=''};
$('lclose').onclick=()=>$('ldlg').close();
$('lform').onsubmit=async e=>{e.preventDefault();const b=$('lgo');if(b.disabled)return;b.disabled=true;b.textContent='확인하는 중';$('lerr').textContent='';key=$('key').value.trim();
try{await enterOwner();const save=$('keep').checked;box_(()=>(save?localStorage:sessionStorage).setItem(KEY,key));$('key').value='';sync();$('ldlg').close();draw()}
catch(x){forget();await refresh();$('lerr').textContent=x.status===401?'열쇠가 맞지 않거나 기간이 끝났어요.':why(x)}finally{b.disabled=false;b.textContent='들어가기'}};

// ---- 자료 올리기와 수정 ----
const field=([k,l,t],v)=>`<label>${l}${t==='area'||t==='long'?`<textarea id="f-${k}" rows="${t==='long'?12:4}">${esc(v)}</textarea>`:`<input id="f-${k}" type="${t==='url'?'url':'text'}" value="${esc(v)}"${t==='url'?' required placeholder="https://youtu.be/"':''}>`}</label>`;
const empty_bag=()=>{bag.forEach(p=>p.url&&URL.revokeObjectURL(p.url));bag=[]};
const drawBag=()=>{const u=$('bag');if(!u)return;const song=$('kind').value==='bgm';
u.innerHTML=bag.map((p,i)=>`<li>${song?'':`<img src="${esc(p.url||pub(p.thumb||p.path))}" alt="">`}<div><input id="b-${i}" data-label="${i}" maxlength="200" value="${esc(p.label)}" ${song?`aria-label="${i+1}번째 곡 제목" placeholder="곡 제목"`:`aria-label="${i+1}번째 그림 이름" placeholder="그림 이름 (예: 옆모습)"`}><div class="mv">${song?'':`${i?`<button type="button" class="btn" data-bag="first" data-i="${i}">대표로</button>`:'<span class="cover">대표 그림</span>'}<button type="button" class="btn" data-bag="up" data-i="${i}"${i?'':' disabled'}>앞으로</button><button type="button" class="btn" data-bag="down" data-i="${i}"${i<bag.length-1?'':' disabled'}>뒤로</button>`}<button type="button" class="btn" data-bag="del" data-i="${i}">빼기</button></div></div></li>`).join('')};
const take=list=>{const song=$('kind').value==='bgm',no=[];for(const f of list){
if(song?!(f.type==='audio/mpeg'||/\.mp3$/i.test(f.name)):!/^image\/(png|jpeg|webp)$/.test(f.type)){no.push(f.name+': 올릴 수 없는 형식이에요.');continue}
if(f.size>(song?MAX:PICMAX)){no.push(`${f.name}: ${song?25:50}MB보다 커요.`);continue}
if(!song&&f.size>MAX&&bag.length<PICS)no.push(`${f.name}: 25MB보다 커서 줄인 그림만 저장하고 원본은 보관하지 않아요.`);
if(!song&&bag.length>=PICS){no.push(`그림은 한 자료에 ${PICS}장까지예요. 나머지는 넣지 않았어요.`);break}
bag.push({file:f,url:song?'':URL.createObjectURL(f),label:song?f.name.replace(/\.[^.]+$/,'').slice(0,200):''});dirty=true}
$('ferr').textContent=no.join(' ');drawBag()};
$('fields').addEventListener('change',e=>{if(e.target.id==='f-file'&&$('bag')){take([...e.target.files]);e.target.value=''}});
$('fields').addEventListener('input',e=>{const i=e.target.dataset.label;if(i)bag[i].label=e.target.value});
$('fields').addEventListener('click',e=>{const b=e.target.closest('[data-bag]');if(!b||busy)return;const i=+b.dataset.i,a=b.dataset.bag,[p]=bag.splice(i,1),j={first:0,up:i-1,down:i+1}[a];
if(a==='del'){if(p.url)URL.revokeObjectURL(p.url)}else bag.splice(j,0,p);dirty=true;drawBag();(document.querySelector(`[data-bag="${a}"][data-i="${j??Math.min(i,bag.length-1)}"]:not(:disabled)`)||$('b-'+(j??0))||$('f-file')).focus()});
for(const t of['dragenter','dragover','dragleave','drop'])$('dlg').addEventListener(t,e=>{if(!e.dataTransfer?.types.includes('Files'))return;e.preventDefault();const d=$('drop');d?.classList.toggle('over',t==='dragenter'||t==='dragover');if(t==='drop'&&d&&!busy)take([...e.dataTransfer.files])});
let into='';const fields=()=>{const k=$('kind').value,c=KIND[k],x=editing;
$('vis').textContent=c.lock?'나만 볼 수 있어요.':'올리면 누구나 볼 수 있어요.';
empty_bag();if(c.pics&&x)bag=pics(x).map(p=>({...p}));
$('fields').innerHTML=(c.group?`<label>폴더 (캐릭터 이름, 예: 서무관)<input id="f-group" list="groups" maxlength="100" autocomplete="off" value="${esc(x?x.info.group:into)}"></label><datalist id="groups">${groups().map(g=>`<option value="${esc(g)}">`).join('')}</datalist><p class="sub" style="margin-top:6px">같은 폴더 이름을 적으면 한곳에 모여요. 비워 두면 폴더 없이 올라가요.</p>`:'')+(k==='bgm'&&!x?'':`<label>${c.name||'제목'}<input id="f-title" required maxlength="200" value="${esc(x?.title)}"></label>`)+(k==='films'||k==='scenarios'?`<label>제작일<input id="f-date" type="date" required value="${x?.made_on||today()}"></label>`:'')
+(c.file&&!(k==='bgm'&&!x)?`<label>${x?.file_path?c.file[0]+' 바꾸기 (선택)':c.file[0]}<input id="f-file" type="file"${c.file[1]?` accept="${c.file[1]}"`:''}${x?.file_path?'':' required'}></label>`:'')
+(c.pics?`<div class="drop" id="drop"><p>그림을 여기로 끌어다 놓거나</p><label class="btn">그림 고르기<input id="f-file" type="file" multiple accept="image/png,image/jpeg,image/webp"></label><p class="sub">PNG, JPG, WebP, 최대 ${PICS}장. 첫 번째 그림이 대표 그림이에요. 원본은 나만 받을 수 있게 따로 보관해요.</p></div><ul id="bag"></ul>`:'')
+(k==='bgm'&&!x?`<div class="drop" id="drop"><p>MP3를 여기로 끌어다 놓거나</p><label class="btn">곡 고르기<input id="f-file" type="file" multiple accept="audio/mpeg,.mp3"></label><p class="sub">여러 곡을 고르면 한 곡씩 따로 등록돼요. 분위기와 출처는 모두 같게 들어가요.</p></div><ul id="bag"></ul>`:'')
+(k==='skills'?'<label>이번 버전에서 바뀐 점<input id="f-change" placeholder="파일을 새로 올릴 때 기록돼요"></label>':'')
+c.f.map(f=>field(f,x?.info[f[0]])).join('')
+(k==='films'?['characters','backgrounds','scenarios','bgm','skills'].filter(a=>of(a).length).map(a=>`<fieldset><legend>${KIND[a].n} 연결</legend>${of(a).map(y=>`<label class="pick"><input type="checkbox" name="link" value="${y.id}"${x&&links.some(l=>l.film_id===x.id&&l.item_id===y.id)?' checked':''}><span>${esc(y.title)}</span></label>`).join('')}</fieldset>`).join(''):'');
$('draft').hidden=k!=='scenarios';$('save').textContent=k==='scenarios'?'게시':x?'저장':'올리기';$('ferr').textContent='';drawBag()};
$('kind').innerHTML=Object.entries(KIND).map(([k,c])=>`<option value="${k}">${c.n}</option>`).join('');$('kind').onchange=fields;
const open=(k,x=null,g='')=>{editing=x;into=g;dirty=false;$('kind').value=k;$('kind').disabled=!!x;$('dt').textContent=x?'자료 수정':'자료 올리기';fields();$('dlg').showModal()};
const shut=()=>{if(busy||dirty&&!confirm('저장하지 않은 내용이 있어요. 닫을까요?'))return;empty_bag();$('dlg').close()};
$('form').oninput=()=>{dirty=true};$('close').onclick=shut;$('dlg').oncancel=e=>{e.preventDefault();shut()};
$('add').onclick=()=>{const h=location.hash.slice(1),g=here(),x=h.startsWith('item-')&&get(h.slice(5));open(g!==null||x?.kind==='characters'?'characters':KIND[h]?h:x?x.kind:'scenarios',null,g||'')};
const shrink=async(f,max)=>{const b=await createImageBitmap(f),s=Math.min(1,max/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*s));c.height=Math.max(1,Math.round(b.height*s));c.getContext('2d').drawImage(b,0,0,c.width,c.height);b.close();
const o=await new Promise(r=>c.toBlob(r,'image/webp',.86));if(!o)throw Error('이미지를 바꾸지 못했어요.');return o};
const seconds=f=>new Promise(r=>{const a=new Audio(),u=URL.createObjectURL(f),d=v=>{clearTimeout(t);URL.revokeObjectURL(u);r(v)},t=setTimeout(()=>d(''),8000);a.onloadedmetadata=()=>d(isFinite(a.duration)?`${Math.floor(a.duration/60)}:${String(Math.floor(a.duration%60)).padStart(2,'0')}`:'');a.onerror=()=>d('');a.src=u});
const EXT={'image/webp':'webp','image/png':'png','image/jpeg':'jpg'};
$('form').onsubmit=async e=>{e.preventDefault();if(busy)return;
const x=editing,k=$('kind').value,c=KIND[k],f=$('bag')?null:$('f-file')?.files[0],draft=k==='scenarios'&&e.submitter?.id==='draft',label=$('save').textContent;
const bad=m=>{$('ferr').textContent=m};bad('');
const songs=k==='bgm'&&!x;
if(!songs&&!$('f-title').value.trim())return bad('제목을 적어주세요.');
if(c.pics&&!bag.length)return bad('그림을 한 장 이상 넣어주세요.');
if(songs&&!bag.length)return bad('MP3를 한 곡 이상 넣어주세요.');
if(songs&&bag.some(p=>!p.label.trim()))return bad('곡 제목을 모두 적어주세요.');
if(k==='films'&&!tube($('f-url').value))return bad('유튜브 영상 링크를 확인해 주세요. 영상의 공유 버튼에서 복사한 주소면 돼요.');
if(f&&f.size>MAX)return bad('파일 하나에 25MB까지만 올릴 수 있어요.');
if(x&&!x.draft&&draft&&!confirm('사이트에서는 내려가고 나만 볼 수 있게 돼요. 하지만 공개했던 내용은 GitHub의 예전 기록에 남아 있을 수 있어요. 계속할까요?'))return;
busy=true;$('save').disabled=$('draft').disabled=true;const say=m=>{$(draft?'draft':'save').textContent=m};say('저장하는 중');
const room=n=>{if(used(KIND[k].lock?VAULT:SITE)+n>LIMIT*.95)throw Error('무료 저장 공간이 거의 찼어요. 더 올리려면 정리가 필요해요.')};
const fresh_=y=>({id:crypto.randomUUID(),created_at:new Date().toISOString(),...y});
try{
const info={...(x?.info||{})};for(const[n]of c.f)info[n]=$('f-'+n).value.trim();if(c.group)info.group=$('f-group').value.trim().normalize('NFC');
if(songs){const n=bag.length;let i=0;room(bag.reduce((a,p)=>a+p.file.size,0));
for(const p of bag){say(`${++i} / ${n}곡 올리는 중`);p.sent??=await send(k,p.file,'mp3');p.len??=await seconds(p.file)}
say('저장하는 중');const made=bag.map(p=>(p.rec??=fresh_({}),{...p.rec,kind:k,title:p.label.trim(),draft:false,made_on:today(),file_path:p.sent.path,info:{...info,length:p.len}}));
await commit(VAULT,{puts:bag.map(p=>p.sent),edit:d=>{d.items=[...d.items.filter(y=>!made.some(z=>z.id===y.id)),...made];return d}});
dirty=false;empty_bag();$('dlg').close();sync();if(location.hash.slice(1)===k)draw();else location.hash=k;toast(`${n}곡을 저장했어요.`);return}
const rec={...(x||fresh_({})),kind:k,title:$('f-title').value.trim(),draft,info},puts=[];if($('f-date'))rec.made_on=$('f-date').value;else if(!x)rec.made_on=today();
let old=[];
if(c.pics){const fresh=bag.filter(p=>p.file),made=new Map;let sum=0;
for(const p of fresh.filter(p=>!p.sent)){say(`그림 줄이는 중 ${made.size+1} / ${fresh.length}`);try{const a=await shrink(p.file,1920),t=await shrink(p.file,720);made.set(p,[a,t]);sum+=a.size+t.size}catch{throw Error(`"${p.file.name}" 그림을 읽지 못했어요. 이 그림을 빼거나 다른 파일로 바꿔주세요.`)}}
room(sum);if(used(VAULT)+fresh.reduce((a,p)=>a+(p.raw||p.file.size>MAX?0:p.file.size),0)>LIMIT*.95)throw Error('비공개 보관함이 거의 차서 원본을 보관할 수 없어요. 정리가 필요해요.');let n=0;info.images=[];
for(const p of bag){let{path,thumb}=p;if(p.file){say(`그림 올리는 중 ${++n} / ${fresh.length}`);if(!p.sent){const[a,t]=made.get(p);p.sent=[await send(k,a,EXT[a.type]),await send(k,t,EXT[t.type])]}if(!p.raw&&p.file.size<=MAX)p.raw=await send('originals',p.file,EXT[p.file.type]);puts.push(...p.sent);[path,thumb]=p.sent.map(q=>q.path)}info.images.push({path,thumb,label:p.label.trim()})}
rec.file_path=info.images[0].path;rec.thumb_path=info.images[0].thumb;say('저장하는 중');
if(x){const keep=info.images.map(p=>p.path);old=pics(x).filter(p=>!keep.includes(p.path)).flatMap(p=>[p.path,p.thumb]).filter(Boolean)}}
if(f){room(f.size);say('파일 올리는 중');const q=await send(k,f,(/\.([a-z0-9]{1,8})$/i.exec(f.name)||[,'bin'])[1].toLowerCase());puts.push(q);rec.file_path=q.path;say('저장하는 중');
if(k==='bgm')info.length=await seconds(f);
if(k==='skills'){const v=info.versions||[];info.versions=[{v:(v[0]?.v||0)+1,note:$('f-change').value.trim(),at:today(),path:rec.file_path,name:f.name},...v]}
else if(x)old=[x.file_path].filter(Boolean)}
if(c.pics){info.more=teaser(info.prompt).more;await hoard({[rec.id]:info.more?info.prompt:undefined})}
await keep(rec,{puts,drops:old,want:k==='films'?[...document.querySelectorAll('[name=link]:checked')].map(y=>y.value):undefined});
if(c.pics){waste.push(...old);try{await vaultRaw(bag.filter(p=>p.raw))}catch(e){sync();throw Error('그림은 저장했지만 원본을 보관하지 못했어요. 한 번 더 저장해 주세요. '+why(e))}}
dirty=false;empty_bag();$('dlg').close();
const to=c.lock?k:'item-'+rec.id;sync();if(location.hash.slice(1)!==to)location.hash=to;else draw();
toast(draft?'임시저장했어요. 나만 볼 수 있어요.':c.lock?'저장했어요. 나만 볼 수 있어요.':'저장했어요. 방문자 화면에는 몇 분 뒤에 보여요.');
}catch(z){console.error(z);bad(why(z))}
finally{busy=false;$('save').disabled=$('draft').disabled=false;$('save').textContent=label;$('draft').textContent='임시저장'}};
const del=async x=>{if(busy||!confirm(`"${x.title}"을(를) 삭제할까요? 되돌릴 수 없어요.${hid(x)?'':' 공개했던 자료는 GitHub의 예전 기록에 남아 있을 수 있어요.'}`))return;
busy=true;toast('삭제하는 중');try{await drop(x);sync();const to=x.info.group&&inside(x.info.group).length?up(x):'#'+x.kind;if(location.hash===to)draw();else location.hash=to;toast('삭제했어요.')}catch(e){console.error(e);sync();draw();toast(why(e))}finally{busy=false}};
const rename=async g=>{if(busy)return;const n=window.prompt('폴더의 새 이름을 적어주세요.',g)?.trim().normalize('NFC');if(!n||n===g)return;if(n.length>100)return toast('폴더 이름은 100자까지예요.');
if(groups().includes(n)&&!confirm(`"${n}" 폴더가 이미 있어요. 두 폴더를 합칠까요?`))return;
busy=true;toast('이름을 바꾸는 중');try{await commit(SITE,{edit:d=>{for(const x of d.items)if(x.kind==='characters'&&x.info.group===g)x.info.group=n;return d}});sync();location.hash=link(n);toast('폴더 이름을 바꿨어요.')}catch(e){console.error(e);toast(why(e))}finally{busy=false}};

// ---- 듣기, 재생, 복사, 내려받기 ----
const stop=()=>{audio.pause();playing=null;document.querySelectorAll('[data-play][aria-pressed=true]').forEach(b=>{b.setAttribute('aria-pressed','false');b.innerHTML=PLAY;b.setAttribute('aria-label',b.getAttribute('aria-label').replace(/멈추기$/,'듣기'));const s=b.closest('.track').querySelector('.seek');s.value=0;s.disabled=true})};
const bar=()=>playing?.closest('.track').querySelector('.seek');
audio.ontimeupdate=()=>{const s=bar();if(s&&audio.duration)s.value=audio.currentTime/audio.duration*1000};audio.onended=()=>stop();audio.onerror=()=>{if(playing){stop();toast('음악을 재생하지 못했어요.')}};
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;try{
if(d.turn){const g=b.closest('.gal'),n=g.querySelectorAll('figure').length;slide(g,(at(g)+ +d.turn+n)%n)}if(d.go)slide(b.closest('.gal'),+d.go);
if(d.add)open(d.add);if(d.into)open('characters',null,d.into);if(d.rename)await rename(d.rename);if(d.edit){const x=get(d.edit);open(x.kind,x)}if(d.del)await del(get(d.del));
if(d.copy)try{await navigator.clipboard.writeText(get(d.copy).info.prompt);toast('프롬프트를 복사했어요.')}catch{toast('복사하지 못했어요. 글을 직접 선택해 주세요.')}
if(d.tube){const f=document.createElement('iframe');f.className='play';f.src=`https://www.youtube-nocookie.com/embed/${d.tube}?autoplay=1&rel=0`;f.title='영상';f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';b.replaceWith(f)}
if(d.down){const v=get(d.down).info.versions[d.i];give(await secret(v.path,'application/octet-stream'),v.name)}
if(d.song){const x=get(d.song);give(await secret(x.file_path,'audio/mpeg'),x.title+'.mp3')}
if(d.pic){const x=get(d.pic),p=pics(x)[d.i],o=raws()[p.path];b.disabled=true;try{o?give(await secret(o.path,'application/octet-stream'),o.name):await givePng(await grab(SITE,p.path,'image/webp'),`${x.title}${p.label?' '+p.label:''}.png`)}finally{b.disabled=false}}
if(d.play){const on=playing===b;stop();if(on)return;playing=b;b.setAttribute('aria-pressed','true');b.innerHTML=STOP;b.setAttribute('aria-label',b.getAttribute('aria-label').replace(/듣기$/,'멈추기'));const u=await secret(get(d.play).file_path,'audio/mpeg');if(playing!==b)return;audio.src=u;bar().disabled=false;await audio.play()}
}catch(x){if(x.name==='AbortError')return;console.error(x);if(d.play)stop();toast(why(x))}});
document.addEventListener('input',e=>{const t=e.target;if(t.className==='seek'&&t===bar()&&audio.duration)audio.currentTime=t.value/1000*audio.duration;
if(t.id==='q'){const q=t.value.trim().toLowerCase();let n=0;for(const x of document.querySelector('[data-list]').children){x.hidden=!x.textContent.toLowerCase().includes(q);n+=!x.hidden}$('none').hidden=n>0}});
document.addEventListener('scroll',e=>{const g=e.target.closest?.('.gal');if(!g||e.target.className!=='reel')return;const i=at(g);if(g.querySelector('.now')){g.querySelector('.now').textContent=i+1;g.querySelectorAll('[data-go]').forEach((b,j)=>j===i?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'))}},true);
// 유튜브 큰 썸네일이 없으면 작은 것으로 바꿈
const small=e=>{const t=e.target;if(t.dataset?.small&&(e.type==='error'||t.naturalWidth<=120)){t.src=t.dataset.small;delete t.dataset.small}};
document.addEventListener('load',small,true);document.addEventListener('error',small,true);
document.addEventListener('error',e=>{const t=e.target;if(t.tagName==='IMG'&&RAW&&t.src.startsWith(RAW))t.src=t.src.slice(RAW.length)},true);
addEventListener('hashchange',()=>{if(ready)draw(true)});
addEventListener('beforeunload',e=>{if(busy||$('dlg').open&&dirty)e.preventDefault()});

if(!OWNER)$('app').innerHTML='<div class="wrap page"><h1>아직 연결 전이에요</h1><p style="margin-top:16px">config.js에 GitHub 아이디를 넣으면 사이트가 열려요.</p></div>';
else{key=box_(()=>sessionStorage.getItem(KEY))||box_(()=>localStorage.getItem(KEY))||'';refresh()}
}
