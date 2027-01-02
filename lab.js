/* 자료 화면(returns.html, lab.html)이 함께 쓰는 도구 */
if(window.parent!==window){ try{
  const css=[...parent.document.querySelectorAll("style")].map(e=>(e.textContent.match(/@font-face\s*\{[^}]*\}/g)||[]).join("")).join("");
  document.head.insertAdjacentHTML("beforeend","<style>"+css+"</style>");
  document.documentElement.classList.toggle("dark",parent.isDarkNow());
}catch(e){} }
const API="https://mdd.dbjsh671.workers.dev", DAY=86400;
const $=i=>document.getElementById(i), col=i=>`var(--s${i+1})`, Q=new URLSearchParams(location.search);
const esc=s=>String(s).replace(/[<>&"]/g,c=>"&#"+c.charCodeAt(0)+";");
// 한 번 받은 기록은 앱이 켜져 있는 동안 10분간 다시 써요
const MEM=(()=>{try{ if(parent!==window) return parent.__lab||(parent.__lab={}) }catch(e){} return {}})();
async function yahoo(sym,iv,y0){
  const key=sym+iv+y0, hit=MEM[key]; if(hit&&Date.now()-hit.at<6e5) return hit.d;
  const u="https://query1.finance.yahoo.com/v8/finance/chart/"+encodeURIComponent(sym)+"?period1="+Date.UTC(y0,0,1)/1000+"&period2="+(Math.floor(Date.now()/36e5)*3600+DAY)+"&interval="+iv;
  for(let n=0;;n++){
    const ac=new AbortController(), to=setTimeout(()=>ac.abort(),25000);
    try{
      const r=await fetch(API+"/y?u="+encodeURIComponent(u),{signal:ac.signal}); if(!r.ok) throw new Error(sym+" "+r.status);
      const j=await r.json(), res=j.chart&&j.chart.result&&j.chart.result[0]; if(!res||!res.timestamp) throw new Error(sym+" 기록 없음");
      const ad=res.indicators.adjclose, d={ts:res.timestamp,c:(ad&&ad[0]&&ad[0].adjclose)||res.indicators.quote[0].close,off:res.meta&&res.meta.gmtoffset||0,cur:res.meta&&res.meta.currency||"USD",name:res.meta&&(res.meta.shortName||res.meta.longName)||sym};
      MEM[key]={at:Date.now(),d}; return d;
    }catch(e){ if(n||/ 404$/.test(e.message)) throw e.name==="AbortError"?new Error(sym+" 시간 초과"):e; await new Promise(f=>setTimeout(f,700)) }
    finally{ clearTimeout(to) }
  }
}
// 하루 값: {t:[날짜 번호], c:[배당 반영 값]}
async function daily(sym,y0){
  const d=await yahoo(sym,"1d",y0), t=[], c=[];
  d.ts.forEach((ts,i)=>{ if(!(d.c[i]>0)) return; const k=Math.floor((ts+d.off)/DAY); if(t[t.length-1]===k) c[c.length-1]=d.c[i]; else {t.push(k);c.push(d.c[i])} });
  return {t,c};
}
const mk=sec=>{const d=new Date(sec*1000); return d.getUTCFullYear()*12+d.getUTCMonth()};   // 월번호 = 연*12+월
const toMonths=d=>{const m={}; d.t.forEach((t,i)=>m[mk(t*DAY)]=d.c[i]); return m};
// 월말 값 {월번호: 값}. 월간 시각은 "그 달 1일 0시(현지)"인데 서머타임 때 1시간 어긋나서 2시간 여유를 둬요.
// 그래도 중간에 빈 달이 있으면 하루 기록으로 다시 계산해요.
async function monthly(sym,y0){
  const d=await yahoo(sym,"1mo",y0), m={};
  d.ts.forEach((ts,i)=>{ if(d.c[i]>0) m[mk(ts+d.off+7200)]=d.c[i] });
  const ks=Object.keys(m).map(Number); let gap=ks.length<2;
  for(let k=Math.min(...ks);k<Math.max(...ks);k++) if(!m[k]) gap=true;
  const out=gap?toMonths(await daily(sym,y0)):m;
  Object.defineProperty(out,"info",{value:{cur:d.cur,name:d.name}}); return out;
}
const pct=(x,d=1)=>{const a=Math.abs(x*100).toFixed(d); return (+a===0?"":x>0?"+":"−")+Number(a).toLocaleString("ko-KR",{minimumFractionDigits:d,maximumFractionDigits:d})+"%"};
const times=g=>(g<.095?g.toFixed(3):g<10?g.toFixed(1):Math.round(g).toLocaleString("ko-KR"));
const won=m=>{m=Math.round(m); const e=Math.floor(m/10000), r=m%10000; return (e?e.toLocaleString("ko-KR")+"억 ":"")+(r||!e?r.toLocaleString("ko-KR")+"만\u00a0":"")+"원"};   // 만 원 단위를 받아요
const dstr=t=>{const d=new Date(t*864e5); return `${d.getUTCFullYear()}.${d.getUTCMonth()+1}.${d.getUTCDate()}`};
const span=days=>{ if(days<45) return Math.round(days)+"일"; const m=Math.round(days/30.44), y=Math.floor(m/12); return (y?y+"년":"")+(y&&m%12?" ":"")+(m%12?m%12+"개월":"") };
const seg=(id,list,cur,fn)=>{ const b=$(id); b.innerHTML=list.map(([v,n])=>`<button type="button" data-v="${v}" aria-pressed="${String(v)===String(cur)}">${n}</button>`).join("");
  b.onclick=e=>{const x=e.target.closest("button"); if(!x) return; [...b.children].forEach(c=>c.setAttribute("aria-pressed",c===x)); fn(x.dataset.v)} };
const fail=(e,re)=>{ $("view").hidden=true; $("msg").hidden=false; $("msg").innerHTML="기록을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.<small>원인 코드: "+esc(String(e.message||e.name).slice(0,60))+"</small><button type=\"button\">다시 불러오기</button>"; $("msg").querySelector("button").onclick=re };
const busy=t=>{ $("view").hidden=true; $("msg").hidden=false; $("msg").textContent=t||"기록을 불러오는 중이에요…" };
const ready=()=>{ $("msg").hidden=true; $("view").hidden=false };
/* 선 그래프: series=[{n,c(색),p:[[x,y]…],w,dash}], o={x:[최소,최대],y:[최소,최대],log,yt:[눈금],yf,xt:[[x,글자]],read(x)} */
function lines(svg,series,o){
  const W=340,H=o.h||230,L=o.l||36,R=o.r||42,T=8,B=20,f=o.log?Math.log:v=>v,[x0,x1]=o.x,[a,b]=o.y.map(f);
  const X=x=>L+(x-x0)/(x1-x0)*(W-L-R), Y=v=>T+(b-f(v))/(b-a)*(H-T-B); let h="";
  svg.setAttribute("viewBox",`0 0 ${W} ${H}`);
  o.yt.forEach(v=>h+=`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L-5}" y="${Y(v)+3.5}" text-anchor="end">${o.yf(v)}</text>`);
  o.xt.forEach(([x,t])=>h+=`<text x="${X(x)}" y="${H-5}" text-anchor="middle">${t}</text>`);
  const ends=[];
  series.forEach(s=>{ if(!s.p.length) return; const p=s.p.map(q=>X(q[0]).toFixed(1)+","+Y(q[1]).toFixed(1)), e=s.p[s.p.length-1];
    h+=`<polyline fill="none" stroke="${s.c}" stroke-width="${s.w||2}" ${s.dash?'stroke-dasharray="4 4"':""} stroke-linejoin="round" stroke-linecap="round" points="${p.join(" ")}"/>`;
    if(s.dot) h+=`<circle cx="${X(e[0])}" cy="${Y(e[1])}" r="4.5" fill="${s.c}" stroke="var(--card)" stroke-width="2"/>`;
    if(!o.noEnd) ends.push({s,y:Y(e[1])}) });
  ends.sort((p,q)=>p.y-q.y); ends.forEach((e,j)=>{ if(j) e.y=Math.max(e.y,ends[j-1].y+12) });
  const over=ends.length?ends[ends.length-1].y-(H-B):0; if(over>0) for(let j=ends.length-1,lim=H-B;j>=0;j--){ ends[j].y=Math.min(ends[j].y,lim); lim=ends[j].y-12 }
  ends.forEach(e=>h+=`<circle cx="${W-R+5}" cy="${e.y}" r="3" fill="${e.s.c}"/><text x="${W-R+10}" y="${e.y+3.5}">${esc(e.s.n)}</text>`);
  svg.innerHTML=h+`<line class="cur" y1="${T}" y2="${H-B}" stroke="var(--mut)" stroke-dasharray="3 3"/>`;
  const cur=svg.querySelector(".cur"), read=x=>{ x=o.read(x); cur.setAttribute("x1",X(x)); cur.setAttribute("x2",X(x)) };
  const at=e=>{const r=svg.getBoundingClientRect(); read(Math.max(x0,Math.min(x1,x0+((e.clientX-r.left)/r.width*W-L)/(W-L-R)*(x1-x0))))};
  svg.onpointerdown=at; svg.onpointermove=at; read(o.at==null?x1:o.at);
}
const ticks=(lo,hi)=>[.0001,.001,.01,.1,.3,1,3,10,30,100,300,1000,3000].filter(v=>v>=lo&&v<=hi&&!(hi/lo>3000&&/^(0\.3|3|30|300|3000)$/.test(String(v))));
