import test from "node:test";
import assert from "node:assert/strict";
import {createElement as h,act} from "react";
import {JSDOM} from "jsdom";
import {compileUI} from "./helpers/compile-ui.js";

const at=compileUI("tmp/event-pagination-tests",[
 "shared/team-options.js","shared/person-search.js","shared/platform-roles.js","shared/volunteer-roles.js",
 "src/lib/team.ts","src/components/shared/PageIdentity.tsx","src/components/Team/TeamDialog.tsx",
 "src/components/Team/DomainHistory.tsx","src/components/Team/TeamComboField.tsx","src/components/Team/EventForm.tsx","src/views/TeamEvents.tsx",
]);
test("editing events in page three preserves the current page and permits consecutive saves",async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:"https://sahwa.world/team/events",pretendToBeVisual:true});
 const prev={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,act:globalThis.IS_REACT_ACT_ENVIRONMENT};
 globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const events=Array.from({length:30},(_,i)=>({id:String(i+1),revision:1,title:"لقاء "+(i+1),eventDate:"2026-11-"+String(30-i).padStart(2,"0"),responsibleId:null,responsible:"",attendance:null,notes:"",canEdit:true,canDelete:true,audience:"private"}));
 let saves=0;
 globalThis.fetch=async(path,opts={})=>{
  assert.equal(path,"/api/events");
  if(opts.method==="PUT"){const body=JSON.parse(opts.body);const e=events.find(e=>e.id===body.id);assert.ok(e);Object.assign(e,body.event,{revision:e.revision+1});saves++;return Response.json({event:e});}
  return Response.json({events,volunteers:[],canCreate:true});
 };
 const {createRoot}=await import("react-dom/client");
 const {HelmetProvider}=await import("react-helmet-async");
 HelmetProvider.canUseDOM=false;
 const {default:Events}=await at("src/views/TeamEvents.js");
 const root=createRoot(document.getElementById("root"));
 const page=()=>document.querySelector(".team-pagination span")?.textContent.trim();
 const next=()=>[...document.querySelectorAll(".team-pagination button")].find(b=>b.textContent.includes("التالي"));
 try{
  await act(async()=>root.render(h(HelmetProvider,null,h(Events))));
  await act(async()=>next().click());
  await act(async()=>next().click());
  assert.equal(page(),"3 / 3");
  for(const n of [25,26]){
   const edit=document.querySelector('button[aria-label="تعديل فعالية لقاء '+n+'"]');
   assert.ok(edit);
   await act(async()=>edit.click());
   await act(async()=>document.querySelector("dialog form").dispatchEvent(new dom.window.Event("submit",{bubbles:true,cancelable:true})));
   assert.equal(document.querySelector("dialog"),null);
   assert.equal(page(),"3 / 3");
  }
  assert.equal(saves,2);
 }finally{
  await act(async()=>root.unmount());dom.window.close();
  globalThis.window=prev.window;globalThis.document=prev.document;globalThis.fetch=prev.fetch;globalThis.IS_REACT_ACT_ENVIRONMENT=prev.act;
 }
});
