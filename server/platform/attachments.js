import { TeamError } from "../team-data.js";
export function validateAttachment(raw,label="المرفق"){
  if(raw==null||raw==="")return null;
  if(typeof raw!=="object"||typeof raw.name!=="string"||typeof raw.data!=="string"||!["application/pdf","image/jpeg","image/png","image/webp"].includes(raw.type)||raw.name.length>160||/[\x00-\x1f/\\]/.test(raw.name)||raw.data.length>700000||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.data))throw new TeamError("ملف غير صالح في "+label+" (PDF أو صورة، بحد أقصى 500 كيلوبايت).");
  const b=Buffer.from(raw.data,"base64");
  const valid=raw.type==="application/pdf"?b.subarray(0,5).toString()==="%PDF-":raw.type==="image/jpeg"?b[0]===255&&b[1]===216:raw.type==="image/png"?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):b.subarray(0,4).toString()==="RIFF"&&b.subarray(8,12).toString()==="WEBP";
  if(!valid||!b.length||b.length>512000||b.toString("base64")!==raw.data)throw new TeamError("محتوى الملف غير صالح.");
  return {name:raw.name,type:raw.type,data:raw.data};
}
