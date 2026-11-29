import { normalizeSearch } from "./team-options.js";
const tidy = value => normalizeSearch(value).replace(/[\s\u200c\u200d]+/g," ").trim();
const compact = value => tidy(value).replace(/ /g,"");
export function personSearchScore(name, query, extra = "") {
  const q = tidy(query), n = tidy(name);
  if(!q) return 0;
  const qc=compact(q), nc=compact(n);
  if(n===q || nc===qc) return 100;
  if(n.startsWith(q+" ") || nc.startsWith(qc)) return 90;
  if(n.includes(q) || nc.includes(qc)) return 80;
  const words=q.split(" ").filter(Boolean);
  if(words.every(w=>nc.includes(compact(w)))) return 70;
  const text=compact(name+" "+extra);
  if(words.every(w=>text.includes(compact(w)))) return 40;
  return -1;
}
export function rankPersonOptions(options,query) {
  return options.map((option,index)=>({option,index,score:personSearchScore(option.title,query,[option.status,option.keywords].filter(Boolean).join(" "))}))
    .filter(item=>item.score>=0).sort((a,b)=>b.score-a.score||a.index-b.index).map(item=>item.option);
}
