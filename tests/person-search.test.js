import test from "node:test";
import assert from "node:assert/strict";
import {personSearchScore,rankPersonOptions} from "../shared/person-search.js";
test("Arabic name search handles hamza, diacritics, compound spacing and word order",()=>{
 assert.equal(personSearchScore("أحمد عبد الرحمن","احمد عبدالرحمن"),100);
 assert.equal(personSearchScore("كامليا حمدان","حمدان كامليا"),70);
 assert.equal(personSearchScore("كَامِلْيا","كامليا"),100);
 assert.equal(personSearchScore("محمد علي","كامليا"),-1);
 const result=rankPersonOptions([{id:"1",title:"محمد كامليا"},{id:"2",title:"كامليا"},{id:"3",title:"كامليا حمدان"}],"كامليا");
 assert.deepEqual(result.map(x=>x.id),["2","3","1"]);
});
