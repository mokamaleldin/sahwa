import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
async function moduleFrom(path){const code=ts.transpileModule(readFileSync(path,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));}
const {universities}=await moduleFrom("src/data/universities.ts");
const {makeProjection,provincePath,MAP_WIDTH,MAP_HEIGHT,fitBounds,projectedPoints,layoutLabels,zoomCamera}=await moduleFrom("src/lib/universityMap.ts");
const provinces=JSON.parse(readFileSync("src/data/turkey-map.json","utf8"));
test("province data and existing university communities remain consistent",()=>{assert.equal(provinces.length,81);assert.equal(new Set(provinces.map(p=>p.id)).size,81);assert.deepEqual(universities.map(u=>u.id),["istinye","bilgi","gelisim"]);assert.equal(universities.reduce((n,u)=>n+u.campuses.length,0),4);for(const u of universities){assert.ok(provinces.some(p=>p.id===u.provinceId));assert.ok(u.whatsappGroup.startsWith("https://chat.whatsapp.com/"));}});
test("country and city projection retain campus centers inside visible frame",()=>{const campuses=universities.flatMap(u=>u.campuses);for(const project of [makeProjection([],true),makeProjection(campuses)]){for(const p of campuses){const [x,y]=project(p.lon,p.lat);assert.ok(x>24&&x<MAP_WIDTH-24&&y>24&&y<MAP_HEIGHT-24);}const paths=provinces.map(p=>provincePath(p,project));assert.ok(paths.every(p=>p.startsWith("M")&&p.endsWith("Z")&&!p.includes("NaN")&&!p.includes("Infinity")));}const project=makeProjection(campuses);const markers=campuses.map(p=>project(p.lon,p.lat));for(let i=0;i<markers.length;i++)for(let j=i+1;j<markers.length;j++)assert.ok(Math.hypot(markers[i][0]-markers[j][0],markers[i][1]-markers[j][1])>30);});
test("map supports keyboard selection and community page has only the join section",()=>{const map=readFileSync("src/components/shared/UniversityMap.tsx","utf8"),page=readFileSync("src/views/UniversityPage.tsx","utf8");assert.ok(map.includes('onKeyDown'));assert.ok(map.includes('aria-pressed'));assert.ok(map.includes('selected.university.whatsappGroup'));assert.ok(!page.includes("studentMessage"));assert.ok(!page.includes("university.introduction"));assert.ok(page.includes("university.whatsappGroup"));});

test("every province can be fitted without clipping and Istanbul contains four named campus points",()=>{
 const project=makeProjection([],true);
 for(const aspect of [360/430,1100/610])for(const province of provinces){
  const points=projectedPoints(province,project),c=fitBounds(points,aspect,.16);
  assert.ok(points.every(([x,y])=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h),province.name);
 }
 const districts=JSON.parse(readFileSync("src/data/istanbul-districts.json","utf8"));assert.equal(districts.length,39);
 const istanbul=provinces.find(p=>p.id===34),points=projectedPoints(istanbul,project);
 for(const [w,h] of [[360,430],[390,430],[1100,610]]){
  const c=fitBounds(points,w/h,.16),scale=c.w/w;
  const campusPoints=universities.flatMap(u=>u.campuses.map(p=>project(p.lon,p.lat)));
  assert.ok(campusPoints.every(([x,y])=>x>=c.x&&x<=c.x+c.w&&y>=c.y&&y<=c.y+c.h));
  const boxes=layoutLabels(campusPoints.map(([x,y])=>[(x-c.x)/scale,(y-c.y)/scale]),w,h);
  for(const b of boxes)assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=w&&b.y+b.h<=h);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,"campus labels overlap at "+w);}
  assert.ok(zoomCamera(c,.5).w<c.w);
 }
});
test("province explorer includes inactive provinces, real districts and direct contact",()=>{
 const map=readFileSync("src/components/shared/UniversityMap.tsx","utf8");
 assert.ok(map.includes("chooseProvince(p.id)"));assert.ok(map.includes("districtShapes.map"));assert.ok(map.includes("layoutLabels"));assert.ok(map.includes("requestAnimationFrame"));assert.ok(map.includes("mailto:sahwaturkey@gmail.com"));assert.ok(!map.includes("lg:grid-cols-[minmax(0,1fr)_280px]"));assert.ok(!map.includes("{i+1}"));
});
