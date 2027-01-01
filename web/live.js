/* 로봇 속보 · 트렌드 순위 · 내 관심 기업 · 캘린더
 * 자료: 속보와 순위 = News_Summary 저장소 live 브랜치의 robot-live.json (30분마다 덮어쓰는 파일 하나, AI 는 제목 옮기기만)
 *       일정 = 이 앱의 행사(conferences)·실적일(quotes)·로드맵(companies.roadmap)
 * 관심 기업은 이 기기에만 있고 어디에도 보내지 않는다. 파일을 못 받으면 속보와 순위만 숨고 나머지는 그대로 돈다.
 */
window.RadarLive = function (A) {
  "use strict";
  const { $, L, LOC, esc, store, coName } = A;
  const URL_LIVE = "https://raw.githubusercontent.com/dkwo284-max/News_Summary/live/robot-live.json";
  let V = null, vReq = null, vAt = 0, rot = 0;
  const st = { f: "all", src: "", topic: "", n: 30, open: new Set(), cf: "all", cn: 12, tOpen: false, pick: false, all: false };
  const ko = (i) => L(i.ko || i.t, i.en || i.t);
  const https = (u) => (/^https:\/\//.test(u || "") ? u : "");
  const co = (id) => A.byId()[id];
  function ago(iso) {
    const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60000);
    if (m < 60) return L(`${Math.max(1, Math.round(m))}분 전`, `${Math.max(1, Math.round(m))} min ago`);
    if (m < 60 * 24) return L(`${Math.round(m / 60)}시간 전`, `${Math.round(m / 60)} h ago`);
    return L(`${Math.round(m / 1440)}일 전`, `${Math.round(m / 1440)} d ago`);
  }
  const hue = (s) => { let h = 7; for (const c of String(s)) h = (h * 33 + c.charCodeAt(0)) % 360; return h; };
  const show = (i) => !i.hide && !i.hold;

  /* ---------- 받기 ---------- */
  function ensure(force) {
    if (vReq && !force) return vReq;
    if (force && Date.now() - vAt < 60000) return vReq;
    vAt = Date.now();
    vReq = fetch(URL_LIVE, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
      if (d && Array.isArray(d.items)) V = d; else if (!V) V = false;
      if (!V) vReq = null;                       // 못 받았으면 다음에 열 때 다시
      draw();
      return V;
    });
    return vReq;
  }
  function draw() {
    if (A.cur() === "home/") { trend("#trend"); my(); }
    if (A.cur() === "news/live") live();
  }
  // 화면을 보고 있을 때만 5분마다 새로 받는다
  setInterval(() => { if (!document.hidden && V !== null && Date.now() - vAt > 290000 && ["home/", "news/live"].includes(A.cur())) ensure(true); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && V && Date.now() - vAt > 290000) ensure(true); });

  /* ---------- 트렌드 순위: 한 줄로 돌아가고, 누르면 열 개가 펼쳐진다 ---------- */
  const move = (t) => t.d == null ? `<i class="lv-m" title="${L("어제 자료를 모으는 중", "yesterday's data is still building")}">–</i>`
    : t.d === "new" ? `<i class="lv-m new">NEW</i>`
    : t.d > 0 ? `<i class="lv-m up" title="${L(`${t.d}계단 오름`, `up ${t.d}`)}">▲${t.d}</i>` : t.d < 0 ? `<i class="lv-m dn" title="${L(`${-t.d}계단 내림`, `down ${-t.d}`)}">▼${-t.d}</i>` : `<i class="lv-m">–</i>`;
  const one = (t, k) => `<em>${k + 1}</em> <span>${esc(L(t.ko, t.en))}</span> <small>${L(`${t.n}건`, t.n)}</small> ${move(t)}`;
  function trend(sel) {
    const box = $(sel); if (!box) return;
    const T = (V && V.trends) || [];
    if (V === null) { box.hidden = false; if (!box.innerHTML) box.innerHTML = `<div class="lv-tr"></div>`; return; }
    box.hidden = !T.length; if (!T.length) return;
    const top = T.slice(0, 10), k = rot % top.length, max = Math.max(...top.map((x) => x.n));
    box.innerHTML = `<button type="button" class="lv-tr" data-lv="trend" aria-expanded="${st.tOpen}"><b>${L("로봇 트렌드", "Trending")}</b><span class="one">${one(top[k], k)}</span><span class="chev" aria-hidden="true">${st.tOpen ? "⌃" : "⌄"}</span></button>
      ${st.tOpen ? `<ol class="lv-tl">${top.map((x, i) => `<li><button type="button" data-lvtopic="${esc(x.k)}"><em>${i + 1}</em><span class="nm">${esc(L(x.ko, x.en))}</span><span class="bar" aria-hidden="true"><i style="width:${Math.round(x.n / max * 100)}%"></i></span><span class="n">${L(`${x.n}건`, x.n)}</span>${move(x)}</button></li>`).join("")}</ol>
      <p class="note">${L("최근 24시간 기사 제목에 많이 나온 순서예요. 화살표는 그 앞 24시간과 견준 순위 변화이고, 누르면 그 소식만 모아 봐요. 기사 수일 뿐 좋은 소식이라는 뜻은 아니에요.", "Ranked by how many headlines mention it in the last 24 hours. Arrows compare with the 24 hours before. Tap to see only those headlines. It counts coverage, not good news.")}</p>` : ""}`;
  }
  setInterval(() => {
    if (document.hidden || st.tOpen || !V || !(V.trends || []).length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const v = A.cur(); if (v !== "home/" && v !== "news/live") return;
    rot++; const box = $(v === "home/" ? "#trend" : "#trend2"), el = box && box.querySelector(".one"); if (!el) return;
    const top = V.trends.slice(0, 10), k = rot % top.length;
    el.innerHTML = one(top[k], k);
  }, 3500);

  /* ---------- 속보 목록 ---------- */
  const mine = () => store.get("watch", []).filter((id) => co(id));
  const isMine = (i) => { const w = mine(); return i.tp.some((t) => w.includes(t)); };
  const BIZ = new Set(["t_mass", "t_deploy", "t_fund", "t_ipo"]), TEC = new Set(["t_hand", "t_act", "t_batt", "t_model"]), RUL = new Set(["t_policy", "t_jobs", "t_safe"]);
  const FIL = [["all", "전체", "All"], ["mine", "내 기업", "Mine"], ["co", "기업", "Companies"], ["biz", "양산·투자", "Output & money"], ["tec", "부품·AI", "Parts & AI"], ["rul", "규제·안전", "Rules & safety"]];
  const pass = (i, f) => f === "all" || (f === "mine" ? isMine(i) : f === "co" ? i.tp.some((t) => co(t)) : i.tp.some((t) => ({ biz: BIZ, tec: TEC, rul: RUL })[f].has(t)));
  const PN = { t_mass: ["양산·공장", "Mass production"], t_deploy: ["현장 투입", "Deployments"], t_fund: ["투자 유치", "Funding"], t_ipo: ["상장", "IPOs"], t_hand: ["로봇 손", "Robot hands"], t_act: ["액추에이터·감속기", "Actuators"], t_batt: ["로봇 배터리", "Robot batteries"], t_model: ["로봇 AI 모델", "Robot AI models"], t_policy: ["규제·보조금", "Policy & rules"], t_jobs: ["일자리·노조", "Jobs & unions"], t_safe: ["안전·사고", "Safety"], t_ces: ["CES", "CES"] };
  const tname = (k) => { const x = V && [...(V.trends || []), ...(V.issues || [])].find((t) => t.k === k); return x ? L(x.ko, x.en) : PN[k] ? L(...PN[k]) : co(k) ? coName(k) : k; };
  function live() {
    trend("#trend2");
    const box = $("#live-body"); if (!box) return;
    if (V === null) { box.innerHTML = `<div class="list"><div class="empty">${L("불러오는 중…", "Loading…")}</div></div>`; return; }
    if (!V) { box.innerHTML = `<div class="list"><div class="empty">${L("속보를 불러오지 못했어요. 잠시 뒤 이 화면을 다시 열어 주세요.", "The headlines could not be loaded. Please open this screen again in a moment.")}</div></div>`; return; }
    const now = Date.now(), all = V.items.filter((i) => show(i) && now - Date.parse(i.at) < 72 * 36e5);
    const srcs = {}; all.forEach((i) => { srcs[i.src] = (srcs[i.src] || 0) + 1; });
    const rows = all.filter((i) => pass(i, st.f) && (!st.src || i.src === st.src || (i.more || []).some((m) => m.src === st.src)) && (!st.topic || i.tp.includes(st.topic)));
    const seen = Date.parse(store.get("liveSeen", "") || "") || 0, late = (now - Date.parse(V.generated_at)) / 36e5;
    if (live.last === undefined) live.last = seen;
    const last = live.last, nNew = last ? all.filter((i) => Date.parse(i.at) > last).length : 0;
    let cut = false;
    const li = (i) => {
      const more = i.more || [], op = st.open.has(i.id), when = Date.parse(i.at), cs = i.tp.filter((t) => co(t)), ts = i.tp.filter((t) => PN[t]);
      let sep = ""; if (last && !cut && when <= last && rows[0] !== i) { cut = true; sep = `<li class="lv-sep"><span>${L("여기부터 지난번에 본 소식", "Seen on your last visit")}</span></li>`; }
      return `${sep}<li class="lv-i${last && when > last ? " new" : ""}"><div class="lv-h"><span class="lv-s" style="--h:${hue(i.src)}">${esc(i.src)}</span><time datetime="${esc(i.at)}">${ago(i.at)}</time>${isMine(i) ? `<span class="lv-me">${L("내 기업", "Mine")}</span>` : ""}</div>
        <a class="lv-t" href="${esc(https(i.url))}" target="_blank" rel="noopener">${esc(ko(i))}</a>
        ${more.length || cs.length || ts.length ? `<div class="lv-f">${cs.slice(0, 3).map((t) => `<button type="button" class="schip" data-co="${esc(t)}">${esc(coName(t))}</button>`).join("")}${ts.slice(0, 2).map((t) => `<button type="button" class="lv-tk" data-lvtopic="${t}">#${esc(L(...PN[t]))}</button>`).join("")}${more.length ? `<button type="button" class="lv-more" data-lvmore="${esc(i.id)}" aria-expanded="${op}">${L(`기사 ${more.length + 1}건`, `${more.length + 1} articles`)} ${op ? "⌃" : "⌄"}</button>` : ""}</div>` : ""}
        ${op ? `<ul class="lv-m2">${more.map((m) => `<li><span class="lv-s" style="--h:${hue(m.src)}">${esc(m.src)}</span> <a href="${esc(https(m.url))}" target="_blank" rel="noopener">${esc(m.t)}</a></li>`).join("")}</ul>` : ""}</li>`;
    };
    box.innerHTML = `<div class="lv-fil" role="group" aria-label="${L("종류", "Type")}">${FIL.map(([k, a, b]) => `<button type="button" data-lvf="${k}" aria-pressed="${st.f === k}">${L(a, b)}</button>`).join("")}</div>
      ${(V.issues || []).length ? `<div class="lv-iss"><b>${L("큰 이야기", "Big stories")}</b>${V.issues.map((x) => `<button type="button" data-lvtopic="${esc(x.k)}" aria-pressed="${st.topic === x.k}">${esc(L(x.ko, x.en))} <small>${x.n}</small></button>`).join("")}</div>` : ""}
      <div class="lv-ctl"><p class="lv-st${late > 3 ? " late" : ""}">${L(`${ago(V.generated_at)} 확인`, `Checked ${ago(V.generated_at)}`)}${late > 3 ? L(" · 평소보다 늦어지고 있어요", " · later than usual") : ""}${nNew ? L(` · 새 소식 ${nNew}건`, ` · ${nNew} new`) : ""}${st.topic ? ` · <button type="button" class="lv-clr" data-lvtopic="">${esc(tname(st.topic))} ✕</button>` : ""}</p><select id="lv-src" aria-label="${L("출처 고르기", "Choose a source")}"><option value="">${L("모든 출처", "All sources")}</option>${Object.entries(srcs).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s, n]) => `<option value="${esc(s)}"${s === st.src ? " selected" : ""}>${esc(s)} (${n})</option>`).join("")}</select></div>
      ${rows.length ? `<ul class="lv-l">${rows.slice(0, st.n).map(li).join("")}</ul>` : `<div class="list"><div class="empty">${st.f === "mine" ? (mine().length ? L("최근 사흘 사이 내 기업이 제목에 나온 소식이 없어요.", "No headline named your companies in the last three days.") : L("홈에서 관심 기업을 넣으면 여기에 모아 드려요.", "Add companies on the home screen and their headlines are collected here.")) : L("조건에 맞는 소식이 없어요.", "Nothing matches.")}</div></div>`}
      ${rows.length > st.n ? `<button type="button" class="more" data-lv="more">${L(`${Math.min(30, rows.length - st.n)}건 더 보기`, `Show ${Math.min(30, rows.length - st.n)} more`)}</button>` : ""}
      <p class="note">${L("낮에는 약 30분마다, 뉴질랜드 밤(23~7시)에는 더 드물게 확인해요. 제목과 링크만 모으고, 외국어 제목은 AI가 옮겼으니 중요한 판단 전에는 원문을 확인하세요. 요약과 중요도가 붙은 기사는 '기사'에 있어요.", "Checked about every 30 minutes by day and less often overnight in New Zealand. Only headlines and links are collected and foreign titles are translated by AI, so read the original before acting on anything. Articles with summaries are under “Articles”.")}</p>`;
    const newest = all[0] && all[0].at; if (newest && Date.parse(newest) > seen) store.set("liveSeen", newest);
  }

  /* ---------- 내 관심 기업: 간밤 주가 + 가장 새로운 소식 ---------- */
  const sg = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
  const noon = (iso) => new Date(iso + "T12:00:00Z");
  const md = (iso) => L(`${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일`, noon(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }));
  function latest(id) {
    const n = V && V.items && V.items.find((i) => show(i) && i.tp.includes(id)), D = A.D();
    const a = (D.news || []).filter((x) => (x.companies || []).includes(id)).sort((x, y) => y.date.localeCompare(x.date) || (y.importance || 0) - (x.importance || 0))[0];
    if (n && (!a || n.at.slice(0, 10) >= a.date)) return { x: ko(n), u: n.url, s: `${n.src} · ${ago(n.at)}` };
    return a ? { x: a.title_ko || a.title, u: a.url, s: `${a.source || ""} · ${md(a.date)}` } : null;
  }
  const QUICK = ["tesla", "nvidia", "hyundai", "bd", "unitree", "figure", "rainbow", "doosan", "ubtech", "agibot"];
  const chips = (ids) => ids.filter((id) => co(id)).map((id) => `<button type="button" class="chip" data-watch="${esc(id)}" aria-pressed="${A.isWatched(id)}">${A.isWatched(id) ? "✓ " : ""}${esc(coName(id))}</button>`).join("");
  function my() {
    const box = $("#my"), D = A.D(); if (!box || !D) return;
    const Q = D.quotes || {}, w = mine(), px = (id) => (Q[id] ? A.day1(Q[id]) : null), day = Object.values(Q).map((q) => q.date).filter(Boolean).sort().at(-1);
    const ids = w.length ? [...w].sort((a, b) => (px(b) == null ? -1 : Math.abs(px(b))) - (px(a) == null ? -1 : Math.abs(px(a)))) : Object.keys(Q).filter((id) => co(id) && px(id) != null).sort((a, b) => Math.abs(px(b)) - Math.abs(px(a)));
    const list = ids.slice(0, st.all ? 40 : w.length ? 5 : 4), max = Math.max(3, ...list.map((id) => Math.abs(px(id) || 0)));
    const up = ids.filter((id) => px(id) > 0.05).length, dn = ids.filter((id) => px(id) < -0.05).length;
    box.innerHTML = `<h2>${w.length ? L("내 관심 기업", "My companies") : L("많이 움직인 로봇 관련주", "Robot stocks that moved most")} <small>${day ? L(`${md(day)} 마감`, `close, ${md(day)}`) : ""}</small></h2>
      <p class="sub">${w.length ? L(`${w.length}곳 · 주가 오름 <b class="up">${up}</b> · 내림 <b class="dn">${dn}</b>`, `${w.length} companies · <b class="up">${up}</b> up · <b class="dn">${dn}</b> down`) : L("관심 기업을 고르면 주가와 새 소식이 여기에 모여요. 이 기기에만 저장돼요.", "Pick companies to see their prices and latest news here. Saved on this device only.")}</p>
      ${w.length ? "" : `<div class="chips nt-q">${chips(QUICK)}</div>`}
      <ul class="nt-l">${list.map((id) => { const c = px(id), n = w.length ? latest(id) : null, q = Q[id]; return `<li><div class="nt-r"><button type="button" class="nt-t" data-co="${esc(id)}"><b>${esc(coName(id))}</b><small>${q ? esc(`${q.last.toLocaleString("en-US")} ${q.currency || ""}`) : L("비상장", "Not listed")}</small></button>
        ${c == null ? '<span class="nt-b no"></span><span class="nt-c">–</span>' : `<span class="nt-b" aria-hidden="true"><i class="${c < 0 ? "dn" : "up"}" style="${c < 0 ? "right" : "left"}:50%;width:${(Math.abs(c) / max * 50).toFixed(1)}%"></i></span><span class="nt-c ${c > 0 ? "up" : c < 0 ? "dn" : ""}">${sg(c)}</span>`}</div>
        ${n ? `<a class="nt-w" href="${esc(https(n.u))}" target="_blank" rel="noopener">${esc(n.x)} <small>${esc(n.s)}</small></a>` : ""}</li>`; }).join("")}</ul>
      ${w.length && ids.length > 5 ? `<button type="button" class="more" data-lv="my">${st.all ? L("접기", "Show less") : L(`${ids.length - 5}곳 더 보기`, `Show ${ids.length - 5} more`)}</button>` : ""}
      <details class="nt-p"${st.pick ? " open" : ""}><summary>${w.length ? L("기업 넣기·빼기", "Add or remove companies") : L("전체 기업에서 고르기", "Choose from all companies")}</summary><div class="chips">${chips(D.companies.map((c) => c.id))}</div></details>`;
    box.querySelector("details").addEventListener("toggle", (e) => { st.pick = e.target.open; });
  }

  /* ---------- 기업 상세: 날마다 나온 기사 수 ---------- */
  function volume(id) {
    const D = A.D(), cov = D.coverage || {}, from = cov.news_from, to = cov.news_to; if (!from || !to) return "";
    const days = []; for (let t = noon(from).getTime(); t <= noon(to).getTime(); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
    const by = Object.fromEntries(days.map((d) => [d, [0, 0]])); let n = 0;
    (D.news || []).forEach((x) => { if (by[x.date] && (x.companies || []).includes(id)) { by[x.date][x.importance >= 2 ? 1 : 0]++; n++; } });
    if (!n) return `<p class="sub" style="margin:0">${L(`${md(from)}부터 모은 기사에 이 기업이 나오지 않았어요.`, `No article since ${md(from)} mentions this company.`)}</p>`;
    const max = Math.max(...days.map((d) => by[d][0] + by[d][1]));
    return `<div class="vol" role="img" aria-label="${L(`${md(from)}부터 ${md(to)}까지 날마다 나온 기사 수, 합계 ${n}건, 가장 많은 날 ${max}건`, `Articles per day from ${md(from)} to ${md(to)}: ${n} in total, at most ${max} a day`)}">${days.map((d) => `<i title="${md(d)} · ${by[d][0] + by[d][1]}"><s style="height:${(by[d][0] / max * 100).toFixed(1)}%"></s><b style="height:${(by[d][1] / max * 100).toFixed(1)}%"></b></i>`).join("")}</div>
      <div class="vol-x"><span>${md(from)}</span><span>${L(`가장 많은 날 ${max}건`, `max ${max} a day`)}</span><span>${md(to)}</span></div>
      <p class="sub" style="margin:6px 0 0"><i class="dot" style="background:var(--accent)"></i> ${L("주목 이상", "Notable")} <i class="dot" style="background:var(--cat-other);margin-left:8px"></i> ${L("참고", "Other")} · ${L(`합계 ${n}건`, `${n} in total`)} · <button type="button" class="chip" data-nlgo='${esc(JSON.stringify({ co: id }))}'>${L("이 기업 기사 모두 보기", "All articles on this company")}</button></p>`;
  }

  /* ---------- 일정: 행사 · 마감 · 실적 · 기업 계획 ---------- */
  const CF = [["all", "전체", "All"], ["conf", "행사", "Events"], ["dl", "마감", "Deadlines"], ["earn", "실적", "Earnings"], ["plan", "기업 계획", "Plans"]];
  const localDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const today = () => localDay(new Date());
  const left = (d) => { const n = Math.round((Date.parse(d) - Date.parse(today())) / 864e5); return n === 0 ? L("오늘", "Today") : n === 1 ? L("내일", "Tomorrow") : L(`${n}일 뒤`, `in ${n} days`); };
  // 날짜가 정해진 일정
  function dated() {
    const D = A.D(), ev = [], t = today(), w = mine();
    ((D.conferences || {}).items || []).forEach((c) => {
      if (c.end >= t) ev.push({ d: c.start < t ? t : c.start, k: "conf", t: c.name, sub: `${A.evWhen(c)}${c.city ? " · " + c.city : ""}${c.status === "confirmed" ? "" : L(" · 잠정", " · tentative")}`, on: c.start <= t, href: "#news/events", hot: (c.watch || []).some((x) => w.includes(x)) });
      (c.deadlines || []).forEach((x) => { if (x.date >= t) ev.push({ d: x.date, k: "dl", t: `${c.name} · ${x.label}`, sub: L("신청·제출 마감", "Deadline"), href: "#news/events" }); });
    });
    const q = {}; Object.entries(D.quotes || {}).forEach(([id, x]) => { if (x.earnings && x.earnings >= t && co(id)) (q[x.earnings] = q[x.earnings] || []).push({ id, n: coName(id) }); });
    Object.entries(D.supplier_quotes || {}).forEach(([n, x]) => { if (x.earnings && x.earnings >= t && !Object.values(D.quotes || {}).some((y) => y.symbol === x.symbol)) (q[x.earnings] = q[x.earnings] || []).push({ n }); });
    Object.entries(q).forEach(([d, r]) => ev.push({ d, k: "earn", t: r.length < 3 ? L(`${r.map((x) => x.n).join("·")} 실적 발표`, `${r.map((x) => x.n).join(" · ")} earnings`) : L(`실적 발표 ${r.length}곳`, `${r.length} earnings reports`), sub: "", co: r, hot: r.some((x) => w.includes(x.id)) }));
    return ev.sort((a, b) => a.d.localeCompare(b.d) || (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
  }
  // 달·분기·반기까지만 알려진 기업 계획. 지난 것은 '전략 > 일정'의 확인 목록에만 둔다
  const period = (w) => { const m = String(w).match(/^(\d{4})(?:-(H1|H2|Q[1-4]|\d{2}))?/); if (!m) return String(w); const y = m[1], x = m[2]; return !x ? L(`${y}년 안`, `In ${y}`) : x[0] === "H" ? L(`${y}년 ${x === "H1" ? "상반기" : "하반기"}`, `${x} ${y}`) : x[0] === "Q" ? L(`${y}년 ${x[1]}분기`, `${x} ${y}`) : L(`${y}년 ${+x}월`, noon(`${y}-${x}-15`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })); };
  function plans() {
    const now = today().slice(0, 7);
    return A.D().companies.flatMap((c) => c.roadmap.filter((r) => r.status === "planned" && A.whenKey(r.when) >= now).map((r) => ({ k: A.whenKey(r.when), when: period(r.when), t: r.title, id: c.id, ty: A.TYPE_RM[r.type] || "", hot: A.isWatched(c.id) })))
      .sort((a, b) => a.k.localeCompare(b.k) || (b.hot ? 1 : 0) - (a.hot ? 1 : 0));
  }
  const KN = { conf: ["행사", "Event"], dl: ["마감", "Deadline"], earn: ["실적", "Earnings"] };
  function next() {
    const box = $("#next-list"); if (!box) return;
    const P = plans().filter((p) => p.k.slice(0, 7) <= new Date(Date.now() + 92 * 864e5).toISOString().slice(0, 7)).slice(0, 2), E = dated().slice(0, 5 - P.length);
    box.innerHTML = E.map((e) => `<a class="row lk" href="${e.href || "#news/cal"}"><span class="t">${esc(e.t)}</span><span class="r"><b>${e.on ? L("진행 중", "Now on") : left(e.d)}</b></span><span class="s"><span class="b t3">${L(...KN[e.k])}</span> ${esc(e.co && e.co.length > 2 ? `${md(e.d)} · ${e.co.map((x) => x.n).join(" · ")}` : e.k === "conf" ? e.sub : md(e.d))}</span></a>`)
      .concat(P.map((p) => `<button class="row lk" data-co="${esc(p.id)}"><span class="t">${esc(p.t)}</span><span class="r"><b>${esc(p.when)}</b></span><span class="s"><span class="b t3">${esc(p.ty || L("계획", "Plan"))}</span> ${esc(coName(p.id))}</span></button>`)).join("") || `<div class="empty">${L("가까운 일정이 없어요.", "Nothing coming up.")}</div>`;
  }
  function cal() {
    const box = $("#cal-body"); if (!box) return;
    const rows = st.cf === "plan" ? [] : dated().filter((e) => st.cf === "all" || e.k === st.cf), days = [...new Set(rows.map((e) => e.d))], t = today();
    const wd = (d) => noon(d).toLocaleDateString(LOC(), { weekday: "short", timeZone: "UTC" }), P = st.cf === "all" || st.cf === "plan" ? plans() : [], pk = [...new Set(P.map((p) => p.when))];
    const chip = (x) => (x.id ? `<button type="button" class="schip${A.isWatched(x.id) ? " my" : ""}" data-co="${esc(x.id)}">${esc(x.n)}</button>` : `<span class="lv-tk">${esc(x.n)}</span>`);
    box.innerHTML = `<div class="lv-fil" role="group" aria-label="${L("일정 종류", "Event type")}">${CF.map(([k, a, b]) => `<button type="button" data-calf="${k}" aria-pressed="${st.cf === k}">${L(a, b)}</button>`).join("")}</div>
      ${days.length ? `<ol class="cl-l">${days.slice(0, st.cn).map((d) => `<li class="${d === t ? "today" : ""}"><div class="cl-d"><b>${md(d)}</b><span>${wd(d)}</span><small>${left(d)}</small></div><ul>${rows.filter((e) => e.d === d).map((e) => `<li class="${e.hot ? "hot" : ""}">${e.href ? `<a class="tt" href="${e.href}">${esc(e.t)}</a>` : `<span class="tt">${esc(e.t)}</span>`}${e.sub ? `<small>${esc(e.sub)}</small>` : ""}${e.co && (e.co.length > 2 || e.co.some((x) => x.id)) ? `<span class="cl-t">${e.co.filter((x) => x.id || e.co.length > 2).map(chip).join("")}</span>` : ""}</li>`).join("")}</ul></li>`).join("")}</ol>` : st.cf === "plan" ? "" : `<div class="list"><div class="empty">${L("예정된 일정이 없어요.", "Nothing scheduled.")}</div></div>`}
      ${days.length > st.cn ? `<button type="button" class="more" data-lv="cal">${L("다음 일정 더 보기", "Show later events")}</button>` : ""}
      ${pk.length ? `<h3 class="cl-h">${L("날짜가 아직 없는 기업 계획", "Company plans without an exact date")}</h3><ol class="cl-l">${pk.map((k) => `<li><div class="cl-d"><b>${esc(k)}</b></div><ul>${P.filter((p) => p.when === k).map((p) => `<li class="${p.hot ? "hot" : ""}"><span class="tt">${esc(p.t)}</span><span class="cl-t"><button type="button" class="schip${p.hot ? " my" : ""}" data-co="${esc(p.id)}">${esc(coName(p.id))}</button><span class="lv-tk">${esc(p.ty)}</span></span></li>`).join("")}</ul></li>`).join("")}</ol>` : ""}
      <p class="note">${L("행사와 실적은 현지 날짜예요. 실적일은 야후 예상 일정이라 바뀔 수 있고, 기업 계획은 회사나 언론이 밝힌 목표라 늦어지는 일이 많아요.", "Events and earnings use local dates. Earnings dates are Yahoo estimates and may move; company plans are stated targets and often slip.")}</p>`;
  }

  /* ---------- 누르기 ---------- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-lv],[data-lvf],[data-lvtopic],[data-lvmore],[data-calf]"); if (!b) return;
    const d = b.dataset;
    if (d.lv === "trend") { st.tOpen = !st.tOpen; trend(A.cur() === "home/" ? "#trend" : "#trend2"); }
    else if (d.lv === "more") { st.n += 30; live(); }
    else if (d.lv === "my") { st.all = !st.all; my(); }
    else if (d.lv === "cal") { st.cn += 12; cal(); }
    else if (d.lvf) { st.f = d.lvf; st.n = 30; live(); }
    else if (d.calf) { st.cf = d.calf; st.cn = 12; cal(); }
    else if (d.lvmore) { if (st.open.has(d.lvmore)) st.open.delete(d.lvmore); else st.open.add(d.lvmore); live(); }
    else if (d.lvtopic !== undefined) { st.topic = st.topic === d.lvtopic ? "" : d.lvtopic; st.f = "all"; st.src = ""; st.n = 30; st.tOpen = false; if (A.cur() === "news/live") live(); else A.go("#news/live"); }
  });
  document.addEventListener("change", (e) => { if (e.target.id === "lv-src") { st.src = e.target.value; st.n = 30; live(); } });

  return {
    home() { trend("#trend"); my(); next(); ensure(); },
    live() { live(); ensure(Date.now() - vAt > 290000); },
    cal, volume,
  };
};
