import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import {validateCertificateTemplate} from "../server/certificate-template-api.js";
import {LEVELS,HONORS,HONOR_IDENTITY,journey} from "../shared/achievements.js";
test("recognition names preserve all five milestone thresholds and old honor keys",()=>{
 assert.deepEqual(LEVELS.map(l=>l.count),[5,10,20,50,100]);
 assert.deepEqual(Object.keys(HONORS).sort(),Object.keys(HONOR_IDENTITY).sort());
 const data=journey(Array.from({length:10},(_,i)=>({id:String(i),recordType:"work",date:"2025-01-01",category:"media"})));
 assert.equal(data.total,10);assert.equal(data.earned.length,2);assert.equal(data.earned[1].title,"رفيق الصحوة");
});
test("certificate template rejects non-PNG, oversize dimensions and incompatible portrait format",()=>{
 const png=(w,h)=>{const b=Buffer.alloc(33);Buffer.from("89504e470d0a1a0a","hex").copy(b);b.writeUInt32BE(13,8);b.write("IHDR",12,"ascii");b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return "data:image/png;base64,"+b.toString("base64");};
 assert.equal(validateCertificateTemplate(png(2106,1489)).width,2106);
 assert.throws(()=>validateCertificateTemplate(png(1489,2106)));assert.throws(()=>validateCertificateTemplate(png(10000,7071)));assert.throws(()=>validateCertificateTemplate("data:image/svg+xml;base64,AAAA"));assert.throws(()=>validateCertificateTemplate("data:image/png;base64,AAAA"));
});
test("single-page PDF encoder writes a correct xref and image stream length",async()=>{
 const code=ts.transpileModule(readFileSync("src/lib/certificatePdf.ts","utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 const {jpegCertificatePdf}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
 const bytes=Buffer.from(await jpegCertificatePdf(new Uint8Array([255,216,255,217]),2480,1754).arrayBuffer()),str=bytes.toString("latin1");
 assert.ok(str.startsWith("%PDF-1.4"));assert.ok(str.includes("/MediaBox [0 0 841.89 595.28]"));assert.ok(str.includes("/Length 4"));
 const xref=Number(str.match(/startxref\n(\d+)/)[1]);assert.equal(str.slice(xref,xref+4),"xref");
 const entries=str.slice(xref).split("\n").slice(3,8);entries.forEach((e,i)=>assert.equal(str.slice(Number(e.slice(0,10)),Number(e.slice(0,10))+7),(i+1)+" 0 obj"));
});
