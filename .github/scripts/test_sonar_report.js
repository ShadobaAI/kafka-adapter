const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "sonar-report-template/assets/app.js"), "utf8");
const ctx = vm.createContext({URLSearchParams});
const run = js => vm.runInContext(js, ctx);
run(source);
run(`
  params={}; section="overview"; files=[]; tests=[]; rules={};
  data={ci:"https://github.com/x/y/actions/runs/12", revision:"a".repeat(40), stages:{},
        run:12, attempt:2, environment:{}, metrics:{}, lines:{unit:0,ui:0,both:0,miss:0},
        diagnostics:["Нет данных"], sources:[], issues:[], artifacts:{}, tests:[]};
`);

test("missing metrics and failed sources are never reported as zero or passed",()=>{
  assert.equal(run("pct(null)"),"—");
  assert.equal(run("pct(0)"),"0 %");
  assert.equal(run("ratio(0,0)"),null);
  assert.match(run("overview()"),/Проверить результаты/);
  assert.match(run("codeQuality()"),/Анализ недоступен/);
  assert.doesNotMatch(run("coverageView()"),/NaN|Infinity|undefined/);
  assert.match(run("diagnostics()"),/Нет данных/);
});

test("Russian search, identifiers and safe anchors",()=>{
  assert.ok(run('testMatch({name:"Отчёт",id:"uuid-2"},"отчет UUID-2")'));
  assert.equal(run('url("tests",{id:"a#b & c",q:null})'),"#tests?id=a%23b+%26+c");
  assert.equal(run('sourceUrl("src/Модуль.bsl",27)'),"https://github.com/x/y/blob/"+"a".repeat(40)+"/src/%D0%9C%D0%BE%D0%B4%D1%83%D0%BB%D1%8C.bsl#L27");
  assert.equal(run('JSON.stringify(ranges([2,4,5,6,9]))'),"[[2,2],[4,6],[9,9]]");
});

test("failed steps show a safe trace, nested steps and missing attachments",()=>{
  const text = run('steps([{status:"failed",trace:"<script>",steps:[{name:"click",attachments:[{missing:true}]}]}],{})');
  assert.match(text,/open/);
  assert.match(text,/&lt;script&gt;/);
  assert.match(text,/click/);
  assert.match(text,/Вложение отсутствует/);
});

test("findings and hotspots have separate details, locations and rule descriptions",()=>{
  run(`data.analysis={};data.issues=[
      {type:"BUG",status:"OPEN",severity:"BLOCKER",message:"Ошибка",rule:"r",key:"A",path:"src/1.bsl",line:2},
      {type:"HOTSPOT",status:"TO_REVIEW",severity:"HIGH",message:"Риск",key:"B",path:"src/2.bsl",line:7}];
      rules={r:{name:"Правило",description:"Описание"}};section="quality";`);
  assert.match(run('codeQuality()'),/issue=A/);
  assert.doesNotMatch(run('codeQuality()'),/issue=B/);
  assert.match(run('issueView("A")'),/Описание/);
  assert.match(run('issueView("A")'),/1\.bsl#L2/);
  assert.match(run('params={view:"hotspots"};codeQuality()'),/issue=B/);
});
