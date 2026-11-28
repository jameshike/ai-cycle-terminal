/* AI-Cycle Risk Terminal — client. Data: data/latest.json, data/history.json, data/reports.json (written by the daily 06:00 Melbourne research run). */
(function(){
"use strict";
const S = { d:null, hist:null, reps:null, pf:null, db:null, uid:null, saveMode:"none", hOpen:{} };
const TABS = [["overview","Overview"],["ecosystem","Ecosystem health"],["models","Models & tokens"],["roic","Adoption & ROIC"],["credit","AI credit"],["hyperscalers","Hyperscalers"],["semis","Semis"],["labs","AI developers"],["macro","Macro"],["report","Daily report"],["method","Method & audit"]];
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
    if (u === "%" && Number.isInteger(v)) str = v.toFixed(2);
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

/* ---------- views ---------- */
function vOverview(){
  const v = S.d.verdict, c = composite(), sc = S.d.scenarios;
  const ladder = h("div",{class:"ladder",role:"list","aria-label":"Cycle stages"}, S.d.stages.map((n,i)=>h("div",{role:"listitem",class:"s"+i+(i===v.stage_index?" on":"")}, n)));
  const disagree = c.band !== v.stage_index;
  const left = h("div",null,
    h("div",{class:"muted",style:"font-size:12px;letter-spacing:.08em;text-transform:uppercase"},"AI-cycle classification"),
    ladder,
    h("div",{class:"stage",style:"color:var(--"+["ok","watch","stress","distress","distress"][v.stage_index]+")"}, v.stage),
    h("div",{class:"chips"},
      h("span",{class:"chip acc"},"Confidence: "+v.confidence),
      h("span",{class:"chip"}, v.changed ? "Changed from "+v.prev_stage : (v.prev_stage? "Unchanged since yesterday" : "First edition: no prior day")),
      h("span",{class:"chip"},"Indicator composite "+c.avg.toFixed(2)+" → "+S.d.stages[c.band]+" ("+c.n+"/"+c.total+" scored)")),
    disagree ? h("div",{class:"msg warn"},"The indicator composite points to "+S.d.stages[c.band]+", but the analyst call is "+v.stage+". See the audit trail for the reason.") : null,
    h("p",{class:"headline"}, v.headline),
    h("ul",{class:"tight"}, v.summary.map(x=>h("li",null,x))),
    h("div",{class:"bear"}, h("h3",null,"Bear case"), h("p",{style:"margin:0"}, v.bear_case))
  );
  const scen = h("div",null,
    h("div",{class:"tw"}, h("table",{class:"sc"},
      h("thead",null,h("tr",null,h("th",null,"Scenario"), sc.horizons.map(x=>h("th",null,x)))),
      h("tbody",null, sc.rows.map(r=>h("tr",null, h("td",null,h("b",null,r.name)),
        r.p.map((p,i)=>h("td",null, h("div",{class:"pbar"}, h("i",{style:"width:"+Math.round(p*0.9)+"px;"+(r.id==="bust"?"background:var(--distress)":r.id==="corr"?"background:var(--watch)":"")}), h("span",null,p+"%"),
          r.prev && r.prev[i]!=null && r.prev[i]!==p ? h("span",{class:"faint",style:"min-width:0"},(p>r.prev[i]?"+":"")+(p-r.prev[i])) : null)))))))),
    h("div",{style:"margin-top:8px"}, sc.rows.map(r=>h("details",null, h("summary",null,r.name),
      h("p",{class:"muted",style:"margin-top:6px"},r.def),
      h("div",{class:"cols2"},
        h("div",null,h("div",{class:"faint",style:"font-size:11px;text-transform:uppercase;letter-spacing:.06em"},"Would confirm"),h("ul",{class:"tight"},r.confirm.map(x=>h("li",null,x)))),
        h("div",null,h("div",{class:"faint",style:"font-size:11px;text-transform:uppercase;letter-spacing:.06em"},"Would invalidate"),h("ul",{class:"tight"},r.invalidate.map(x=>h("li",null,x)))))))),
    h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"}, sc.method)
  );
  const ev = h("section",{class:"panel c12",id:"evidence"}, h("h2",null,"Evidence"),
    h("div",{class:"ev"},
      h("div",null,h("h3",null,"Pointing toward stress"),h("ul",{class:"tight"},v.evidence_for.map(e=>h("li",null,link(e.url,e.x))))),
      h("div",null,h("h3",null,"Pointing toward expansion"),h("ul",{class:"tight"},v.evidence_against.map(e=>h("li",null,link(e.url,e.x)))))),
    h("div",{class:"cols2",style:"margin-top:10px"},
      h("div",{class:"msg"},h("b",null,"Escalate: "),v.would_upgrade),
      h("div",{class:"msg"},h("b",null,"De-escalate: "),v.would_downgrade)));
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"verdict"}, h("div",{class:"verdict"}, left, h("div",null, h("div",{class:"ph"},"Scenario probabilities",h("small",null,"subjective")), scen))),
    S.d.eco ? ecoStrip() : null,
    h("section",{class:"panel c12",id:"indicators"}, h("h2",null,"Leading indicators", h("small",null,"stripe = alert level vs thresholds")), indGrid(S.d.indicators)),
    ev,
    chartPanel("crwvcds","CoreWeave 5-yr CDS (bp)",[600,1000,1500]),
    chartPanel("ust10","US 10-yr Treasury yield (%)",[4.75,5.25])
  );
}
function indGrid(list){
  return h("div",{class:"ind"}, list.map(i=>{
    const l = indLevel(i), f = fmtV(i.val);
    return h("div",{class:"ic l"+(l==null?"n":l),id:"ind-"+i.id},
      h("div",{class:"lab"},h("span",null,i.label),lvEl(l)),
      h("div",{class:"val"+(f?"":" u")}, f || "Unavailable"),
      h("div",{class:"meta"}, srcLine(i.val, i.maxage)),
      i.th ? h("div",{class:"thr"}, (i.dir==="up"?"≥ ":"≤ ")+"watch "+i.th[0]+" · stress "+i.th[1]+" · distress "+i.th[2]) : h("div",{class:"thr"},"Analyst-scored"),
      i.note ? h("div",{class:"note"}, i.note) : null);
  }));
}
function kvList(rows, maxAge){
  return h("div",{class:"kv"}, rows.map(([k,o])=>[h("div",{class:"k"},k), h("div",{class:"v"}, valCell(o, maxAge))]));
}
function vCredit(){
  const g = S.d.indicators.filter(i=>i.g==="AI credit"||i.g==="Credit");
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"credit-stress"}, h("h2",null,"Credit-stress board"), indGrid(g)),
    chartPanel("crwvcds","CoreWeave 5-yr CDS (bp)",[600,1000,1500],"c4"),
    chartPanel("crwvbond","CoreWeave 9.625% 2032 YTM (%)",[10,13,18],"c4"),
    chartPanel("orclcds","Oracle 5-yr CDS (bp)",[150,250,400],"c4"),
    h("section",{class:"c12",id:"issuers"}, h("div",{class:"cardgrid"}, S.d.credit.map(c=>h("article",{class:"card",id:"cr-"+c.tk.replace(/[^A-Za-z0-9]/g,"")},
      h("h3",null,c.name,h("span",{class:"mono"},c.tk+" · "+c.role),lvEl(c.level)),
      kvList(c.m),
      c.flags && c.flags.length ? h("ul",{class:"tight",style:"margin-top:8px;font-size:12.5px"}, c.flags.map((f,i)=>h("li",null, link(c.src_flags&&c.src_flags[i], f)))) : null)))),
    h("section",{class:"panel c12",id:"exposures"}, h("h2",null,"Interconnected exposures",h("small",null,"who is funding whom")),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"From"),h("th",null,"To"),h("th",null,"Exposure"),h("th",null,"Tag"))),
        h("tbody",null,S.d.links.map(l=>h("tr",null,h("td",null,l[0]),h("td",null,l[1]),h("td",null,l[2]),h("td",null,tagEl(l[3]))))))),
      h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},"Circular flows (suppliers investing in customers that buy their chips) raise reported demand without new end-user cash. A rise in these links is a late-cycle flag."))
  );
}
function vHyp(){
  const H = S.d.hyperscalers;
  const row = (lab, key, max) => h("tr",null,h("td",{class:"muted"},lab), H.map(x=>h("td",null, valCell(x[key], max))));
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"hyp-table"}, h("h2",null,"Latest quarter", h("small",null,"Sep-2026 quarter; Oracle Aug-2026")),
      h("div",{class:"tw"},h("table",null,
        h("thead",null,h("tr",null,h("th",null,""),H.map(x=>h("th",null,x.name+" ("+x.tk+")")))),
        h("tbody",null,
          h("tr",null,h("td",{class:"muted"},"Period"),H.map(x=>h("td",{class:"mono"},x.period))),
          row("Cloud / revenue","cloud",120), row("Capex","capex",120), row("Free cash flow","fcf",120),
          row("Capex guide","guide",120), row("Cloud op. margin","margin",120),
          h("tr",null,h("td",{class:"muted"},"Funding"),H.map(x=>h("td",null,h("b",{style:/Self/.test(x.funding)?"color:var(--ok)":/equity|Debt/.test(x.funding)?"color:var(--stress)":""},x.funding)))),
          h("tr",null,h("td",{class:"muted"},"Notes"),H.map(x=>h("td",{style:"font-size:12px;min-width:200px"},x.other)))))),
      h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},S.d.hyp_note)),
    chartPanel("capex","Big-4 quarterly capex ($B)",null,"c6"),
    h("section",{class:"panel c6",id:"hyp-read"}, h("h2",null,"Assessment"), h("p",null,S.d.report.hyperscalers),
      h("p",{class:"muted"},"Self-funded: capex covered by operating cash flow. Debt- or equity-dependent: capex exceeds operating cash and the gap is financed externally. Only Microsoft was self-funded in the latest quarter."))
  );
}
function vSemis(){
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"semis-read"}, h("h2",null,"Cycle read"), h("p",null,S.d.report.semis),
      h("ul",{class:"tight",style:"margin-top:6px"}, S.d.semis_ctx.map(o=>h("li",null, o.v, " ", srcLine(o))))),
    h("section",{class:"c12"}, h("div",{class:"cardgrid"}, S.d.semis.map(c=>h("article",{class:"card",id:"semi-"+c.tk.replace(/[^A-Za-z0-9]/g,"")},
      h("h3",null,c.name,h("span",{class:"mono"},c.tk),h("span",{class:"chip"},c.sig)), kvList(c.m),
      c.note ? h("p",{class:"muted",style:"font-size:12.5px;margin-top:8px"},c.note) : null))))
  );
}
function vLabs(){
  return h("div",{class:"grid"},
    h("section",{class:"panel c12"}, h("h2",null,"Read"), h("p",null,S.d.report.labs),
      h("p",{class:"faint",style:"font-size:12px"},"Tags: V = company disclosure; R = reported by media citing sources; E = estimate or derived. Private-company figures are rarely audited.")),
    h("section",{class:"c12"}, h("div",{class:"cardgrid"}, S.d.labs.map(l=>h("article",{class:"card",id:"lab-"+l.name},
      h("h3",null,l.name), kvList(l.m), h("p",{style:"margin-top:8px;font-size:13px"},l.assess)))))
  );
}
function vMacro(){
  const g = S.d.indicators.filter(i=>["Macro","Equity","Credit"].includes(i.g));
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"macro-ind"}, h("h2",null,"Rates, credit, valuation"), indGrid(g)),
    chartPanel("ust10","US 10-yr Treasury yield (%)",[4.75,5.25,5.75]),
    chartPanel("real10","US 10-yr real yield (%)",[2.25,2.75,3.15]),
    chartPanel("ndq","Nasdaq Composite",null),
    chartPanel("spx","S&P 500",null),
    chartPanel("pe","S&P 500 forward P/E (x)",[21,23]),
    chartPanel("hy","US high-yield OAS (bp)",[325,450,600]),
    h("section",{class:"panel c12"}, h("h2",null,"Not yet sourced"),
      h("p",{class:"muted"},"US investment-grade OAS, real GDP growth and the Philadelphia Semiconductor index level are not in this run. The build environment cannot reach FRED directly; the daily run fills these from published sources when it finds a dated print."))
  );
}

/* ---------- ecosystem health (models, tokens, build-out, adoption, capital, ROIC) ---------- */
const ECON = ["Healthy","Watch","Stressed","Breaking"];
function stEl(txt, l){ return h("span",{class:"lv lv"+(l==null?"n":l)}, txt); }
function ecoStrip(){
  const e = S.d.eco, bc = e.bubble_count || {};
  const near = e.tipping.filter(t=>t.lvl>=2).map(t=>t.name);
  return h("section",{class:"panel c12",id:"eco-strip"},
    h("h2",null,"Ecosystem health", h("small",null,"score "+e.score.toFixed(2)+" · 0 healthy → 3 breaking")),
    h("div",{class:"ecostrip"},
      h("div",null,
        h("div",{class:"stage",style:"font-size:22px;color:var(--"+["ok","watch","stress","distress"][Math.min(3,Math.round(e.score))]+")"}, e.status),
        h("p",{class:"headline",style:"font-size:14px"}, e.headline),
        h("div",{class:"chips"},
          h("span",{class:"chip"},"Bubble signs: "+(bc.Present||0)+" present · "+(bc.Partial||0)+" partial · "+(bc.Absent||0)+" absent"),
          near.length ? h("span",{class:"chip acc"},"Nearest trigger: "+near[0]) : null,
          h("a",{href:"#ecosystem",class:"chip"},"Open ecosystem view →"))),
      h("div",{class:"pillrow"}, e.pillars.map(p=>h("a",{href:p.id==="models"||p.id==="tokens"?"#models":p.id==="roic"||p.id==="adoption"?"#roic":"#ecosystem",class:"pill l"+p.lvl},
        h("span",{class:"pn"},p.name), stEl(ECON[p.lvl],p.lvl))))));
}
function vEco(){
  const e = S.d.eco;
  const pill = e.pillars.map(p=>h("article",{class:"card pcard l"+p.lvl,id:"pil-"+p.id},
    h("h3",null,p.name, stEl(ECON[p.lvl],p.lvl)),
    h("p",{style:"font-size:13px;margin-top:6px"},p.read),
    p.m && p.m.length ? kvList(p.m) : (p.id==="roic" ? h("p",null,h("a",{href:"#roic"},"See the ROIC estimate →")) : null)));
  const bub = h("div",{class:"tw"},h("table",null,
    h("thead",null,h("tr",null,h("th",null,"Bubble sign"),h("th",null,"Status"),h("th",null,"Evidence"))),
    h("tbody",null,e.bubble.map(b=>h("tr",null,h("td",null,h("b",null,b.sign)),h("td",null,stEl(b.status,b.lvl)),h("td",{style:"font-size:12.5px"},b.ev," ",h("span",{class:"src",style:"display:inline"},link(b.url,"source"))))))));
  const tipTable = kind => h("div",{class:"tw"},h("table",null,
    h("thead",null,h("tr",null,h("th",null,kind+" point"),h("th",null,"Now"),h("th",null,"Trigger"),h("th",null,"Status"))),
    h("tbody",null,e.tipping.filter(t=>t.kind===kind).map(t=>h("tr",null,h("td",null,t.name),h("td",{class:"mono",style:"font-size:12px"},t.now),h("td",{class:"mono",style:"font-size:12px"},t.trigger),h("td",null,stEl(t.status,t.lvl)))))));
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"eco-verdict"}, h("h2",null,"Is the AI ecosystem healthy?",h("small",null,"analyst view, updated daily")),
      h("div",{class:"stage",style:"color:var(--"+["ok","watch","stress","distress"][Math.min(3,Math.round(e.score))]+")"}, e.status+" · "+e.score.toFixed(2)),
      h("p",{class:"headline"},e.headline), h("p",{class:"muted"},e.summary),
      h("div",{class:"bear"},h("h3",null,"Bear case"),h("p",{style:"margin:0"},S.d.verdict.bear_case))),
    h("section",{class:"c12"}, h("div",{class:"cardgrid"}, pill)),
    h("section",{class:"panel c12",id:"bubble"}, h("h2",null,"Bubble checklist",h("small",null,(e.bubble_count.Present||0)+" of "+e.bubble.length+" present")), bub,
      h("p",{class:"faint",style:"font-size:11.5px;margin-top:8px"},"Present = clearly visible now; Partial = visible in part of the market; Absent = not seen. Classic capex bubbles (railways, telecom 2000, shale) broke when financing tightened before cash returns arrived, not when demand disappeared.")),
    h("section",{class:"panel c6",id:"tipping"}, h("h2",null,"Tipping points",h("small",null,"→ stage 'Tipping point'")), tipTable("Tipping")),
    h("section",{class:"panel c6",id:"breaking"}, h("h2",null,"Breaking points",h("small",null,"→ stage 'Breaking point'")), tipTable("Breaking")),
    chartPanel("eco","Ecosystem health score (0 healthy → 3 breaking)",[1,2,2.6],"c6"),
    chartPanel("composite","Cycle-risk composite",[0.6,1.3,2.0],"c6")
  );
}
function vModels(){
  const e = S.d.eco;
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"models-read"}, h("h2",null,"Frontier models",h("small",null,"November releases")),
      h("p",null,e.pillars.find(p=>p.id==="models").read),
      h("div",{class:"tw"},h("table",null,
        h("thead",null,h("tr",null,h("th",null,"Date"),h("th",null,"Lab"),h("th",null,"Model"),h("th",null,"Price in/out per Mtok"),h("th",{class:"n"},"AA index"),h("th",null,"Note"))),
        h("tbody",null,e.models.map(m=>h("tr",null,h("td",{class:"mono"},fmtDate(m.d)),h("td",null,m.lab),h("td",null,h("b",null,m.model)),h("td",{class:"mono"},m.price),h("td",{class:"n mono"},m.score),h("td",{style:"font-size:12.5px"},m.note)))))),
      h("p",{class:"muted",style:"font-size:12.5px;margin-top:8px"},e.models_note),
      h("p",{class:"src"},"Sources: ",e.models_src.map((x,i)=>[i?" · ":"",link(x.url,x.s)]))),
    h("section",{class:"panel c6",id:"tokens"}, h("h2",null,"Token demand & pricing"), h("p",{style:"font-size:13px"},e.pillars.find(p=>p.id==="tokens").read), kvList(e.tokens)),
    chartPanel("ortok","OpenRouter monthly tokens (trillions)",null,"c6"),
    chartPanel("gtok","Google first-party API tokens per minute (billions)",null,"c6"),
    h("section",{class:"panel c6",id:"infra"}, h("h2",null,"Infrastructure build-out"), h("p",{style:"font-size:13px"},e.pillars.find(p=>p.id==="infra").read), kvList(e.pillars.find(p=>p.id==="infra").m)),
    chartPanel("capex","Big-4 quarterly capex ($B)",null,"c12")
  );
}
function vRoic(){
  const e = S.d.eco, R = e.roic;
  return h("div",{class:"grid"},
    h("section",{class:"panel c6",id:"adoption"}, h("h2",null,"Adoption & monetisation"), h("p",{style:"font-size:13px"},e.pillars.find(p=>p.id==="adoption").read), kvList(e.adoption)),
    chartPanel("adopt","US businesses paying for AI (Ramp, %)",null,"c6"),
    h("section",{class:"panel c12",id:"roic-est"}, h("h2",null,"AI ROIC",h("small",null,"estimate: return on incremental invested capital")),
      h("p",{class:"headline"},R.headline),
      h("div",{class:"cols2"},
        h("div",null,h("div",{class:"ph"},"Industry calculation (Big-4)"),kvList(R.calc)),
        h("div",null,h("div",{class:"ph"},"By company"),kvList(R.cos))),
      h("div",{class:"msg",style:"margin-top:12px"},h("b",null,"Method. "),R.method),
      h("p",{class:"src"},"Frameworks: ",R.src.map((x,i)=>[i?" · ":"",link(x.url,x.s)])))
  );
}

/* ---------- portfolio ---------- */
function pfDefault(){ return {cash:0, rows:{}, updated:null}; }
function pfGet(t){ return (S.pf.rows[t] = S.pf.rows[t] || {w:null,tgt:null}); }
function lookThrough(){
  const H = S.d.holdings, etf = S.d.etf, groups = S.d.ai_groups;
  const w = t => { const r = S.pf.rows[t]; return r && typeof r.w === "number" ? r.w : 0; };
  const out = {};
  for (const g in groups){
    const tks = groups[g]; let direct=0, via=0; const parts=[];
    tks.forEach(t=>{ direct += w(t); });
    for (const e in etf){ const ew = w(e); if(!ew) continue; tks.forEach(t=>{ const x = etf[e].w[t]; if (x){ const c = ew*x/100; via += c; parts.push([e,t,c]); } }); }
    out[g] = {direct, via, total:direct+via, parts};
  }
  const missing = Object.keys(etf).filter(e=>w(e)>0 && !Object.keys(etf[e].w).length);
  return {out, missing};
}
function vPortfolio(){
  const H = S.d.holdings;
  const buckets = [...new Set(H.map(x=>x.bucket))];
  const st = h("div",{class:"msg",id:"pf-status"}, saveNote());
  const q = h("input",{type:"search",id:"pf-q",placeholder:"Filter ticker or name","aria-label":"Filter holdings"});
  const bsel = h("select",{id:"pf-bucket","aria-label":"Bucket"}, h("option",{value:""},"All buckets"), buckets.map(b=>h("option",{value:b},b)));
  const rsel = h("select",{id:"pf-rating","aria-label":"Rating"}, h("option",{value:""},"All ratings"), ["Buy","Hold","Trim","Sell","Watch"].map(b=>h("option",{value:b},b)));
  const cash = h("input",{type:"number",id:"pf-cash",step:"0.1",min:"0",value:S.pf.cash||0,"aria-label":"Cash weight %"});
  const tbody = h("tbody");
  const sumEl = h("span",{class:"mono"});
  const lt = h("div",{id:"pf-lt"});
  function sums(){
    let cur=+S.pf.cash||0, tgt=0; H.forEach(x=>{const r=S.pf.rows[x.t]; if(r){ if(typeof r.w==="number") cur+=r.w; if(typeof r.tgt==="number") tgt+=r.tgt; }});
    sumEl.textContent = "Current "+cur.toFixed(1)+"% (incl. cash) · Target "+tgt.toFixed(1)+"%";
    sumEl.style.color = Math.abs(cur-100)>0.5 && cur>0 ? "var(--stress)" : "";
  }
  function numIn(t, key){
    const r = pfGet(t);
    const el = h("input",{type:"number",step:"0.1",min:"0",max:"100",value:r[key]==null?"":r[key],"aria-label":t+" "+(key==="w"?"current":"target")+" weight %",id:"pf-"+key+"-"+t});
    el.addEventListener("click",e=>e.stopPropagation());
    el.addEventListener("input",()=>{ const v = el.value===""?null:+el.value; pfGet(t)[key] = (v==null||isNaN(v))?null:v; markDirty(); sums(); drawLT(); draw(); });
    return el;
  }
  function draw(){
    tbody.textContent="";
    const qq = q.value.trim().toLowerCase();
    H.filter(x=>(!bsel.value||x.bucket===bsel.value)&&(!rsel.value||x.rating===rsel.value)&&(!qq||(x.t+" "+x.name).toLowerCase().includes(qq))).forEach(x=>{
      const r = pfGet(x.t); const drift = (typeof r.w==="number"&&typeof r.tgt==="number") ? r.w-r.tgt : null;
      const tr = h("tr",{class:"hrow",tabindex:"0","aria-expanded":S.hOpen[x.t]?"true":"false",onclick:()=>{S.hOpen[x.t]=!S.hOpen[x.t]; draw();},onkeydown:e=>{if(e.key==="Enter"){S.hOpen[x.t]=!S.hOpen[x.t];draw();}}},
        h("td",null,h("b",{class:"mono"},x.t),h("span",{class:"src"},x.name)),
        h("td",{class:"muted",style:"font-size:12px"},x.bucket),
        h("td",null, valCell(x.price, 5)),
        h("td",null,x.sens),
        h("td",null,h("span",{class:"rating r-"+x.rating},x.rating)),
        h("td",{class:"n"},numIn(x.t,"w")),
        h("td",{class:"n"},numIn(x.t,"tgt")),
        h("td",{class:"n mono",style:drift==null?"":Math.abs(drift)>=1?"color:var(--stress)":""}, drift==null?"—":(drift>0?"+":"")+drift.toFixed(1)));
      tbody.append(tr);
      if (S.hOpen[x.t]) tbody.append(h("tr",{class:"det"},h("td",{colspan:"8"},
        h("div",{class:"cols2"},
          h("div",null,h("b",null,"10-year thesis. "),x.thesis,h("br"),h("b",null,"Tactical 3-12m. "),x.tactical),
          h("div",null,h("b",null,"Key risks. "),x.risks,h("br"),h("b",null,"Forward P/E: "),fmtV(x.fpe)||"Unavailable",h("b",null," · EPS growth: "),fmtV(x.eps_g)||"Unavailable")))));
    });
  }
  function drawLT(){
    lt.textContent="";
    const {out, missing} = lookThrough();
    const any = Object.values(S.pf.rows).some(r=>typeof r.w==="number"&&r.w>0);
    if (!any){ lt.append(h("p",{class:"muted"},"Enter current weights in the table to see look-through exposure.")); return; }
    lt.append(h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Exposure"),h("th",{class:"n"},"Direct"),h("th",{class:"n"},"Via ETFs"),h("th",{class:"n"},"Total"))),
      h("tbody",null,Object.keys(out).map(g=>h("tr",null,h("td",null,g),h("td",{class:"n"},out[g].direct.toFixed(2)+"%"),h("td",{class:"n"},out[g].via.toFixed(2)+"%"),h("td",{class:"n",style:"font-weight:600"},out[g].total.toFixed(2)+"%")))))));
    const nv = out["Nvidia"]; if (nv && nv.parts.length) lt.append(h("p",{class:"faint",style:"font-size:12px;margin-top:6px"},"Nvidia via ETFs: "+nv.parts.map(p=>p[0]+" "+p[2].toFixed(2)+"%").join(" · ")));
    if (missing.length) lt.append(h("div",{class:"msg warn",style:"margin-top:8px"},"No holdings data yet for "+missing.join(", ")+"; their AI exposure is not counted, so totals are understated."));
    lt.append(h("p",{class:"faint",style:"font-size:11.5px"}, "ETF weights: "+Object.keys(S.d.etf).map(e=>e+" "+(S.d.etf[e].d?fmtDate(S.d.etf[e].d):"n/a")).join(" · ")+". Partial top-holding lists; refreshed by the daily run."));
  }
  [q,bsel,rsel].forEach(el=>el.addEventListener("input",draw));
  cash.addEventListener("input",()=>{ S.pf.cash = +cash.value||0; markDirty(); sums(); });
  const saveBtn = h("button",{class:"pri",id:"pf-save",onclick:savePf},"Save portfolio");
  const csvBtn = h("button",{id:"pf-csv",onclick:()=>copyText(pfCsv(),"Portfolio CSV")},"Copy as CSV");
  draw(); sums(); drawLT();
  return h("div",{class:"grid"},
    h("section",{class:"panel c12",id:"holdings"}, h("h2",null,"Holdings",h("small",null,"click a row for thesis")),
      st,
      h("div",{class:"ctrl"},q,bsel,rsel,h("label",{for:"pf-cash",class:"muted"},"Cash %"),cash,saveBtn,csvBtn,sumEl),
      h("div",{class:"tw"},h("table",null,h("thead",null,h("tr",null,h("th",null,"Ticker"),h("th",null,"Bucket"),h("th",null,"Price"),h("th",null,"AI sensitivity"),h("th",null,"View"),h("th",{class:"n"},"Current %"),h("th",{class:"n"},"Target %"),h("th",{class:"n"},"Drift"))),tbody))),
    h("section",{class:"panel c7",id:"lookthrough"}, h("h2",null,"Look-through AI exposure"), lt),
    h("section",{class:"panel c5",id:"pf-implications"}, h("h2",null,"Portfolio implications"), h("p",null,S.d.report.portfolio),
      h("p",{class:"faint",style:"font-size:11.5px"},"Valuation inputs are filled by the daily run where a dated source exists."))
  );
}
function saveNote(){
  if (S.saveMode==="db") return "Saved privately to your account. Only you can read it.";
  if (S.saveMode==="local") return "Account storage is unavailable in this view; weights are kept in this browser only.";
  return "Connecting to private storage…";
}
let dirty=false; function markDirty(){ dirty=true; const b=document.getElementById("pf-save"); if(b) b.textContent="Save portfolio •"; }
async function savePf(){
  S.pf.updated = new Date().toISOString();
  const st = document.getElementById("pf-status");
  try{
    if (S.saveMode==="db"){ await S.db.doc("data/users/"+S.uid+"/portfolio").set(JSON.parse(JSON.stringify(S.pf))); }
    else { localStorage.setItem("aicycle.pf", JSON.stringify(S.pf)); }
    dirty=false; const b=document.getElementById("pf-save"); if(b) b.textContent="Saved";
    if (st) st.textContent = saveNote() + " Last saved " + new Date().toLocaleTimeString("en-AU") + ".";
  }catch(e){
    if (st){ st.className="msg warn"; st.textContent="Save failed ("+(e&&e.code||"error")+"). Your edits are still on screen; try again."; }
  }
}
function pfCsv(){
  const rows=[["ticker","name","bucket","view","current_pct","target_pct"]];
  S.d.holdings.forEach(x=>{const r=S.pf.rows[x.t]||{}; rows.push([x.t,x.name,x.bucket,x.rating,r.w??"",r.tgt??""]);});
  rows.push(["CASH","Cash","","",S.pf.cash||0,""]);
  return rows.map(r=>r.map(c=>/[,"]/.test(String(c))?'"'+String(c).replace(/"/g,'""')+'"':c).join(",")).join("\n");
}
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
const VIEWS = {overview:vOverview, ecosystem:vEco, models:vModels, roic:vRoic, credit:vCredit, hyperscalers:vHyp, semis:vSemis, labs:vLabs, macro:vMacro, report:vReport, method:vMethod};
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
async function initStore(){
  S.pf = pfDefault();
  try{ const l = localStorage.getItem("aicycle.pf"); if (l) S.pf = Object.assign(pfDefault(), JSON.parse(l)); }catch(e){}
  if (!window.claude || !window.claude.use){ S.saveMode="local"; return; }
  try{
    const [db,user] = await Promise.all([claude.use("db"), claude.use("user")]);
    const uid = user ? await user.id() : null;
    if (!db || !uid){ S.saveMode="local"; return; }
    S.db=db; S.uid=uid;
    const timer = new Promise(res=>setTimeout(()=>res(null),10000));
    const snap = await Promise.race([db.doc("data/users/"+uid+"/portfolio").get(), timer]);
    if (snap && snap.exists){ S.pf = Object.assign(pfDefault(), JSON.parse(JSON.stringify(snap.data()))); }
    S.saveMode = snap===null ? "local" : "db";
  }catch(e){ S.saveMode="local"; }
}
async function boot(){
  try{
    const [d,hi,re] = await Promise.all([getJSON("data/latest.json"), getJSON("data/history.json").catch(()=>({series:{}})), getJSON("data/reports.json").catch(()=>[])]);
    S.d=d; S.hist=hi; S.reps=re;
  }catch(e){
    document.getElementById("main").textContent="";
    document.getElementById("main").append(h("div",{class:"msg warn"},"Could not load the research data ("+e.message+"). Reload the page; if this persists, the last daily run may have failed to publish."));
    return;
  }
  S.pf = pfDefault();
  renderStatus(); route();
  window.addEventListener("hashchange", route);
  initStore().then(()=>{ if ((location.hash||"").replace("#","")==="portfolio" && !dirty) route(); else { const st=document.getElementById("pf-status"); if(st) st.textContent=saveNote(); } });
}
boot();
})();
