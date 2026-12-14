"use strict";

const sections = {overview:"Обзор", tests:"Тестирование", quality:"Качество кода", coverage:"Покрытие", diagnostics:"Диагностика"};
const icons = {
  overview:"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  tests:"M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6",
  coverage:"M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8z",
  quality:"M9 5 2 12l7 7 M15 5l7 7-7 7 M14 3l-4 18",
  diagnostics:"M4 3h16v18H4z M8 8h8 M8 12h8 M8 16h4",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z M15 15l6 6",
  external:"M14 4h6v6 M20 4 9 15 M10 5H4v15h15v-6",
  arrow:"M5 12h14 m-6-6 6 6-6 6", back:"M19 12H5m6-6-6 6 6 6",
  check:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M8 12l3 3 5-6",
  warning:"M12 3 2 21h20L12 3z M12 9v5 m0 3v.3",
  shield:"M12 2 3 6v5q1 8 9 11 8-3 9-11V6Z M8 12l3 3 5-6",
  time:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M12 6v6l4 2",
  commit:"M2 12h5m10 0h5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  calendar:"M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  file:"M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h4",
  branch:"M5 7h14 M5 12h10 M5 17h6",
};
const icon = (id, size=17) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[id]}"/></svg>`;
const statusText = {passed:"Успешно", success:"Успешно", failed:"Ошибка", failure:"Ошибка", broken:"Сбой", skipped:"Пропущено", cancelled:"Отменено", unknown:"Нет статуса"};
const kinds = {Catalogs:"Справочник",CommonModules:"Общий модуль",CommonForms:"Общая форма",DataProcessors:"Обработка",InformationRegisters:"Регистр сведений",Constants:"Константа"};
const categories = {BUG:"Ошибка",VULNERABILITY:"Уязвимость",CODE_SMELL:"Сопровождаемость",HOTSPOT:"Security Hotspot"};
const severity = {BLOCKER:"Блокирующее",CRITICAL:"Критическое",MAJOR:"Существенное",MINOR:"Незначительное",INFO:"Информация",HIGH:"Высокая",MEDIUM:"Средняя",LOW:"Низкая"};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = n => Number.isFinite(n) ? n.toLocaleString("ru-RU",{maximumFractionDigits:1}) : "—";
const pct = n => Number.isFinite(n) ? num(n) + " %" : "—";
const ratio = (a,b) => b ? a*100/b : null;
const date = v => v ? new Date(v).toLocaleString("ru-RU",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}) + " UTC" : "Дата неизвестна";
const time = t => t.stop == null || t.start == null ? null : Math.max(0, t.stop - t.start);
const duration = n => n == null ? "—" : n < 1000 ? num(n)+" мс" : n<60000 ? num(n/1000)+" с" : Math.floor(n/60000)+" мин "+Math.floor(n/1000)%60+" с";
const uniq = list => [...new Set(list.filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ru"));
const sum = (list,key) => list.reduce((n,x)=>n+(x[key] || 0),0);
const lower = s => String(s).toLowerCase().replaceAll("ё","е");
const match = (q, ...values) => !q || lower(q).trim().split(/\s+/).every(word => lower(values.join(" ")).includes(word));
const objName = s => s?.split("/").at(-1)?.replace(/^кфк/,"") || "Без объекта";
const kind = s => kinds[s?.split("/")[0]] || "Объект";
const objectLabel = s => kind(s) + " · " + objName(s);
const moduleName = path => path.split("/").slice(3).join("/").replace("Forms/","").replace(/\/Module\.bsl$/,"").replace(/^Module\.bsl$/,"Модуль");
const badge = status => `<span class="badge ${esc(status)}">${esc(statusText[status] || status)}</span>`;
const url = (section, params={}) => {
  const values = new URLSearchParams(Object.entries(params).filter(([,v])=>v !== "" && v != null));
  return "#"+section+(values.size ? "?"+values : "");
};
const link = (section, params, label, cls="") => `<a class="${cls}" href="${esc(url(section,params))}">${label}</a>`;
const ext = (href,label) => `<a href="${esc(href)}" target="_blank" rel="noopener">${label} ${icon("external",14)}</a>`;
const more = (section,params,title="Подробнее") => link(section,params,esc(title)+icon("arrow",15),"more");
const empty = text => `<div class="empty">${esc(text)}</div>`;
const heading = (title,action="") => `<div class="heading"><h2>${title}</h2>${action}</div>`;
const panel = (title,body,action="",css="") => `<section class="panel ${css}">${heading(title,action)}${body}</section>`;
const table = (heads,rows) => `<div class="scroll"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const stat = (title,value) => `<div><small>${title}</small><strong>${value}</strong></div>`;
const notice = text => `<div class="notice">${icon("warning")}<span>${text}</span></div>`;
const bar = (value,cls="") => `<span class="bar ${cls}"><i style="width:${Math.max(0,Math.min(100,value || 0))}%"></i></span>`;
const ring = (value,cls="") => `<svg class="ring ${cls}" width="62" height="62" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18"/><circle cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${value || 0} 100"/></svg>`;
let data, tests, files, rules, section, params;
const sourceUrl = (path,line) => `${data.ci.split("/actions/")[0]}/blob/${data.revision}/${path.split("/").map(encodeURIComponent).join("/")}${line ? "#L"+Number(line) : ""}`;
const job = s => s?.job ? data.ci+"/job/"+s.job : data.ci;
const artifact = name => data.artifacts[name] ? data.ci+"/artifacts/"+data.artifacts[name] : data.ci+"#artifacts";
const testLink = t => link("tests",{id:t.id},esc(t.name));
const fileLink = f => link("coverage",{file:f.path},esc(objName(f.object))+" · "+esc(moduleName(f.path)));
const issueLink = i => link("quality",{issue:i.key},esc(i.message || i.key));
const ruleLink = key => link("quality",{rule:key},esc(rules[key]?.name || key));
const testMatch = (t,q) => match(q,t.id,t.name,t.area,t.object,t.tags,t.fullName,t.historyId,t.testCaseId,t.message);
const fileMatch = (f,q) => match(q,f.path,f.area,objectLabel(f.object),f.methods.flat());
const issueMatch = (i,q) => match(q,i.key,i.message,i.path,i.rule,rules[i.rule]?.name,i.type,categories[i.type],i.status);
const ruleMatch = (key,q) => match(q,key,rules[key].name,rules[key].tags,rules[key].description);

function qualityScale() {
  const m = data.metrics;
  const ratings = [
    ["Надёжность","reliability_rating","bugs","Ошибки","BUG"],
    ["Безопасность","security_rating","vulnerabilities","Уязвимости","VULNERABILITY"],
    ["Сопровождаемость","sqale_rating","code_smells","Замечания","CODE_SMELL"]
  ];
  return `<div class="ratings">${ratings.map(([title,rating,count,label,type])=>{
    const grade = " ABCDE"[m[rating]]?.trim() || "—";
    return link("quality",{type},`<b class="grade g${grade}">${grade}</b><span>${title}<small>${label} · ${num(m[count])}</small></span>${icon("arrow")}`);
  }).join("")}</div><p class="note">Шкала SonarQube от A до E. A — лучшая оценка по правилам анализа.</p>`;
}

function overview() {
  const m = data.metrics, total = tests.length;
  const passed = tests.filter(t=>t.status==="passed").length;
  const unit = tests.filter(t=>t.suite==="unit"), ui = tests.filter(t=>t.suite==="ui");
  const success = a => a.length ? num(a.filter(t=>t.status==="passed").length)+" / "+num(a.length) : "нет данных";
  const n = Object.values(data.lines).reduce((a,b)=>a+b,0);
  const hits = n-data.lines.miss, problems = tests.filter(t=>t.status!=="passed");
  const coverage = m.coverage ?? ratio(hits,n);
  const card = (target,title,number,visual,info,foot,cls="") => link(target,{},`
    <div class="cardtitle">${title}${icon("arrow")}</div><div class="hero"><div><strong>${number}</strong><small>${info}</small></div>${visual}</div>
    <div class="foot">${foot}</div>`,"panel card "+cls);
  const allIssues = data.analysis && !data.diagnostics.some(x=>/issues\/search|hotspots\/search|количество замечаний/.test(x)) ? data.issues : null;
  const areas = uniq(tests.map(t=>t.area)).map(area=>{
    const items = tests.filter(t=>t.area===area);
    const unit = items.filter(t=>t.suite==="unit").length;
    return {area, count:items.length, unit, ui:items.length-unit, passed:items.filter(t=>t.status==="passed").length};
  }).sort((a,b)=>b.count-a.count);
  const areasTable = table(["Функциональная область","Unit","UI","Успешно",""],areas.map(a=>`<tr>
    <td>${link("tests",{area:a.area},esc(a.area))}</td>
    <td>${a.unit?link("tests",{area:a.area,suite:"unit"},num(a.unit)):"—"}</td>
    <td>${a.ui?link("tests",{area:a.area,suite:"ui"},num(a.ui)):"—"}</td>
    <td class="ok ${a.passed<a.count?"attention":""}">${icon(a.passed===a.count?"check":"warning",15)} ${num(a.passed)} / ${num(a.count)}</td>
    <td>${link("tests",{area:a.area},icon("arrow"))}</td></tr>`));
  const top = files.filter(f=>f.missed).sort((a,b)=>b.missed-a.missed).slice(0,3);
  const alert = problems.length || data.issues.length ? panel("Требуют проверки",`<div class="pad">
    ${problems.slice(0,3).map(t=>`<p>${badge(t.status)} ${testLink(t)}</p>`).join("")}
    ${data.issues.slice(0,3).map(i=>`<p>${esc(i.severity)} · ${issueLink(i)}</p>`).join("")}</div>`,problems.length?more("tests",{status:"problem"}):more("quality")):"";
  return `<div class="intro"><div><h1>Релиз ${esc(data.version)}</h1>
    <div class="meta">${icon("calendar",15)} ${date(data.environment.ВремяЗапуска)} <i></i> ${icon("commit",17)}
    ${ext(data.ci.split("/actions/")[0]+"/commit/"+data.revision,data.revision.slice(0,8))} <i></i>
    ${ext(data.ci+"/attempts/"+data.attempt,"Запуск #"+data.run+" · "+data.attempt)}</div></div>
    ${link("diagnostics",{},icon(data.complete?"check":"warning")+ (data.complete?"Проверки завершены":"Проверить результаты"),"state "+(data.complete?"good":"warn"))}</div>
    ${!data.complete?notice(esc(data.diagnostics[0])+" · "+more("diagnostics",{},"К диагностике")):""}
    <div class="cards">
    ${card("tests","Успешные тесты",total?num(passed):"—",ring(ratio(passed,total),"mint"),total?"из "+num(total)+" · "+pct(ratio(passed,total)):"Нет результатов",
      `<span>Unit <b>${success(unit)}</b></span><span>UI <b>${success(ui)}</b></span>`)}
    ${card("coverage",m.coverage!=null?"Покрытие кода":"Покрытие строк",pct(coverage),ring(coverage),n?num(hits)+" из "+num(n)+" строк":"Недостаточно данных",
       `Без покрытия <b>${n?num(data.lines.miss):"—"} строк</b>`)}
    ${card("quality","Замечания",num(allIssues?.filter(i=>i.type!=="HOTSPOT").length),icon("shield",42),"Открытые проблемы",
       `Security Hotspots <b>${num(allIssues?.filter(i=>i.type==="HOTSPOT").length)}</b>`)}
    ${card("quality","Технический долг",m.sqale_index==null?"—":num(m.sqale_index)+" мин",icon("time",40),"Оценка исправлений",
       `Дублирование <b>${pct(m.duplicated_lines_density)}</b>`)}
    </div>${alert}
    <div class="columns"><div>${panel("Проверенные функции",areas.length ? areasTable+`<p class="note">Группировка по объектам тестов. Количество сценариев и покрытие строк не определяют полноту проверки функций.</p>`:empty("Нет результатов тестирования"),more("tests",{},"Все тесты"),"areas")}</div>
    <div>${panel("Качество кода",qualityScale(),more("quality",{}))}
    ${panel("Пробелы в покрытии",top.length ? `<div class="gaps">${top.map(f=>`<div><div class="row">${fileLink(f)}<b>${num(f.missed)}</b></div>${bar(ratio(f.missed,top[0].missed),"amber")}</div>`).join("")}</div><p class="note">Модули с наибольшим числом непокрытых строк.</p>` : empty(n?"Все учтённые строки покрыты":"Нет построчных данных"),more("coverage",{}))}</div></div>
    ${panel("Условия проверки",`<div class="stats">${["1С","EDT","YAxUnit","Vanessa Automation"].map(k=>stat(k,esc(data.environment[k]||"—"))).join("")}</div><p class="note">Модульные тесты и сценарии интерфейса выполнялись на тестовой базе. Производительность под нагрузкой и работа в конкретной инфраструктуре здесь не оценивались.</p>`,more("diagnostics",{},"Источники"))}`;
}

function select(key,label,values,show=v=>v) {
  const options = values.map(v=>`<option value="${esc(v)}" ${params[key]===v?"selected":""}>${esc(show(v))}</option>`);
  return `<select aria-label="${label}" data-key="${key}"><option value="">${label}</option>${options.join("")}</select>`;
}
const filters = (...controls) => `<div class="filters"><label>${icon("search")}<input type="search" data-key="q" value="${esc(params.q)}" placeholder="Поиск по разделу" aria-label="Поиск по разделу"></label>
  ${controls.join("")}${Object.keys(params).length?link(section,{},"Сбросить","reset"):""}</div>`;
const objects = items => select("object","Все объекты",uniq(items.map(x=>x.object)),objectLabel);
const areas = items => select("area","Все функции",uniq(items.map(x=>x.area)));
const sortBy = opts => select("sort","Сортировка",Object.keys(opts),v=>opts[v]);
const back = (title,key) => link(section,{...params,[key]:null},icon("back")+esc(title),"more back");
const showing = n => `<span class="counter">${num(n)}</span>`;
const switcher = (key,values) => `<div class="switch">${Object.entries(values).map(([v,s])=>link(section,{[key]:v},s,(params[key]||"")===v?"chosen":"")).join("")}</div>`;
function page(items,render) {
  const size=40, pages=Math.ceil(items.length/size), current=Math.min(pages,Math.max(1,parseInt(params.page)||1));
  if (!items.length) return empty("Нет совпадений по заданным условиям");
  const controls = pages<2 ? "" : `<div class="pager">${current>1?link(section,{...params,page:current-1},"← Назад"):""}${current} из ${pages}${current<pages?link(section,{...params,page:current+1},"Далее →"):""}</div>`;
  return render(items.slice((current-1)*size,current*size))+controls;
}
function testList() {
  const states = {problem:"Все неуспешные",passed:"Успешные",failed:"Ошибки",broken:"Сбои",skipped:"Пропущенные",unknown:"Нет статуса",retry:"С повторами"};
  const items = tests.filter(t=> (!params.area||params.area===t.area) && (!params.object||params.object===t.object)
    && (!params.suite||params.suite===t.suite) && (!params.status||params.status===t.status
    || (params.status==="problem" && t.status!=="passed") || (params.status==="retry" && t.attempt))
    && testMatch(t,params.q));
  const order = ["failed","broken","unknown","skipped","passed"];
  items.sort((a,b)=>params.sort==="time"?time(b)-time(a):params.sort==="start"?a.start-b.start:
    params.sort==="name"?a.name.localeCompare(b.name,"ru"):order.indexOf(a.status)-order.indexOf(b.status)||time(b)-time(a));
  const grouping = {area:"По функциям",object:"По объектам",suite:"По типу теста"};
  const groupKey = Object.hasOwn(grouping,params.group)?params.group:null;
  const groups = ["unit","ui"].map(v=>{
    const list = tests.filter(t=>t.suite===v);
    const engine = v==="unit"?"YAxUnit":"Vanessa Automation";
    return link("tests",{suite:v},`<b>${v==="ui"?"UI · Интерфейс":"Unit · Модульные"}</b> <span>${engine} ${esc(data.environment[engine])}</span>
      <strong>${list.length?num(list.filter(t=>t.status==="passed").length)+" / "+num(list.length):"Нет данных"}</strong>`,"panel group");
  }).join("");
  const list = groupKey ? uniq(items.map(t=>t[groupKey])).map(value=>{
    const matched=items.filter(t=>t[groupKey]===value);
    const count=status=>matched.filter(t=>t.status===status).length;
    const label=groupKey==="object"?objectLabel(value):groupKey==="suite"?value.toUpperCase():value;
    return {value,label,passed:count("passed"),skipped:count("skipped"),total:matched.length};
  }) : [];
  const grouped = panel("Группы "+showing(list.length),table(["Группа","Успешно","Ошибки","Пропущено","Всего"],list.map(g=>`<tr>
    <td>${link("tests",{...params,[groupKey]:g.value,group:null,page:null},esc(g.label))}</td>
    <td>${g.passed}</td><td>${g.total-g.passed-g.skipped}</td><td>${g.skipped}</td><td>${g.total}</td></tr>`)));
  return `<h1>Тестирование ${showing(tests.length)}</h1><div class="groups">${groups}</div>
    ${switcher("group",{"":"Сценарии",...grouping})}\n    ${filters(select("suite","Все типы",["unit","ui"],s=>s.toUpperCase()),select("status","Все статусы",Object.keys(states),v=>states[v]),areas(tests),objects(tests),
    sortBy({time:"Сначала долгие",start:"По времени запуска",name:"По названию"}))}
    ${groupKey && list.length?grouped:panel("Сценарии "+showing(items.length),page(items,rows=>table(["Тест","Тип","Статус","Время"],rows.map(t=>`<tr>
      <td>${link("tests",{...params,id:t.id},esc(t.name))} ${t.attempt?showing(t.attempt+" попытки"):""}<small>${esc(objectLabel(t.object))} · ${esc(t.area)}</small>${t.message?`<small class="attention">${esc(t.message)}</small>`:""}</td>
      <td>${t.suite.toUpperCase()}</td><td>${badge(t.status)}</td><td>${duration(time(t))}</td></tr>`))),more("diagnostics",{},"Логи и окружение"))}`;
}
function stepInfo(step,src) {
  const args = (step.parameters||[]).map(p=>`<span class="tag">${esc(p.name)} = ${esc(p.value)}</span>`).join("");
  const files = (step.attachments||[]).map(a=>{
    if (a.missing) return notice("Вложение отсутствует");
    if (a.restricted) return ext(job(src),esc(a.name)+" · исходный артефакт");
    if (a.href?.endsWith(".csv")) return `<div class="attach"><button data-csv="${esc(a.href)}">${icon("file",15)} ${esc(a.name)} · CSV</button><a href="${esc(a.href)}" download>Скачать</a></div>`;
    return `<a href="${esc(a.href)}" target="_blank" rel="noopener"><img src="${esc(a.href)}" alt="${esc(a.name)}" loading="lazy"></a>`;
  }).join("");
  return `${step.description?`<p>${esc(step.description)}</p>`:""}${args?`<div class="tags">${args}</div>`:""}
    ${step.message||step.trace?`<pre class="error">${esc([step.message,step.trace].filter(Boolean).join("\n"))}</pre>`:""}${files}`;
}
function steps(rows,src) {
  return (rows||[]).map((s,i)=>{
    const info = stepInfo(s,src)+steps(s.steps,src);
    const label = `<span>${i+1}. ${esc(s.name)}</span>${s.status?badge(s.status):""}<small>${duration(time(s))}</small>`;
    return info ? `<details ${["failed","broken"].includes(s.status)?"open":""}><summary>${label}</summary><div>${info}</div></details>` : `<div class="step">${label}</div>`;
  }).join("");
}
async function testView(id) {
  const t = data.tests.find(t=>t.id===id);
  if (!t) return back("Тесты","id")+empty("Тест не найден");
  const src = data.sources.find(s=>s.name===t.source);
  let item;
  try { item=(await getJSON(src.details))[t.uuid]; } catch { item=null; }
  const missing=!item;
  item ||= {};
  const attempts = t.attempt ? data.tests.filter(x=>x.source===t.source && x.historyId===t.historyId).sort((a,b)=>a.attempt-b.attempt) : [];
  return `${back("К тестам","id")}<h1>${esc(t.name)}</h1>
   <div class="meta">${badge(t.status)} ${t.suite.toUpperCase()} · ${date(t.start)} · ${duration(time(t))} ${ext(job(src),"Логи задания")} ${ext(artifact(t.source),"Артефакт")} ${!missing?ext(src.details,"JSON группы"):""}</div>
   ${panel(esc(objectLabel(t.object)),`<div class="pad">
    ${t.fullName?`<p>${esc(t.fullName)}</p>`:""}<div class="tags">${(t.tags||[]).map(tag=>link("tests",{q:tag},esc(tag),"tag")).join("")}</div>
    ${attempts.map(v=>link("tests",{id:v.id},"Попытка "+v.attempt+" "+badge(v.status),"tag")).join("")}
    ${missing?notice("Файл детализации недоступен. Проверьте исходное задание CI."):""}
    ${stepInfo({...item,message:t.message},src)}
    <small class="ids">UUID · ${esc(t.uuid)}<br>History ID · ${esc(t.historyId||"—")}<br>Test case ID · ${esc(t.testCaseId||"—")}</small>
    </div>`,more("coverage",{object:t.object},"Покрытие объекта"))}
    ${[["before","Подготовка"],["steps","Шаги"],["after","Завершение"]].map(([key,title])=>item[key]?.length ?
      panel(title+" "+showing(item[key].length),`<div class="steps">${steps(item[key],src)}</div>`):"").join("")}
    ${!missing&&!item.steps?.length?empty("Тестовый движок не записал отдельных шагов."):""}`;
}

function codeQuality() {
  if (!data.analysis) return `<h1>Качество кода</h1>${notice("Анализ недоступен. "+more("diagnostics",{}))}`;
  const m=data.metrics;
  const menu = switcher("view",{"":"Замечания · "+data.issues.filter(i=>i.type!=="HOTSPOT").length,hotspots:"Security Hotspots · "+data.issues.filter(i=>i.type==="HOTSPOT").length,rules:"Правила · "+data.ruleCount,metrics:"Метрики"});
  const sub = `<h1>Качество кода</h1>${panel("Весь код адаптера",qualityScale(),ext("rules.json","Правила JSON"),"wide")}${menu}`;
  if (params.view==="metrics") {
    const metrics = {files:"Файлы",ncloc:"Строки кода",lines:"Все строки",functions:"Методы",statements:"Операторы",comment_lines:"Строки комментариев",complexity:"Цикломатическая сложность",cognitive_complexity:"Когнитивная сложность",duplicated_files:"Файлы с повторами",duplicated_blocks:"Дублирующиеся блоки",duplicated_lines:"Дублирующиеся строки",duplicated_lines_density:"Дублирование, %",sqale_index:"Долг, мин",sqale_debt_ratio:"Относительный долг, %",security_remediation_effort:"Устранение уязвимостей, мин",reliability_remediation_effort:"Устранение ошибок, мин"};
    return sub+panel("Метрики проекта",`<div class="stats">${Object.entries(metrics).map(([k,v])=>stat(v,num(m[k]))).join("")}</div>`,more("coverage",{},"По модулям"));
  }
  if (params.view==="rules") {
    const keys = Object.keys(rules).filter(k=>ruleMatch(k,params.q)&&(!params.type||rules[k].type===params.type)&&(!params.severity||rules[k].severity===params.severity));
    return sub+filters(select("type","Категория",uniq(Object.values(rules).map(r=>r.type)),v=>categories[v]||v),
      select("severity","Критичность",uniq(Object.values(rules).map(r=>r.severity)),v=>severity[v]||v))+
      panel("Правила анализа "+showing(keys.length),page(keys,list=>table(["Правило","Критичность","Тип"],list.map(key=>`<tr><td>${link("quality",{...params,rule:key},esc(rules[key].name))}<small>${esc(key)}</small></td><td>${esc(severity[rules[key].severity]||"—")}</td><td>${esc(categories[rules[key].type]||"—")}</td></tr>`))));
  }
  const hot = params.view==="hotspots";
  const list = data.issues.filter(i=>(i.type==="HOTSPOT")===hot);
  const getter = {type:i=>i.securityCategory||i.type,severity:i=>i.severity,object:i=>i.path?.split("/").slice(1,3).join("/"),byRule:i=>i.rule};
  const items = list.filter(i=>issueMatch(i,params.q)&&Object.entries(getter).every(([key,get])=>!params[key]||get(i)===params[key]));
  const grade = v=>["BLOCKER","CRITICAL","HIGH","MAJOR","MEDIUM","MINOR","LOW","INFO"].indexOf(v);
  items.sort((a,b)=>params.sort==="file"?a.path.localeCompare(b.path)||a.line-b.line:grade(a.severity)-grade(b.severity));
  const incomplete = data.diagnostics.some(x=>/issues\/search|hotspots\/search|количество замечаний/.test(x));
  const explanation = hot?"Security Hotspot — участок, который требует проверки специалистом. Наличие такого участка само по себе не подтверждает уязвимость.":"Показаны нерешённые замечания. Закрытые и отклонённые исключены.";
  return sub+(list.length?filters(...Object.entries(getter).map(([key,get],i)=>select(key,["Категория","Критичность","Объект","Правило"][i],uniq(list.map(get)),v=>(key==="object"?objectLabel(v):categories[v]||severity[v]||v)+" · "+list.filter(i=>get(i)===v).length)),sortBy({file:"По файлу и строке"})):"")+
    panel((hot?"Security Hotspots":"Замечания")+" "+showing(items.length),
      (list.length?page(items,rows=>table(["Проблема","Критичность","Категория"],rows.map(i=>`<tr><td>${link("quality",{...params,issue:i.key},esc(i.message||i.key))}<small>${esc(i.path)} · ${esc(i.line)} · ${esc(i.rule)}</small></td><td>${esc(severity[i.severity]||i.severity)}</td><td>${esc(categories[i.type]||i.type)}</td></tr>`))):
      empty(incomplete?"Выгрузка неполная":hot?"Выгрузка не содержит Security Hotspots":"Открытых замечаний не найдено"))+`<p class="note">${explanation}</p>`,more("quality",{view:"rules"},"Изучить правила"))+
    panel("Сопровождение",`<div class="stats">${stat("Технический долг",m.sqale_index==null?"—":num(m.sqale_index)+" мин")}${stat("Дублирование",pct(m.duplicated_lines_density))}${stat("Блоки повторов",num(m.duplicated_blocks))}${stat("Строки кода",num(m.ncloc))}</div>`,more("quality",{view:"metrics"},"Все метрики"));
}
function ruleView(key) {
  const r = rules[key];
  if (!r) return empty("Правило не найдено");
  return back("К списку","rule")+`<h1>${esc(r.name)}</h1><p>${esc(key)} · ${esc(severity[r.severity]||r.severity)} · ${esc(categories[r.type]||r.type)}</p>`+
    panel("Описание правила",`<pre>${esc(r.description||"Описание не предоставлено")}</pre>`,more("quality",{byRule:key},"К замечаниям"));
}
function issueView(key) {
  const i = data.issues.find(i=>i.key===key);
  if (!i) return empty("Замечание не найдено");
  const location = v => v.path?`<p>${ext(sourceUrl(v.path,v.line),esc(v.path)+(v.line?":"+esc(v.line):""))} ${more("coverage",{file:v.path,line:v.line},"К строке")}</p>`:"";
  return back("К списку","issue")+`<h1>${esc(i.message)}</h1><p>${esc(i.key)} · ${esc(i.status)} · ${esc(i.severity)} · ${esc(i.type)} · ${esc(i.effort)}</p>`+
    panel("Место в коде",`<div class="pad">${location(i)}${(i.locations||[]).map(l=>esc(l.message)+location(l)).join("")}</div>`)+
    panel(ruleLink(i.rule),`<pre>${esc(rules[i.rule]?.description||"Нет описания")}</pre>`);
}

function coverageView() {
  const {unit,ui,both,miss}=data.lines, total=unit+ui+both+miss;
  const m=data.metrics;
  const condition = m.conditions_to_cover;
  const list = files.filter(f=>fileMatch(f,params.q)&&(!params.area||f.area===params.area)&&(!params.object||f.object===params.object)
    && (!params.filter || ({miss:f.missed,none:f.total && !f.covered,full:f.total&&!f.missed,unknown:!f.total})[params.filter]));
  const grouped = params.group==="object";
  let rows=list;
  if (grouped) rows=uniq(list.map(f=>f.object)).map(object=>{
    const group=list.filter(f=>f.object===object);
    const total=sum(group,"total"), covered=sum(group,"covered");
    return {object,total,covered,missed:total-covered,percent:ratio(covered,total),count:group.length};
  });
  rows.sort((a,b)=>params.sort==="name"?a.object.localeCompare(b.object,"ru"):params.sort==="asc"?(a.percent??101)-(b.percent??101):params.sort==="desc"?(b.percent??-1)-(a.percent??-1):b.missed-a.missed);
  return `<h1>Покрытие кода</h1>
   ${panel("Общие показатели",`<div class="stats">${stat("Покрытие SonarQube",pct(m.coverage))}${stat("Строки по XML",pct(ratio(total-miss,total)))}${stat("Покрыто / всего",total?num(total-miss)+" / "+num(total):"—")}${stat("Без покрытия",total?num(miss):"—")}${stat("Условия · покрыто / пропущено",condition&&m.uncovered_conditions!=null?num(condition-m.uncovered_conditions)+" / "+num(m.uncovered_conditions):"Нет данных")}</div>
   ${total?`<div class="legend">${[["Только Unit",unit],["Оба типа",both],["Только UI",ui],["Не покрыто",miss]].map(([k,v],i)=>`<span><i class="c${i}"></i>${k} <b>${num(v)}</b></span>`).join("")}</div><div class="stack">${[unit,both,ui,miss].map((v,i)=>`<i class="c${i}" style="width:${v*100/total}%"></i>`).join("")}</div>`:""}
   <p class="note">Строка учитывается один раз по файлу и номеру, даже если её выполнили несколько тестов. Проценты по модулям рассчитаны по строкам.</p>`)}
   ${switcher("group",{"":"По модулям",object:"По объектам"})}
   ${filters(areas(files),objects(files),select("filter","Все строки",["miss","none","full","unknown"],v=>({miss:"С пробелами",none:"Без покрытия",full:"Полное покрытие",unknown:"Нет данных"})[v]),sortBy({asc:"Сначала низкое",desc:"Сначала высокое",name:"По объекту",miss:"Больше пропусков"}))}
   ${panel((grouped?"Объекты":"Модули")+" "+showing(rows.length),page(rows,chunk=>table([grouped?"Объект":"Объект и модуль","Покрытие строк","Покрыто","Не покрыто","Всего"],chunk.map(f=>`<tr>
    <td>${grouped?link("coverage",{object:f.object},esc(objectLabel(f.object)))+`<small>Модулей · ${f.count}</small>`:
    link("coverage",{...params,file:f.path},esc(objName(f.object))+" · "+esc(moduleName(f.path)))+`<small>${esc(kind(f.object))} · ${esc(f.area)}</small>`}</td>
    <td><div class="value">${bar(f.percent)}${pct(f.percent)}</div></td><td>${f.total?num(f.covered):"—"}</td><td class="${f.missed?"attention":""}">${f.total?num(f.missed):"—"}</td><td>${f.total?num(f.total):"—"}</td></tr>`))))}`;
}
function ranges(numbers) {
  const result=[];
  for(const n of numbers) {
    if(result.length&&result.at(-1)[1]===n-1) result.at(-1)[1]=n;
    else result.push([n,n]);
  }
  return result;
}
function fileView(path) {
  const f=files.find(f=>f.path===path);
  if (!f) return back("К модулям","file")+empty("Нет данных по модулю");
  const m=f.metrics, rows=f.rows;
  const links=(numbers,cls)=>ranges(numbers).map(([a,b])=>link("coverage",{...params,line:a},a===b?a:a+"–"+b,"line "+cls)).join("");
  const line=Number.parseInt(params.line,10);
  const scope = f.methods.find(([a,,b])=>line>=a&&line<=b);
  const rowTypes = {miss:"Не покрыто",unit:"Только Unit",ui:"Только UI",both:"Unit и UI"};
  const hit = Object.keys(rowTypes).find(k=>rows[k]?.includes(line));
  const title = esc(objName(f.object))+" · "+esc(moduleName(path));
  return `${back("К покрытию","file")}<h1>${title}</h1>
   <p>${ext(sourceUrl(path),esc(path))}</p>
   ${panel("Покрытие модуля",`<div class="stats">${stat("Строки",pct(f.percent))}${stat("Покрыто / всего",f.total?num(f.covered)+" / "+num(f.total):"—")}${stat("Пропущено",f.total?num(f.missed):"—")}${stat("Условия · покрыто / всего",m.conditions_to_cover&&m.uncovered_conditions!=null?num(m.conditions_to_cover-m.uncovered_conditions)+" / "+num(m.conditions_to_cover):"Нет данных")}${stat("Дублирование",pct(m.duplicated_lines_density))}${stat("Сложность",num(m.complexity))}</div>`,more("tests",{object:f.object},"Тесты объекта"))}
   ${panel("Строки кода",`<div class="pad">
      <div class="row"><input data-key="line" aria-label="Номер строки" placeholder="Номер строки" type="number" min="1" value="${line||""}">
       ${line>0?ext(sourceUrl(path,line),"Строка "+line+(scope?" · "+esc(scope[1]):"")+" · "+(rowTypes[hit]||"Не измерена")):""}</div>
       ${Object.entries(rowTypes).map(([k,label])=>`<details ${k==="miss"||k===hit?"open":""}><summary>${label} ${showing(rows[k]?.length||0)}</summary><div class="lines">${links(rows[k]||[],k)}</div></details>`).join("")}</div>
       <p class="note">Выберите диапазон или введите номер строки, чтобы открыть исходный код на проверенной ревизии в GitHub.</p>`)}
    ${f.methods.length?panel("Методы",table(["Метод","Строки","Не покрыто"],f.methods.map(([a,name,b])=>`<tr><td>${link("coverage",{...params,line:a},esc(name))}</td><td>${a}–${b}</td><td>${links((rows.miss||[]).filter(n=>a<=n&&n<=b),"miss")||"—"}</td></tr>`))):empty("В выгрузке нет координат методов. Доступны ссылки на строки ревизии.")}`;
}
function diagnostics() {
  const a=data.analysis;
  const facts = {"Версия":data.version,"Commit":data.revision,"Запуск":data.run+" · попытка "+data.attempt,
    "Проект SonarQube":a?.project,"Анализ":a?.id,"Время анализа":date(a?.date),"Ревизия анализа":a?.revision,...data.environment};
  const sourceRows = data.sources.map(s=>`<tr><td>${ext(artifact(s.name),esc(s.name))}<small>${esc(s.group || "Модульные тесты")}</small></td>
    <td>${badge(s.result||"unknown")} ${ext(job(s),"Лог")}<small>Попытка ${s.attempt||"—"} · код ${s.exit??"—"}</small></td>
    <td>${s.records||"—"}</td><td>${s.attachments}${s.restricted?" + "+s.restricted+" в CI":""}</td><td>${s.coverage?"Есть":"Нет"}</td><td>${s.details?ext(s.details,"JSON"):"—"}</td></tr>`);
  return `<h1>Диагностика</h1>${data.complete?`<p class="state good">${icon("check")} Проверки завершены, обязательные источники получены</p>`:data.diagnostics.map(t=>notice(esc(t))).join("")}
  <div class="columns"><div>${panel("Сборка и окружение",`<dl>${Object.entries(facts).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v||"—")}</dd>`).join("")}</dl>`,ext(data.ci,"GitHub Actions"))}</div>
  <div>${panel("Этапы CI",`<dl>${Object.entries(data.stages).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${badge(v)}</dd>`).join("")}</dl>`)}</div></div>
  ${panel("Источники тестов",table(["Артефакт","Задание","Записи","Вложения","XML","Данные"],sourceRows)+`<p class="note">Исходные логи, снимки экрана и неочищенные вложения доступны в CI в пределах срока хранения и прав GitHub. Личные данные и параметры подключения исключаются из публичной версии.</p>`,ext(data.ci+"#artifacts","Артефакты"))}
  ${panel("Машиночитаемые данные",`<div class="pad"><p>${ext("report.json","report.json")} · состав сборки, идентификаторы тестов, метрики, замечания и построчное покрытие. ${a?ext("rules.json","rules.json"):""}</p><p>Поле sources[].details ведёт к шагам по UUID. В files[].rows указаны номера строк по группам miss, unit, ui и both.</p>${Object.keys(data.artifacts).filter(k=>!k.startsWith("test-results-")).map(k=>ext(artifact(k),esc(k))).join(" · ")}</div>`)}
  ${panel("Границы проверки",`<div class="pad"><p>Unit — проверки логики YAxUnit с отбором CI. UI — сценарии Vanessa Automation на отдельных копиях тестовой базы. Тесты сопоставлены с объектами по меткам и каталогам, области определены по именам объектов. Исполнение строки не подтверждает все варианты поведения.</p><p>Показатели статического анализа относятся к исходному коду адаптера. Они не заменяют проверку безопасности внедрения. Статус итоговой поставки и последующих заданий смотрите в GitHub Actions.</p></div>`)}`;
}

const cache = new Map();
async function getJSON(path) {
  if (!cache.has(path)) cache.set(path,fetch(path).then(r=>{if(!r.ok) throw Error(path);return r.json();}));
  return cache.get(path);
}
function search(q) {
  const hits=[];
  if(q.trim()) {
    if(match(q,data.version,data.revision,data.run,data.analysis?.id,data.analysis?.project))
      hits.push(more("diagnostics",{},"Версия и анализ · "+data.version));
    const groups=[
      ["Разделы",Object.keys(sections).filter(k=>match(q,sections[k],k)),k=>link(k,{},sections[k])],
      ["Тесты",data.tests.filter(t=>testMatch(t,q)),testLink],
      ["Замечания",data.issues.filter(i=>issueMatch(i,q)),issueLink],
      ["Модули",files.filter(f=>fileMatch(f,q)),fileLink],
      ["Правила",Object.keys(rules).filter(k=>ruleMatch(k,q)),ruleLink],
    ];
    for (const [label,items,render] of groups) if(items.length) {
      hits.push(`<h3>${label} ${showing(items.length)}</h3>`+items.slice(0,6).map(render).join(""));
      const dest={Тесты:"tests",Замечания:"quality",Модули:"coverage",Правила:"quality"}[label];
      if(items.length>6) hits.push(more(dest,{q,view:label==="Правила"?"rules":""},"Все результаты"));
    }
  }
  $(".found").innerHTML=hits.join("")||empty(q?"Нет совпадений":"Введите название, метку или идентификатор");
}
let generation=0;
async function render(keep=false) {
  const token=++generation;
  const [route,raw]=location.hash.slice(1).split("?");
  section=Object.hasOwn(sections,route)?route:"overview";
  params=Object.fromEntries(new URLSearchParams(raw));
  $("nav").innerHTML=Object.entries(sections).map(([k,title])=>link(k,{},icon(k)+`<span>${title}</span>`,k===section?"active":"")).join("");
  $(".active").setAttribute("aria-current","page");
  document.title=sections[section]+" · "+data.version+" · Kafka Adapter";
  try {
    let result;
    switch(section) {
      case "tests": result=params.id?await testView(params.id):testList(); break;
      case "quality": result=params.issue?issueView(params.issue):params.rule?ruleView(params.rule):codeQuality(); break;
      case "coverage": result=params.file?fileView(params.file):coverageView(); break;
      case "diagnostics": result=diagnostics(); break;
      default: result=overview();
    }
    if (token!==generation) return;
    $("#content").innerHTML=result;
    if (!keep) { window.scrollTo(0,0); $("#content").focus({preventScroll:true}); }
  } catch(e) {
    $("#content").innerHTML=notice("Не удалось прочитать данные раздела. "+more("diagnostics",{}));
    console.error(e);
  }
}
function changeFilter(input) {
  const key=input.dataset.key, value=input.value, cursor=input.selectionStart;
  history.replaceState(null,"",url(section,{...params,[key]:value,page:null}));
  render(true).then(()=>{
    const next=$(`[data-key="${key}"]`);
    next?.focus({preventScroll:true});
    if (cursor!=null) next?.setSelectionRange(cursor,cursor);
  });
}
async function start() {
  data=await getJSON("report.json");
  rules=data.analysis?await getJSON("rules.json"):{};
  tests=data.tests.filter(t=>!t.retry);
  files=data.files.map(f=>{
    const total=Object.values(f.rows).reduce((n,list)=>n+list.length,0);
    const missed=f.rows.miss?.length||0, covered=total-missed;
    return {...f,total,covered,missed,percent:ratio(covered,total)};
  });
  $("#search").innerHTML=icon("search")+"Поиск по отчёту <kbd>/</kbd>";
  $("#ci").href=data.ci;
  $("#ci").innerHTML="GitHub Actions "+icon("external",15);
  $("footer").innerHTML="Kafka Adapter · "+esc(data.version)+" <span>"+ext("report.json","Данные JSON")+"</span>";
  const finder=$("#finder");
  $("#search").onclick=()=>{finder.showModal();search($("#finder input").value);$("#finder input").select();};
  $("#finder button").onclick=()=>finder.close();
  finder.oninput=e=>search(e.target.value);
  finder.onclick=e=>{if(e.target.closest("a")||e.target===finder) finder.close();};
  window.onkeydown=e=>{if(e.key==="/"&&!finder.open&&!e.target.matches("input,select")){e.preventDefault();$("#search").click();}};
  window.onhashchange=()=>render();
  $("#content").oninput=e=>{if(e.target.dataset.key) changeFilter(e.target);};
  $("#content").onclick=async e=>{
    const btn=e.target.closest("[data-csv]");
    if(!btn) return;
    const block=btn.parentNode;
    if (block.querySelector("pre")) {block.querySelector("pre").remove();return;}
    const pre=document.createElement("pre");
    block.appendChild(pre);
    try {
      const response=await fetch(btn.dataset.csv);
      if(!response.ok) throw Error();
      pre.textContent=await response.text();
    } catch {pre.textContent="Не удалось загрузить вложение";}
  };
  await render();
}
if (typeof document!=="undefined") start().catch(()=>{
  $("#content").innerHTML=notice("Ошибка загрузки отчёта. Проверьте доступность файлов JSON и открытие страницы по HTTP.");
});
