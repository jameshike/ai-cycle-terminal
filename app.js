/* AI-Cycle Risk Terminal — client. Data: data/latest.json, data/history.json, data/reports.json (written by the daily 06:00 Melbourne research run). */
(function(){
"use strict";
const S = { d:null, hist:null, reps:null, hOpen:{} };
const TABS = [["overview","Overview"],["capital","Credit & capital raising"],["equities","Earnings & shares"],["adoption","Adoption"],["compute","Tokens, GPUs & odds"],["vc","Venture funding"],["calendar","Catalyst calendar"],["build","Build-out, ROIC & bubble"],["macro","Macro & policy"],["reports","Reports & method"]];
const LVN = ["Normal","Watch","Stress","Distress"];
const TAGN = {V:"Verified",R:"Reported",E:"Estimate",U:"Unavailable"};
const NOW = new Date();

/* ---------- DOM helpers (text only, never innerHTML with data) ---------- */
function h(tag, a, ...kids){
  const el = document.createElement(tag);
  if (a) for (const k in a){
    const v = a[k]; if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.setAttribute("style", v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(9)){ if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return el;
}
const svgNS = "http://www.w3.org/2000/svg";
function s(tag, a){ const el = document.createElementNS(svgNS, tag); for (const k in a) el.setAttribute(k, a[k]); return el; }
function link(url, text){ return url ? h("a", {href:url, target:"_blank", rel:"noopener noreferrer"}, text) : text; }

/* ---------- formatting ---------- */
function ageDays(d){ if(!d) return null; const t = new Date(d + (d.length===10?"T12:00:00Z":"")); return Math.floor((NOW - t)/864e5); }
function fmtDate(d){ if(!d) return "—"; const t=new Date(d+(d.length===10?"T12:00:00Z":"")); return t.toLocaleDateString("en-AU",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}); }
function fmtV(o){
  if (!o || o.t === "U" || o.v == null) return null;
  const v = o.v, u = o.u || "";
  if (typeof v === "number"){
    let str = Math.abs(v) >= 1000 ? v.toLocaleString("en-US",{maximumFractionDigits:2}) : String(+v.toFixed(3));
    if (u === "$B") return (v<0?"-$":"$") + String(Math.abs(+v.toFixed(2))) + "B";
    if (u === "$") return "$" + str;
    if (u === "%"||u==="x"||u==="bp") return str + (u==="bp"?" bp":u);
    return str + (u ? " " + u : "");
  }
  return String(v) + (u && u !== "" ? " " + u : "");
}
function tagEl(t){ return h("span",{class:"tag "+(t||"U"),title:TAGN[t]||""}, t||"U"); }
function srcLine(o, maxAge){
  if (!o || o.t === "U") return h("span",{class:"src"}, o && o.n ? o.n : "Unavailable");
  const age = ageDays(o.d);
  const stale = maxAge != null && age != null && age > maxAge;
  return h("span",{class:"src"}, tagEl(o.t), " ", fmtDate(o.d), " · ", link(o.url, o.s || "source"),
    stale ? [" ", h("span",{class:"stale",title:"Older than the "+maxAge+"-day freshness limit for this series"}, "STALE "+age+"d")] : null,
    o.n ? h("span",{class:"faint"}, " · "+o.n) : null);
}
function valCell(o, maxAge){
  const f = fmtV(o);
  return [ f ? h("span",{class:"mono"}, f) : h("span",{class:"unav"},"Unavailable"), srcLine(o, maxAge) ];
}
function lvEl(l){ return l==null ? h("span",{class:"lv lvn"},"n/a") : h("span",{class:"lv lv"+l}, LVN[l]); }

/* ---------- risk logic ---------- */
function indLevel(i){
  if (i.lvl != null) return i.lvl;
  const v = i.val && i.val.v; if (typeof v !== "number" || !i.th) return null;
  const [w,st,d] = i.th;
  if (i.dir === "up") return v>=d?3:v>=st?2:v>=w?1:0;
  return v<=d?3:v<=st?2:v<=w?1:0;
}
function composite(){
  const ls = S.d.indicators.map(indLevel).filter(x=>x!=null);
  const avg = ls.reduce((a,b)=>a+b,0)/ls.length;
  const band = avg<0.6?0:avg<1.3?1:avg<2.0?2:avg<2.6?3:4;
  return {avg, n:ls.length, band, total:S.d.indicators.length};
}

/* ---------- charts (SVG, time-scaled, threshold bands, tooltip) ---------- */
function lineChart(series, opts){
  opts = opts || {};
  const wrap = h("div",{class:"chart"}); const tip = h("div",{class:"tip"}); wrap.append(tip);
  const pts = (series && series.pts || []).map(p=>({t:new Date(p[0]+"T12:00:00Z").getTime(), v:p[1], d:p[0], s:p[2]}));
  if (!pts.length){ wrap.append(h("div",{class:"unav"},"No history yet")); return wrap; }
  const W = 560, H = opts.h || 190, m = {l:44,r:12,t:10,b:22};
  let vs = pts.map(p=>p.v); (opts.th||[]).forEach(t=>vs.push(t));
  let lo = Math.min(...vs), hi = Math.max(...vs); if (lo===hi){lo-=1;hi+=1;}
  const pad = (hi-lo)*0.12; lo -= pad; hi += pad;
  let t0 = pts[0].t, t1 = pts[pts.length-1].t; if (t0===t1){t0-=864e5*5;t1+=864e5*5;}
  const X = t => m.l + (t-t0)/(t1-t0)*(W-m.l-m.r), Y = v => m.t + (hi-v)/(hi-lo)*(H-m.t-m.b);
  const svg = s("svg",{viewBox:`0 0 ${W} ${H}`,role:"img","aria-label":(series.label||"")+" chart"});
  for (let i=0;i<=4;i++){ const v = lo + (hi-lo)*i/4, y=Y(v);
    svg.append(s("line",{x1:m.l,x2:W-m.r,y1:y,y2:y,stroke:"#1a222b","stroke-width":1}));
    const tx = s("text",{x:m.l-6,y:y+3,"text-anchor":"end",class:"ax"}); tx.textContent = (Math.abs(v)>=1000? Math.round(v).toLocaleString("en-US") : +v.toFixed(Math.abs(hi-lo)<5?2:0)); svg.append(tx); }
  const cols = ["#d8b545","#e2803c","#e2525b"], names=["watch","stress","distress"];
  (opts.th||[]).forEach((t,i)=>{ if(t<lo||t>hi) return; const y=Y(t);
    svg.append(s("line",{x1:m.l,x2:W-m.r,y1:y,y2:y,stroke:cols[i],"stroke-width":1,"stroke-dasharray":"4 4",opacity:.7}));
    const tx=s("text",{x:W-m.r,y:y-3,"text-anchor":"end",class:"ax",fill:cols[i]}); tx.setAttribute("style","fill:"+cols[i]); tx.textContent=names[i]+" "+t; svg.append(tx); });
  const ticks = 4; for (let i=0;i<=ticks;i++){ const t=t0+(t1-t0)*i/ticks; const tx=s("text",{x:X(t),y:H-6,"text-anchor":i===0?"start":i===ticks?"end":"middle",class:"ax"});
    tx.textContent = new Date(t).toLocaleDateString("en-AU",{day:"numeric",month:"short",timeZone:"UTC"}) + (t1-t0>200*864e5? " "+String(new Date(t).getUTCFullYear()).slice(2):""); svg.append(tx); }
  const d = pts.map((p,i)=>(i?"L":"M")+X(p.t).toFixed(1)+","+Y(p.v).toFixed(1)).join("");
  if (pts.length>1){
    svg.append(s("path",{d:d+`L${X(pts[pts.length-1].t).toFixed(1)},${H-m.b}L${X(pts[0].t).toFixed(1)},${H-m.b}Z`,fill:"rgba(233,162,59,.08)"}));
    svg.append(s("path",{d,fill:"none",stroke:"#e9a23b","stroke-width":1.8,"stroke-linejoin":"round"}));
  }
  pts.forEach((p,i)=>svg.append(s("circle",{cx:X(p.t),cy:Y(p.v),r:i===pts.length-1?3.8:2.2,fill:i===pts.length-1?"#e9a23b":"#10151b",stroke:"#e9a23b","stroke-width":1.4})));
  const hair = s("line",{y1:m.t,y2:H-m.b,stroke:"#7f8b98","stroke-width":1,opacity:0}); svg.append(hair);
  function move(ev){
    const r = svg.getBoundingClientRect(); const cx = (ev.touches?ev.touches[0].clientX:ev.clientX) - r.left; const sx = cx * W / r.width;
    let best = pts[0]; for (const p of pts) if (Math.abs(X(p.t)-sx) < Math.abs(X(best.t)-sx)) best = p;
    hair.setAttribute("x1",X(best.t)); hair.setAttribute("x2",X(best.t)); hair.setAttribute("opacity",.5);
    tip.textContent = fmtDate(best.d) + "  " + (best.v.toLocaleString("en-US")) + (series.u?" "+series.u:"") + "  · " + (best.s||"");
    tip.style.display="block"; const px = X(best.t)*r.width/W; const tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(r.width - tw, px - tw/2)) + "px"; tip.style.top = (Y(best.v)*r.height/H - 34) + "px";
  }
  function out(){ tip.style.display="none"; hair.setAttribute("opacity",0); }
  svg.addEventListener("mousemove",move); svg.addEventListener("mouseleave",out);
  svg.addEventListener("touchstart",move,{passive:true}); svg.addEventListener("touchmove",move,{passive:true}); svg.addEventListener("touchend",out);
  wrap.append(svg);
  return wrap;
}
function chartPanel(key, title, th, cls){
  const se = S.hist && S.hist.series[key];
  const last = se && se.pts.length ? se.pts[se.pts.length-1] : null;
  return h("section",{class:"panel "+(cls||"c6"),id:"ch-"+key},
    h("h2",null, title, h("small",null, last ? "last "+fmtDate(last[0])+" · "+(se.pts.length)+" obs" : "no data")),
    lineChart(se||{pts:[]}, {th}));
}

/* ---------- shell ---------- */
function renderTabs(cur){
  const nav = document.getElementById("tabs"); nav.textContent = "";
  TABS.forEach(([id,label])=>nav.append(h("a",{href:"#"+id,"aria-current":id===cur?"page":null},label)));
}
function renderStatus(){
  const m = S.d.meta, gen = new Date(m.generated_at);
  const hrs = Math.round((NOW - gen)/36e5);
  const st = document.getElementById("status"); st.textContent="";
  const v = S.d.verdict, c = composite();
  st.append(
    h("span",null,"Stage ",h("b",{style:"color:var(--"+["ok","watch","stress","distress","distress"][v.stage_index]+")"},v.stage)),
    h("span",null,"Composite ",h("b",null,c.avg.toFixed(2))),
    h("span",null,"Run ",h("b",null,gen.toLocaleString("en-AU",{timeZone:"Australia/Melbourne",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))," AEDT"),
    hrs > 30 ? h("span",{class:"stale"},"Data "+hrs+"h old: today's 06:00 run has not published") : h("span",null,"Next ",h("b",null,"06:00 Melbourne")),
    S.d.eco ? h("span",null,"Ecosystem ",h("b",{style:"color:var(--"+["ok","watch","stress","distress"][Math.min(3,Math.round(S.d.eco.score))]+")"},S.d.eco.status+" "+S.d.eco.score.toFixed(2))) : null
  );
  document.getElementById("edition").textContent = "ED. " + m.edition + " · " + fmtDate(S.d.report.date);
}

/* ---------- views (layout v2) ---------- */
const COL = ["ok","watch","stress","distress","distress"];
const ECON = ["Healthy","Watch","Stressed","Breaking"];
function stEl(txt, l){ return h("span",{class:"lv lv"+(l==null?"n":l)}, txt); }
function lastTwo(key){ const se=S.hist&&S.hist.series[key]; if(!se||!se.pts.length) return [null,null]; const p=se.pts; return [p[p.length-1][1], p.length>1?p[p.length-2][1]:null]; }
function delta(cur, prev, worseUp){
  if (cur==null||prev==null) return h("span",{class:"delta flat"},"new");
  const dlt = +(cur-prev).toFixed(2); if (!dlt) return h("span",{class:"delta flat"},"unch.");
  const worse = worseUp ? dlt>0 : dlt<0;
  return h("span",{class:"delta "+(worse?"bad":"good")},(dlt>0?"▲ +":"▼ ")+dlt.toFixed(2)+(worse?" deterioration":" improvement"));
}
function kvList(rows, maxAge){
  return h("div",{class:"kv"}, rows.map(([k,o])=>[h("div",{class:"k"},k), h("div",{class:"v"}, valCell(o, maxAge))]));
}
function indGrid(list){
  return h("div",{class:"ind"}, list.map(i=>{
    const l = indLevel(i), f = fmtV(i.val), pl = i.prev_lvl;
    const chg = (pl!=null && l!=null && pl!==l) ? h("span",{class:"delta "+(l>pl?"bad":"good")}, (l>pl?"▲ worse vs prior run":"▼ better vs prior run")) : null;
    return h("div",{class:"ic l"+(l==null?"n":l),id:"ind-"+i.id},
      h("div",{class:"lab"},h("span",null,i.label),lvEl(l)),
      h("div",{class:"val"+(f?"":" u")}, f || "Unavailable"), chg,
      h("div",{class:"meta"}, srcLine(i.val, i.maxage)),
      i.th ? h("div",{class:"thr"}, (i.dir==="up"?"≥ ":"≤ ")+"watch "+i.th[0]+" · stress "+i.th[1]+" · distress "+i.th[2]) : h("div",{class:"thr"},"Analyst-scored"),
      i.note ? h("div",{class:"note"}, i.note) : null);
  }));
}
function autoAlerts(){
  return S.d.indicators.filter(i=>i.prev_lvl!=null && indLevel(i)!=null && indLevel(i)!==i.prev_lvl)
    .map(i=>({dir: indLevel(i)>i.prev_lvl?"det":"rec", sev: indLevel(i), area:"Indicator", x: i.label+": "+LVN[i.prev_lvl]+" → "+LVN[indLevel(i)]+" ("+(fmtV(i.val)||"n/a")+")", d: i.val&&i.val.d, url: i.val&&i.val.url}));
}
function alertList(list){
  if (!list.length) return h("p",{class:"muted"},"No deterioration or recovery since the previous run.");
  const order = {det:0, rec:1};
  return h("div",{class:"alerts"}, list.slice().sort((a,b)=>(order[a.dir]-order[b.dir])||(b.sev-a.sev)).map(a=>
    h("div",{class:"al "+a.dir+" s"+a.sev},
      h("div",{class:"alh"}, h("span",{class:"altag"}, a.dir==="det"?"▼ Deterioration":"▲ Recovery"), h("span",{class:"chip"},a.area), h("span",{class:"faint mono",style:"font-size:11px"}, a.d?fmtDate(a.d):"")),
      h("div",null, link(a.url, a.x)))));
}
function scenBlock(){
  const sc = S.d.scenarios;
  return h("div",null,
    h("div",{class:"tw"}, h("table",{class:"sc"},
      h("thead",null,h("tr",null,h("th",null,"Scenario"), sc.horizons.map(x=>h("th",null,x)))),
      h("tbody",null, sc.rows.map(r=>h("tr",null, h("td",null,h("b",null,r.name)),
        r.p.map((p,i)=>h("td",null, h("div",{class:"pbar"}, h("i",{style:"width:"+Math.round(p*0.9)+"px;"+(r.id==="bust"?"background:var(--distress)":r.id==="corr"?"background:var(--watch)":"background:var(--ok)")}), h("span",null,p+"%"),
          r.prev && r.prev[i]!=null && r.prev[i]!==p ? h("span",{class:"delta "+((r.id==="bust")===(p>r.prev[i])?"bad":"good"),style:"min-width:0"},(p>r.prev[i]?"+":"")+(p-r.prev[i])) : null)))))))),
    h("div",{style:"margin-top:8px"}, sc.rows.map(r=>h("details",null, h("summary",null,r.name),
      h("p",{class:"muted",style:"margin-top:6px"},r.def),
      h("div",{class:"cols2"},
        h("div",null,h("div",{class:"ph"},"Would confirm"),h("ul",{class:"tight"},r.confirm.map(x=>h("li",null,x)))),
        h("div",null,h("div",{class:"ph"},"Would invalidate"),h("ul",{class:"tight"},r.invalidate.map(x=>h("li",null,x)))))))));
}
function tipTable(kind){
  const e = S.d.eco;
  return h("div",{class:"tw"},h("table",null,
    h("thead",null,h("tr",null,h("th",null,kind+" point"),h("th",null,"Now"),h("th",null,"Trigger"),h("th",null,"Status"))),
    h("tbody",null,e.tipping.filter(t=>t.kind===kind).map(t=>h("tr",{class:"row l"+t.lvl},h("td",null,t.name),h("td",{class:"mono",style:"font-size:12px"},t.now),h("td",{class:"mono",style:"font-size:12px"},t.trigger),h("td",null,stEl(t.status,t.lvl)))))));
}

/* ---------- v3: plugin-framework sections ---------- */
const IMPC = {H:3, M:1, L:0}, TRC = {Strong:0, Supportive:0, Stable:0, Improving:0, Watch:1, Concerning:2, Broken:3};
function thesisPanel(){
  const T = S.d.thesis; if (!T) return null;
  return h("section",{class:"panel c7",id:"thesis"}, h("h2",null,"AI-cycle thesis scorecard",h("small",null,"conviction: "+T.conviction)),
    h("p",{style:"font-size:13.5px;margin-bottom:8px"},h("b",null,"Thesis. "),T.statement),
    h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Pillar"),h("th",null,"Expectation"),h("th",null,"Now"),h("th",null,"Trend"))),
      h("tbody",null,T.pillars.map(p=>h("tr",{class:"row l"+p.lvl},h("td",null,h("b",null,p.p)),h("td",{style:"font-size:12px"},p.expect),h("td",{style:"font-size:12px"},p.now),h("td",null,stEl(p.trend,p.lvl))))))),
    h("details",{style:"margin-top:8px"}, h("summary",null,"Update log (strengthens / weakens)"),
      h("ul",{class:"tight",style:"margin-top:6px"}, T.log.map(e=>h("li",null,h("span",{class:"mono"},fmtDate(e.d))," ",h("span",{class:"delta "+(e.impact==="Strengthens"?"good":e.impact==="Weakens"?"bad":"flat")},e.impact)," ",link(e.url,e.x),h("span",{class:"faint"}," · "+e.pillar))))),
    h("div",{class:"msg",style:"margin-top:8px"},h("b",null,"Would falsify: "),T.falsifiers));
}
function weeklyPanel(){
  const W = S.d.weekly; if (!W) return null;
  return h("section",{class:"panel c5",id:"weekly"}, h("h2",null,"Week ahead",h("small",null,W.week)),
    h("div",{class:"ph"},"This week"), h("ul",{class:"tight"},W.this.map(x=>h("li",null,x))),
    h("div",{class:"ph",style:"margin-top:8px"},"Next week"), h("ul",{class:"tight"},W.next.map(x=>h("li",null,x))),
    h("div",{class:"bear",style:"margin-top:10px"},h("h3",null,"What it means for the cycle"),h("p",{style:"margin:0"},W.implications)),
    h("p",{style:"margin-top:8px"},h("a",{href:"#calendar"},"Full catalyst calendar →")));
}
function vCalendar(){
  const C = S.d.calendar||[], up = C.filter(c=>c.status!=="passed").sort((a,b)=>((a.d||"9")>(b.d||"9")?1:-1)), past = C.filter(c=>c.status==="passed");
  const row = c => h("tr",{class:"row l"+IMPC[c.imp]}, h("td",{class:"mono"}, c.d?fmtDate(c.d):"TBC", c.est?h("div",{class:"faint",style:"font-size:10.5px"},"date est."):null),
    h("td",null,h("b",null,link(c.url,c.e))), h("td",{class:"mono"},c.who), h("td",null,c.type), h("td",null,stEl({H:"High",M:"Medium",L:"Low"}[c.imp],IMPC[c.imp])),
    h("td",{style:"font-size:12px"},c.watch), h("td",{style:"font-size:12px"},c.read));
  return h("div",{class:"grid"},
    weeklyPanel() && Object.assign(weeklyPanel(),{className:"panel c12"}),
    h("section",{class:"panel c12",id:"cal"}, h("h2",null,"Catalyst calendar",h("small",null,"red = high impact · amber = medium · green = routine")),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Date","Event","Who","Type","Impact","What to watch","Cycle read"].map(x=>h("th",null,x)))), h("tbody",null, up.map(row))))),
    h("section",{class:"panel c12",id:"cal-past"}, h("h2",null,"Recent catalysts and outcomes"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Date","Event","Outcome"].map(x=>h("th",null,x)))),
        h("tbody",null, past.map(c=>h("tr",null,h("td",{class:"mono"},fmtDate(c.d)),h("td",null,h("b",null,link(c.url,c.e))),h("td",{style:"font-size:12.5px"},c.outcome))))))));
}
function previewsPanel(){
  const P = S.d.previews; if (!P) return null;
  const caseCol = {Bull:"ok", Base:"watch", Bear:"distress"};
  return h("section",{class:"c12",id:"previews"}, h("div",{class:"ph",style:"margin:4px 0 8px"},"Earnings previews: AI prints ahead"),
    h("div",{class:"cardgrid"}, P.map(p=>h("article",{class:"card"},
      h("h3",null,p.name,h("span",{class:"mono"},p.tk+" · "+p.q),h("span",{class:"chip acc"},fmtDate(p.d))),
      h("div",{class:"faint",style:"font-size:11.5px;margin-bottom:6px"},p.when),
      kvList(p.cons),
      h("div",{class:"ph",style:"margin-top:8px"},"Key metrics to watch"), h("ul",{class:"tight",style:"font-size:12.5px"},p.watch.map(x=>h("li",null,x))),
      h("div",{class:"ph",style:"margin-top:8px"},"Scenarios"),
      h("div",{class:"tw"},h("table",null,h("tbody",null,p.scen.map(s=>h("tr",null,h("td",null,h("b",{style:"color:var(--"+caseCol[s.case]+")"},s.case)),h("td",{style:"font-size:12px"},s.what),h("td",{style:"font-size:12px"},s.react),h("td",{style:"font-size:12px"},s.cycle)))))),
      h("p",{style:"font-size:12.5px;margin-top:8px"},h("b",null,"Why it matters: "),p.read),
      p.note ? h("p",{class:"faint",style:"font-size:11.5px"},p.note) : null))));
}
function compsPanel(){
  const K = S.d.comps; if (!K) return null;
  return h("section",{class:"panel c12",id:"comps"}, h("h2",null,"Valuation comps",h("small",null,"forward P/E")),
    h("p",null,K.read),
    h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Company","Layer","Forward P/E","Growth","Source"].map(x=>h("th",null,x)))),
      h("tbody",null,K.rows.map(r=>h("tr",null,h("td",null,h("b",null,r.tk)),h("td",{class:"muted"},r.layer),h("td",{class:"mono"},fmtV(r.pe)||h("span",{class:"unav"},"n/a")),h("td",{style:"font-size:12px"},r.growth),h("td",null,srcLine(r.pe))))))),
    h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},K.method));
}
function chainPanel(){
  const C = S.d.chain; if (!C) return null;
  return h("section",{class:"panel c12",id:"chain"}, h("h2",null,"AI value chain: where profits and stress sit"),
    h("p",null,S.d.chain_read),
    h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Layer","Key players","Pricing power","Stress","Read"].map(x=>h("th",null,x)))),
      h("tbody",null,C.map(c=>h("tr",{class:"row l"+c.lvl},h("td",null,h("b",null,c.layer)),h("td",{style:"font-size:12px"},c.who),h("td",{style:"font-size:12px"},c.power),h("td",null,stEl(LVN[c.lvl],c.lvl)),h("td",{style:"font-size:12.5px"},c.read)))))));
}
function macroDash(){
  const M = S.d.macro_dash; if (!M) return null;
  const cv = M.curve, max = Math.max(...cv.pts.map(p=>p[1])), min = Math.min(...cv.pts.map(p=>p[1]))-0.2;
  return [
    h("section",{class:"panel c12",id:"macro-assess"}, h("h2",null,"Macro-rates regime",h("small",null,"framework: LSEG macro-rates monitor")), h("p",null,M.assessment)),
    h("section",{class:"panel c7",id:"macro-sum"}, h("h2",null,"Macro summary"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Indicator","Current","Prior","Direction","Signal"].map(x=>h("th",null,x)))),
        h("tbody",null,M.summary.map(r=>h("tr",{class:"row l"+r.lvl},h("td",null,r.ind),h("td",null,valCell(r.cur,60)),h("td",{class:"mono"},r.prior),h("td",{class:"mono"},r.dir),h("td",null,stEl(r.sig,r.lvl)))))))),
    h("section",{class:"panel c5",id:"curve"}, h("h2",null,"Treasury curve",h("small",null,fmtDate(cv.asof))),
      h("div",{class:"bars"}, cv.pts.map(p=>h("div",{class:"bar"}, h("div",{class:"bv mono"},p[1].toFixed(2)), h("div",{class:"bf",style:"height:"+Math.round((p[1]-min)/(max-min)*110+10)+"px"}), h("div",{class:"bl mono"},p[0])))),
      h("div",{class:"chips",style:"margin-top:8px"}, h("span",{class:"chip"},"2s10s +"+cv.s2s10+"bp"), h("span",{class:"chip"},"3m10y +"+cv.s3m10+"bp"), h("span",{class:"chip acc"},cv.shape)),
      h("p",{class:"src"},link(cv.url,cv.src)," ",tagEl("R")),
      h("div",{style:"margin-top:8px"}, kvList([["Latest 10-yr", cv.latest10],["10-yr breakeven", M.be_note]]))),
    h("section",{class:"panel c12",id:"real"}, h("h2",null,"Real-rate decomposition"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Tenor","Nominal","Breakeven","Real","Signal"].map(x=>h("th",null,x)))),
        h("tbody",null,M.real.map(r=>h("tr",{class:"row l2"},h("td",null,link(r.url,r.tenor)," ",tagEl(r.t)),h("td",{class:"mono"},r.nom!=null?r.nom.toFixed(2)+"%":"—"),h("td",{class:"mono"},r.be!=null?r.be.toFixed(2)+"%":"—"),h("td",{class:"mono"},r.real.toFixed(2)+"%"),h("td",{style:"font-size:12.5px"},r.sig)))))),
      h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},M.swaps))
  ];
}
function creditRV(){
  const R = S.d.credit_rv; if (!R) return null;
  return h("section",{class:"panel c12",id:"credit-rv"}, h("h2",null,"Credit relative value",h("small",null,"framework: bond relative value")),
    h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Issuer","Instrument","Level","Benchmark","Spread","Multiple","Read"].map(x=>h("th",null,x)))),
      h("tbody",null,R.rows.map(r=>h("tr",{class:"row l"+r.lvl_c},h("td",null,h("b",null,r.issuer)),h("td",null,r.inst),h("td",null,valCell(r.lvl,30)),h("td",{style:"font-size:12px"},r.bench),h("td",{class:"mono"},r.spr),h("td",{class:"mono"},r.mult),h("td",{style:"font-size:12.5px"},r.read)))))),
    h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},R.method));
}

/* 1. Overview */
function vOverview(){
  const v = S.d.verdict, c = composite(), e = S.d.eco, bc = e.bubble_count||{};
  const [cNow,cPrev] = lastTwo("composite"), [eNow,ePrev] = lastTwo("eco");
  const alerts = (S.d.alerts||[]).concat(autoAlerts());
  const nDet = alerts.filter(a=>a.dir==="det").length, nRec = alerts.filter(a=>a.dir==="rec").length;
  const net = nDet>nRec ? ["Net deterioration","bad"] : nRec>nDet ? ["Net recovery","good"] : ["Mixed","flat"];
  const ladder = h("div",{class:"ladder",role:"list","aria-label":"Cycle stages"}, S.d.stages.map((n,i)=>h("div",{role:"listitem",class:"s"+i+(i===v.stage_index?" on":"")}, n)));
  const hero = h("section",{class:"panel c12 hero",id:"hero"},
    h("div",{class:"herogrid"},
      h("div",null, h("div",{class:"ph"},"Cycle stage"), ladder,
        h("div",{class:"stage",style:"color:var(--"+COL[v.stage_index]+")"}, v.stage),
        h("div",{class:"chips"}, h("span",{class:"chip acc"},"Confidence: "+v.confidence), h("span",{class:"chip"}, v.changed?"Changed from "+v.prev_stage:"Unchanged since previous run"))),
      h("div",{class:"scorebox"}, h("div",{class:"ph"},"Cycle-risk score"),
        h("div",{class:"big",style:"color:var(--"+COL[c.band]+")"}, c.avg.toFixed(2)), h("div",{class:"faint",style:"font-size:11.5px"},"0 expansion → 3 bust"), delta(cNow,cPrev,true)),
      h("div",{class:"scorebox"}, h("div",{class:"ph"},"Ecosystem health"),
        h("div",{class:"big",style:"color:var(--"+COL[Math.min(3,Math.round(e.score))]+")"}, e.status+" "+e.score.toFixed(2)), h("div",{class:"faint",style:"font-size:11.5px"},"0 healthy → 3 breaking"), delta(eNow,ePrev,true)),
      h("div",{class:"scorebox"}, h("div",{class:"ph"},"Since previous run"),
        h("div",{class:"big"}, h("span",{style:"color:var(--distress)"},"▼"+nDet)," ",h("span",{style:"color:var(--ok)"},"▲"+nRec)),
        h("span",{class:"delta "+net[1]},net[0]),
        h("div",{class:"faint",style:"font-size:11.5px;margin-top:4px"},"Bubble signs: "+(bc.Present||0)+" present · "+(bc.Partial||0)+" partial"))),
    h("p",{class:"headline",style:"margin-top:12px"}, v.headline));
  const devs = (S.d.report.developments||[]).slice(0,7);
  return h("div",{class:"grid"},
    hero,
    h("section",{class:"panel c7",id:"alerts"}, h("h2",null,"Alerts",h("small",null,"red = deterioration · green = recovery")), alertList(alerts)),
    h("section",{class:"panel c5",id:"scenarios"}, h("h2",null,"Scenario probabilities",h("small",null,"subjective · change vs prior run")), scenBlock()),
    thesisPanel(), weeklyPanel(),
    h("section",{class:"panel c7",id:"latest"}, h("h2",null,"Latest developments",h("small",null,fmtDate(S.d.report.date))),
      h("ul",{class:"tight"}, devs.map(x=>h("li",null, x.new===false?h("span",{class:"chip"},"repeat"):null," ",x.x," ",h("span",{class:"src",style:"display:inline"},tagEl(x.t)," ",fmtDate(x.d)," · ",link(x.url,"source")))))),
    h("section",{class:"panel c5",id:"bear"}, h("h2",null,"Bear case"), h("div",{class:"bear",style:"margin-top:0"},h("p",{style:"margin:0"},v.bear_case)),
      h("div",{class:"msg",style:"margin-top:10px"},h("b",null,"Escalate if: "),v.would_upgrade),
      h("div",{class:"msg",style:"margin-top:8px"},h("b",null,"De-escalate if: "),v.would_downgrade)),
    h("section",{class:"panel c6",id:"tipping"}, h("h2",null,"Tipping points",h("small",null,"→ 'Tipping point' stage")), tipTable("Tipping")),
    h("section",{class:"panel c6",id:"breaking"}, h("h2",null,"Breaking points",h("small",null,"→ 'Breaking point' stage")), tipTable("Breaking")),
    h("section",{class:"panel c12",id:"pillars"}, h("h2",null,"Ecosystem pillars"),
      h("div",{class:"pillrow"}, e.pillars.map(p=>h("div",{class:"pill l"+p.lvl,title:p.read}, h("span",{class:"pn"},p.name), stEl(ECON[p.lvl],p.lvl))))),
    h("section",{class:"panel c12",id:"indicators"}, h("h2",null,"Leading indicators", h("small",null,"colour = alert level vs thresholds")), indGrid(S.d.indicators)),
    chartPanel("composite","Cycle-risk score history",[0.6,1.3,2.0],"c12")
  );
}

/* 2. Credit & capital raising */
function vCapital(){
  const C = S.d.capital, H = S.d.hyperscalers;
  const g = S.d.indicators.filter(i=>i.g==="AI credit"||i.g==="Credit");
  const row = (lab, key) => h("tr",null,h("td",{class:"muted"},lab), H.map(x=>h("td",null, valCell(x[key], 120))));
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"cap-read"}, h("h2",null,"Read"), h("p",{class:"headline"},C.headline), h("p",null,C.read)),
    h("section",{class:"panel c12",id:"credit-stress"}, h("h2",null,"Credit-stress board"), indGrid(g)),
    creditRV(),
    chartPanel("crwvcds","CoreWeave 5-yr CDS (bp)",[600,1000,1500],"c6"),
    chartPanel("orclcds","Oracle 5-yr CDS (bp)",[150,250,400],"c6"),
    chartPanel("crwvbond","CoreWeave 9.625% 2032 YTM (%)",[10,13,18],"c6"),
    chartPanel("hy","US high-yield OAS (bp)",[325,450,600],"c6"),
    h("section",{class:"panel c5",id:"cap-stats"}, h("h2",null,"Capital raising: totals"), kvList(C.stats)),
    h("section",{class:"panel c7",id:"cap-deals"}, h("h2",null,"Recent financing deals"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Date"),h("th",null,"Who"),h("th",null,"Type"),h("th",null,"Amount"),h("th",null,"Terms"),h("th",null,"Read"))),
        h("tbody",null,C.deals.map(x=>h("tr",null,h("td",{class:"mono"},x.d?fmtDate(x.d):"Pending"),h("td",null,h("b",null,x.who)),h("td",null,x.type),h("td",{class:"mono"},x.amt),h("td",{style:"font-size:12px"},x.terms),h("td",{style:"font-size:12px"},link(x.url,x.read)," ",tagEl(x.t)))))))),
    h("section",{class:"panel c12",id:"hyp-fund"}, h("h2",null,"Hyperscalers: capex vs cash", h("small",null,"latest quarter")),
      h("div",{class:"tw"},h("table",null,
        h("thead",null,h("tr",null,h("th",null,""),H.map(x=>h("th",null,x.name+" ("+x.tk+")")))),
        h("tbody",null, row("Capex","capex"), row("Free cash flow","fcf"), row("Capex guide","guide"),
          h("tr",null,h("td",{class:"muted"},"Funding"),H.map(x=>h("td",null, h("b",{style:/Self/.test(x.funding)?"color:var(--ok)":/equity|Debt|borrow/i.test(x.funding)?"color:var(--stress)":""},x.funding)))))))),
    h("section",{class:"c12",id:"issuers"}, h("div",{class:"ph",style:"margin:4px 0 8px"},"Neoclouds and AI borrowers"), h("div",{class:"cardgrid"}, S.d.credit.map(c=>h("article",{class:"card pcard l"+c.level},
      h("h3",null,c.name,h("span",{class:"mono"},c.tk+" · "+c.role),lvEl(c.level)),
      kvList(c.m),
      c.flags && c.flags.length ? h("ul",{class:"tight",style:"margin-top:8px;font-size:12.5px"}, c.flags.map((f,i)=>h("li",null, link(c.src_flags&&c.src_flags[i], f)))) : null)))),
    h("section",{class:"panel c12",id:"exposures"}, h("h2",null,"Who is funding whom",h("small",null,"circular / vendor financing")),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"From"),h("th",null,"To"),h("th",null,"Exposure"),h("th",null,"Tag"))),
        h("tbody",null,S.d.links.map(l=>h("tr",null,h("td",null,l[0]),h("td",null,l[1]),h("td",null,l[2]),h("td",null,tagEl(l[3]))))))))
  );
}

/* 3. Earnings & share performance */
function pctEl(o){ const f=fmtV(o); if(!f) return h("span",{class:"unav"},"n/a"); const v=o.v; return h("span",{class:"mono",style:typeof v==="number"?"color:var(--"+(v>=0?"ok":"distress")+")":""}, (typeof v==="number"&&v>0?"+":"")+f); }
function vEquities(){
  const E = S.d.equities, H = S.d.hyperscalers;
  const er = S.d.catalysts.filter(c=>/results|revenue|earnings/i.test(c.e));
  const row = (lab, key) => h("tr",null,h("td",{class:"muted"},lab), H.map(x=>h("td",null, valCell(x[key], 120))));
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"eq-read"}, h("h2",null,"Read"), h("p",null,E.read)),
    previewsPanel(), compsPanel(),
    h("section",{class:"panel c12",id:"eq-table"}, h("h2",null,"AI companies: shares and results"),
      h("div",{class:"tw"},h("table",null,
        h("thead",null,h("tr",null,["Company","Group","Last price","YTD","Recent move","Last results","Next results","Watch"].map(x=>h("th",null,x)))),
        h("tbody",null,E.rows.map(r=>h("tr",null,
          h("td",null,h("b",null,r.tk)," ",h("span",{class:"muted"},r.name)), h("td",{class:"muted"},r.grp),
          h("td",null, valCell(r.px, 10)), h("td",null, pctEl(r.ytd), h("div",{class:"src"}, r.ytd.t!=="U"?[tagEl(r.ytd.t)," to ",fmtDate(r.ytd.d)]:"")),
          h("td",{style:"font-size:12px"},r.other||"—"), h("td",{style:"font-size:12px"},r.last), h("td",{style:"font-size:12px"},h("b",null,r.next)), h("td",{style:"font-size:12px"},r.note)))))),
      h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},E.note)),
    h("section",{class:"panel c4",id:"er-cal"}, h("h2",null,"Results calendar"),
      h("ul",{class:"tight"}, er.map(c=>h("li",null,h("span",{class:"mono"},c.d?fmtDate(c.d):"TBC")," — ",c.e)))),
    chartPanel("ndq","Nasdaq Composite",null,"c4"),
    chartPanel("spx","S&P 500",null,"c4"),
    h("section",{class:"panel c12",id:"hyp-table"}, h("h2",null,"Hyperscalers: latest quarter"),
      h("div",{class:"tw"},h("table",null,
        h("thead",null,h("tr",null,h("th",null,""),H.map(x=>h("th",null,x.name+" ("+x.tk+")")))),
        h("tbody",null, h("tr",null,h("td",{class:"muted"},"Period"),H.map(x=>h("td",{class:"mono"},x.period))),
          row("Cloud / revenue","cloud"), row("Cloud op. margin","margin"), row("Capex","capex"), row("Free cash flow","fcf"),
          h("tr",null,h("td",{class:"muted"},"Notes"),H.map(x=>h("td",{style:"font-size:12px;min-width:200px"},x.other))))))),
    h("section",{class:"c12",id:"semis"}, h("div",{class:"ph",style:"margin:4px 0 8px"},"Semiconductors"), h("div",{class:"cardgrid"}, S.d.semis.map(c=>h("article",{class:"card"},
      h("h3",null,c.name,h("span",{class:"mono"},c.tk),h("span",{class:"chip"},c.sig)), kvList(c.m),
      c.note ? h("p",{class:"muted",style:"font-size:12.5px;margin-top:8px"},c.note) : null))))
  );
}

/* 4. Adoption */
function vAdoption(){
  const e = S.d.eco;
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"ad-read"}, h("h2",null,"Read",h("small",null,"pillar: "+ECON[e.pillars.find(p=>p.id==="adoption").lvl])), h("p",null,S.d.adoption_read)),
    h("section",{class:"panel c6",id:"ad-kv"}, h("h2",null,"Adoption and monetisation data"), kvList(e.adoption)),
    chartPanel("adopt","US businesses paying for AI (Ramp, %)",null,"c6"),
    h("section",{class:"panel c6",id:"ad-ten"}, h("h2",null,"Where the revenue shows up"), kvList(e.pillars.find(p=>p.id==="adoption").m))
  );
}

/* 5. Tokens, GPUs & prediction markets */
function vCompute(){
  const e = S.d.eco, G = S.d.gpu;
  return h("div",{class:"grid"},
    h("section",{class:"panel c6",id:"tokens"}, h("h2",null,"Token usage & pricing",h("small",null,"pillar: "+ECON[e.pillars.find(p=>p.id==="tokens").lvl])), h("p",{style:"font-size:13px"},e.pillars.find(p=>p.id==="tokens").read), kvList(e.tokens)),
    h("section",{class:"panel c6",id:"gpu"}, h("h2",null,"GPU rental prices"), h("p",{style:"font-size:13px"},G.read), kvList(G.rows)),
    chartPanel("ortok","OpenRouter monthly tokens (trillions)",null,"c6"),
    chartPanel("gtok","Google first-party API tokens per minute (billions)",null,"c6"),
    chartPanel("b200","B200 rental, Ornn index ($/GPU-hr)",null,"c6"),
    chartPanel("h100","H100 neo-cloud rental, SDH100RT ($/GPU-hr)",null,"c6"),
    h("section",{class:"panel c12",id:"polymarket"}, h("h2",null,"Prediction markets (Polymarket)"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Market"),h("th",null,"Odds"),h("th",null,"Source"),h("th",null,"Read"))),
        h("tbody",null,S.d.polymarket.map(m=>h("tr",null,h("td",null,h("b",null,m.q)),h("td",{class:"mono"},fmtV(m.o)),h("td",null,srcLine(m.o)),h("td",{style:"font-size:12.5px"},m.read)))))),
      h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},S.d.polymarket_note)),
    h("section",{class:"panel c12",id:"models"}, h("h2",null,"Frontier models & API prices",h("small",null,"recent releases")),
      h("div",{class:"tw"},h("table",null,
        h("thead",null,h("tr",null,h("th",null,"Date"),h("th",null,"Lab"),h("th",null,"Model"),h("th",null,"Price in/out per Mtok"),h("th",{class:"n"},"AA index"),h("th",null,"Note"))),
        h("tbody",null,e.models.map(m=>h("tr",null,h("td",{class:"mono"},fmtDate(m.d)),h("td",null,m.lab),h("td",null,h("b",null,m.model)),h("td",{class:"mono"},m.price),h("td",{class:"n mono"},m.score),h("td",{style:"font-size:12.5px"},m.note)))))),
      h("p",{class:"muted",style:"font-size:12.5px;margin-top:8px"},e.models_note),
      h("p",{class:"src"},"Sources: ",e.models_src.map((x,i)=>[i?" · ":"",link(x.url,x.s)])))
  );
}

/* 6. Venture funding */
function vVC(){
  const Vc = S.d.vc;
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"vc-read"}, h("h2",null,"Read"), h("p",{class:"headline"},Vc.headline), h("p",null,Vc.read)),
    h("section",{class:"panel c5",id:"vc-stats"}, h("h2",null,"Funding totals"), kvList(Vc.stats)),
    h("section",{class:"panel c7",id:"vc-rounds"}, h("h2",null,"Largest AI rounds this month"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,["Date","Company","Amount","Stage","Valuation","Lead","Sector"].map(x=>h("th",null,x)))),
        h("tbody",null,Vc.rounds.map(r=>h("tr",null,h("td",{class:"mono"},fmtDate(r.d)),h("td",null,h("b",null,r.co)),h("td",{class:"mono"},r.amt),h("td",null,r.stage),h("td",{class:"mono"},r.val),h("td",{style:"font-size:12px"},r.lead),h("td",{style:"font-size:12px"},r.sector)))))),
      h("p",{class:"src"},"Source: ",link(Vc.rounds_src.url,Vc.rounds_src.s)," ",tagEl("R"))),
    h("section",{class:"c12",id:"labs"}, h("div",{class:"ph",style:"margin:4px 0 8px"},"Frontier labs"), h("div",{class:"cardgrid"}, S.d.labs.map(l=>h("article",{class:"card"},
      h("h3",null,l.name), kvList(l.m), h("p",{style:"margin-top:8px;font-size:13px"},l.assess)))))
  );
}

/* 7. Build-out, ROIC & bubble signs */
function vBuild(){
  const e = S.d.eco, R = e.roic, inf = e.pillars.find(p=>p.id==="infra");
  return h("div",{class:"grid"},
    chainPanel(),
    h("section",{class:"panel c6",id:"infra"}, h("h2",null,"Infrastructure & power",h("small",null,"pillar: "+ECON[inf.lvl])), h("p",{style:"font-size:13px"},inf.read), kvList(inf.m)),
    chartPanel("capex","Big-4 quarterly capex ($B)",null,"c6"),
    h("section",{class:"panel c12",id:"roic"}, h("h2",null,"AI ROIC",h("small",null,"estimate: return on incremental invested capital")),
      h("p",{class:"headline"},R.headline),
      h("div",{class:"cols2"}, h("div",null,h("div",{class:"ph"},"Industry calculation (Big-4)"),kvList(R.calc)), h("div",null,h("div",{class:"ph"},"By company"),kvList(R.cos))),
      h("div",{class:"msg",style:"margin-top:12px"},h("b",null,"Method. "),R.method),
      h("p",{class:"src"},"Frameworks: ",R.src.map((x,i)=>[i?" · ":"",link(x.url,x.s)]))),
    h("section",{class:"panel c12",id:"bubble"}, h("h2",null,"Bubble checklist",h("small",null,(e.bubble_count.Present||0)+" of "+e.bubble.length+" present")),
      h("div",{class:"tw"},h("table",null, h("thead",null,h("tr",null,h("th",null,"Bubble sign"),h("th",null,"Status"),h("th",null,"Evidence"))),
        h("tbody",null,e.bubble.map(b=>h("tr",{class:"row l"+b.lvl},h("td",null,h("b",null,b.sign)),h("td",null,stEl(b.status,b.lvl)),h("td",{style:"font-size:12.5px"},b.ev," ",link(b.url,"source"))))))))
  );
}

/* 8. Macro & policy */
function vMacro(){
  const g = S.d.indicators.filter(i=>["Macro","Equity"].includes(i.g));
  return h("div",{class:"grid"},
    ...macroDash(),
    h("section",{class:"panel c12",id:"policy"}, h("h2",null,"Policy, regulation & geopolitics"),
      h("div",{class:"alerts"}, S.d.policy.map(p=>h("div",{class:"al pol l"+p.lvl},
        h("div",{class:"alh"}, stEl(LVN[p.lvl],p.lvl), h("span",{class:"faint mono",style:"font-size:11px"},p.d?fmtDate(p.d):"")),
        h("div",null, link(p.url,p.x)," ",tagEl(p.t)))))),
    h("section",{class:"panel c12",id:"macro-ind"}, h("h2",null,"Rates, inflation, valuation: indicators"), indGrid(g)),
    chartPanel("ust10","US 10-yr Treasury yield (%)",[4.75,5.25,5.75]),
    chartPanel("real10","US 10-yr real yield (%)",[2.25,2.75,3.15]),
    chartPanel("pe","S&P 500 forward P/E (x)",[21,23])
  );
}

/* 9. Reports & method */
function vReports(){ const w = h("div"); w.append(vReport(), h("div",{style:"height:14px"}), vMethod()); return w; }

async function copyText(txt, label){
  try{ await navigator.clipboard.writeText(txt); toast(label+" copied to clipboard."); }
  catch(e){ showCopyBox(txt, label); }
}
function toast(m){ const t=h("div",{class:"msg",style:"position:fixed;bottom:16px;right:16px;z-index:9"},m); document.body.append(t); setTimeout(()=>t.remove(),2500); }
function showCopyBox(txt,label){
  const ta=h("textarea",{readonly:true,"aria-label":label}); ta.value=txt;
  const box=h("div",{class:"panel",style:"position:fixed;inset:auto 16px 16px 16px;z-index:9;max-width:720px;margin:0 auto"},h("div",{class:"ph"},label+": select and copy",h("button",{onclick:()=>box.remove()},"Close")),ta);
  document.body.append(box); ta.focus(); ta.select();
}

/* ---------- report ---------- */
function reportView(r, isLatest){
  const sc = S.d.scenarios;
  return h("article",{class:"rep"},
    h("div",{class:"chips"},h("span",{class:"chip acc"},fmtDate(r.date)),h("span",{class:"chip"},"Edition "+(r.edition||"")), r.no_change?h("span",{class:"chip"},"No material change"):null),
    h("h3",null,"1. Executive verdict"), h("p",null,r.verdict),
    h("h3",null,"2. Material verified developments"),
    h("ol",null,(r.developments||[]).map(x=>h("li",null, x.new===false?h("span",{class:"chip"},"repeat"):null," ",x.x," ",h("span",{class:"src",style:"display:inline"},tagEl(x.t)," ",fmtDate(x.d)," · ",link(x.url,"source"))))),
    h("h3",null,"3. Credit and macro"), h("p",null,r.credit_macro),
    h("h3",null,"4. Hyperscaler economics"), h("p",null,r.hyperscalers),
    h("h3",null,"5. Semiconductor cycle"), h("p",null,r.semis),
    h("h3",null,"6. OpenAI and Anthropic financing"), h("p",null,r.labs),
    r.ecosystem ? [h("h3",null,"6b. Ecosystem health, bubble signs and AI ROIC"), h("p",null,r.ecosystem)] : null,
    h("h3",null,"7. Leading indicators and red flags"), h("ul",{class:"tight"},(r.red_flags||[]).map(x=>h("li",null,x))),
    h("h3",null,"8. Scenario probabilities (3 / 6 / 12 months)"),
    isLatest ? h("ul",{class:"tight"}, sc.rows.map(x=>h("li",null,x.name+": "+x.p.join("% / ")+"%"))) : h("p",{class:"muted"},"See archive entry."),
    r.portfolio ? [h("h3",null,"9. Portfolio implications"), h("p",null,r.portfolio)] : null,
    h("h3",null,"10. Upcoming catalysts"),
    isLatest ? h("ul",{class:"tight"}, S.d.catalysts.map(c=>h("li",null,h("span",{class:"mono"},c.d?fmtDate(c.d):"Date TBC")," — ",c.e))) : h("p",{class:"muted"},"See archive entry.")
  );
}
function reportMd(r){
  const L=[`# AI-Cycle Daily Report — ${r.date}`,"",`## 1. Verdict`,r.verdict,"","## 2. Developments"];
  (r.developments||[]).forEach((x,i)=>L.push(`${i+1}. ${x.x} [${TAGN[x.t]}, ${x.d}](${x.url})`));
  if (r.ecosystem) L.push("","## Ecosystem health and AI ROIC",r.ecosystem);
  L.push("","## 3. Credit and macro",r.credit_macro,"","## 4. Hyperscalers",r.hyperscalers,"","## 5. Semis",r.semis,"","## 6. AI developers",r.labs,"","## 7. Red flags",...(r.red_flags||[]).map(x=>"- "+x),"","## 8. Scenarios");
  S.d.scenarios.rows.forEach(x=>L.push(`- ${x.name}: ${x.p.join("% / ")}% (3/6/12m)`));
  if (r.portfolio) L.push("","## 9. Portfolio",r.portfolio);
  L.push("","## 10. Catalysts",...S.d.catalysts.map(c=>`- ${c.d||"TBC"}: ${c.e}`));
  return L.join("\n");
}
function vReport(){
  const r = S.d.report;
  const q = h("input",{type:"search",id:"arch-q",placeholder:"Search archive","aria-label":"Search report archive"});
  const list = h("div");
  function drawArch(){
    list.textContent=""; const qq=q.value.trim().toLowerCase();
    (S.reps||[]).slice().reverse().filter(e=>!qq||JSON.stringify(e).toLowerCase().includes(qq)).forEach(e=>{
      list.append(h("details",null,h("summary",null,h("span",null,h("span",{class:"mono"},fmtDate(e.date))," · "+e.stage+" · "+e.conf)),
        h("div",{style:"margin-top:8px"}, reportView(e.report,false), e.scen?h("p",{class:"faint",style:"font-size:12px"},"Scenarios (exp/corr/bust, 3/6/12m): "+e.scen.map(x=>x.join("/")).join(" · ")):null)));
    });
    if (!list.childNodes.length) list.append(h("p",{class:"muted"},"No reports match."));
  }
  q.addEventListener("input",drawArch); drawArch();
  return h("div",{class:"grid"},
    h("section",{class:"panel c8",id:"report-today"}, h("h2",null,"Daily intelligence report",h("button",{onclick:()=>copyText(reportMd(r),"Report (Markdown)")},"Copy as Markdown")), reportView(r,true)),
    h("section",{class:"panel c4",id:"archive"}, h("h2",null,"Archive",h("small",null,(S.reps||[]).length+" reports")), q, h("div",{style:"margin-top:8px"},list))
  );
}
function vMethod(){
  const c = composite();
  return h("div",{class:"grid"},
    h("section",{class:"panel c6",id:"stages"}, h("h2",null,"Stage definitions"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Stage"),h("th",null,"Composite"),h("th",null,"What it looks like"))),h("tbody",null,
        [["Expansion","< 0.60","Demand and financing both healthy; spreads tight; capex self-funded."],
         ["Tipping-point watch","0.60–1.29","Demand strong, but marginal financing tightening or rates restrictive."],
         ["Tipping point","1.30–1.99","Financing failures at the margin; first capex guide cuts or contract renegotiations."],
         ["Breaking point","2.00–2.59","Defaults or distressed exchanges among builders; hyperscaler capex cuts; semis revisions turn negative."],
         ["Bust","≥ 2.60","Broad capex retrenchment, GPU oversupply, collateral values collapse."]].map(r=>h("tr",null,r.map(x=>h("td",null,x))))))),
      h("p",{class:"faint",style:"font-size:12px;margin-top:8px"},"Composite = mean of indicator levels (Normal 0, Watch 1, Stress 2, Distress 3) over indicators with a numeric value or an analyst score. Today: "+c.avg.toFixed(2)+" from "+c.n+" of "+c.total+". The published stage is an analyst call informed by the composite; any difference is explained in the audit trail.")),
    h("section",{class:"panel c6",id:"integrity"}, h("h2",null,"Data integrity rules"),
      h("ul",{class:"tight"},
        h("li",null,"Every value carries its observation date, source link and a tag: ",tagEl("V")," company filing or official statistic, ",tagEl("R")," reported by reputable media citing sources, ",tagEl("E")," estimate or derived arithmetic, ",tagEl("U")," unavailable."),
        h("li",null,"Values older than each series' freshness limit show a STALE badge. Stale values are never relabelled as current."),
        h("li",null,"Missing data shows Unavailable. Nothing is interpolated or invented."),
        h("li",null,"Each daily run checks new values against the prior run and flags moves beyond plausible ranges (e.g. 10-yr move >40bp, CDS move >50%) for re-verification before publishing."),
        h("li",null,"Executive changes, defaults and financing events are published only with a primary source or two independent reputable reports."),
        h("li",null,"Scenario probabilities are subjective. A run may move a probability by at most 5 points without a verified catalyst, and logs every move."))),
    h("section",{class:"panel c12",id:"thresholds"}, h("h2",null,"Alert thresholds"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Indicator"),h("th",null,"Group"),h("th",null,"Direction"),h("th",{class:"n"},"Watch"),h("th",{class:"n"},"Stress"),h("th",{class:"n"},"Distress"),h("th",{class:"n"},"Freshness limit"),h("th",null,"Now"))),
        h("tbody",null,S.d.indicators.map(i=>h("tr",null,h("td",null,i.label),h("td",{class:"muted"},i.g),h("td",{class:"muted"},i.th?(i.dir==="up"?"Higher is worse":"Lower is worse"):"Analyst"),
          (i.th||["—","—","—"]).map(x=>h("td",{class:"n"},x)), h("td",{class:"n"},i.maxage+"d"), h("td",null,lvEl(indLevel(i))))))))),
    h("section",{class:"panel c12",id:"audit"}, h("h2",null,"Classification audit trail"),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Time"),h("th",null,"From"),h("th",null,"To"),h("th",null,"Confidence"),h("th",null,"Reason"))),
        h("tbody",null,S.d.audit.slice().reverse().map(a=>h("tr",null,h("td",{class:"mono"},new Date(a.ts).toLocaleString("en-AU",{timeZone:"Australia/Melbourne"})),h("td",null,a.from||"—"),h("td",null,a.to),h("td",null,a.conf),h("td",null,a.reason)))))),
      h("p",{class:"faint",style:"font-size:12px;margin-top:8px"},S.d.meta.data_note)),
    chartPanel("composite","Indicator composite history",[0.6,1.3,2.0],"c12")
  );
}

/* ---------- router ---------- */
const VIEWS = {overview:vOverview, capital:vCapital, equities:vEquities, adoption:vAdoption, compute:vCompute, vc:vVC, calendar:vCalendar, build:vBuild, macro:vMacro, reports:vReports};
function route(){
  let cur = (location.hash||"").replace("#",""); if (!VIEWS[cur]) cur = "overview";
  renderTabs(cur);
  const main = document.getElementById("main"); main.textContent="";
  try{ main.append(VIEWS[cur]()); }
  catch(e){ main.append(h("div",{class:"msg warn"},"This section failed to render: "+e.message)); console.error(e); }
  window.scrollTo(0,0);
}

/* ---------- boot ---------- */
async function getJSON(p){ const r = await fetch(p,{cache:"no-store"}); if(!r.ok) throw new Error(p+" "+r.status); return r.json(); }
async function boot(){
  try{
    const [d,hi,re] = await Promise.all([getJSON("data/latest.json"), getJSON("data/history.json").catch(()=>({series:{}})), getJSON("data/reports.json").catch(()=>[])]);
    S.d=d; S.hist=hi; S.reps=re;
  }catch(e){
    document.getElementById("main").textContent="";
    document.getElementById("main").append(h("div",{class:"msg warn"},"Could not load the research data ("+e.message+"). Reload the page; if this persists, the last daily run may have failed to publish."));
    return;
  }
  renderStatus(); route();
  window.addEventListener("hashchange", route);
}
boot();
})();
