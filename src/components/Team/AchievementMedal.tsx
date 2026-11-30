"use client";
import {useId} from "react";
import {Flag,UsersRound,Clapperboard,Handshake,CodeXml,Hourglass,Lightbulb,GraduationCap,Heart,Footprints,Sprout,TreeDeciduous,Star,Sun} from "lucide-react";
const levels=[Footprints,Handshake,Sprout,TreeDeciduous,Sun];
const honors={leadership:Flag,teams:UsersRound,media:Clapperboard,relations:Handshake,technology:CodeXml,continuity:Hourglass,initiative:Lightbulb,mentoring:GraduationCap,community:Heart};
const tones=[["#dfac84","#8e523a","#f5d4af"],["#d9e1df","#82918e","#f6f8f3"],["#f8dc8c","#aa6b28","#fff2bf"],["#f6d580","#926123","#fff0ab"],["#ffe4a2","#a56b23","#fff5cf"]];
const star=(n:number,outer:number,inner:number)=>Array.from({length:n*2},(_,i)=>{const a=i*Math.PI/n-Math.PI/2,r=i%2?inner:outer;return (60+r*Math.cos(a)).toFixed(2)+","+(73+r*Math.sin(a)).toFixed(2)}).join(" ");
export default function AchievementMedal({level=2,honor,earned=true}:{level?:number;honor?:string;earned?:boolean}){
 const id=useId().replaceAll(":",""),metal=id+"-metal",face=id+"-face",ribbon=id+"-ribbon";
 const tier=Math.max(0,Math.min(4,level)),[light,dark,shine]=tones[tier];
 const Symbol=honor?honors[honor as keyof typeof honors]||Star:levels[tier];
 const ornate=tier>=3||Boolean(honor);
 return <svg viewBox="0 0 120 126" className={"achievement-medal"+(earned?"":" achievement-medal-locked")} aria-hidden="true" focusable="false">
 <defs>
 <linearGradient id={metal} x1="0" y1="0" x2="1" y2="1"><stop stopColor={shine}/><stop offset=".3" stopColor={light}/><stop offset=".62" stopColor={dark}/><stop offset=".83" stopColor={light}/><stop offset="1" stopColor={shine}/></linearGradient>
 <radialGradient id={face} cx=".32" cy=".23" r=".9"><stop stopColor={shine}/><stop offset=".65" stopColor={light}/><stop offset="1" stopColor={dark}/></radialGradient>
 <linearGradient id={ribbon} x2="1" y2="1"><stop stopColor="#a34b51"/><stop offset=".5" stopColor="#752026"/><stop offset="1" stopColor="#350e15"/></linearGradient>
 </defs>
 <path d="M31 8H53L72 45 57 52Z" fill={"url(#"+ribbon+")"} stroke={dark} strokeWidth="1.2"/>
 <path d="M67 8H89L64 53 49 44Z" fill={"url(#"+ribbon+")"} stroke={dark} strokeWidth="1.2"/>
 <path d="M37 10L59 46M83 10L61 46" stroke={light} strokeWidth="1.8" opacity=".9"/>
 <rect x="52" y="40" width="16" height="12" rx="3" fill={"url(#"+metal+")"} stroke={dark}/>
 {ornate&&<g fill={"url(#"+metal+")"} stroke={dark} strokeWidth=".5">{[0,1,2,3,4].map(i=><g key={i}><ellipse cx={20+i*2.2} cy={62+i*9} rx="3.6" ry="8" transform={`rotate(${-34+i*10} ${20+i*2.2} ${62+i*9})`}/><ellipse cx={100-i*2.2} cy={62+i*9} rx="3.6" ry="8" transform={`rotate(${34-i*10} ${100-i*2.2} ${62+i*9})`}/></g>)}</g>}
 {tier>=2?<polygon points={star(tier===4?12:8,39,32)} fill={"url(#"+metal+")"} stroke={dark} strokeWidth="1.4"/>:<circle cx="60" cy="73" r="36" fill={"url(#"+metal+")"} stroke={dark} strokeWidth="1.4"/>}
 <circle cx="60" cy="73" r="29" fill={"url(#"+face+")"} stroke={shine} strokeWidth="1.6"/>
 <circle cx="60" cy="73" r="24" fill={tier>=3||honor?"#752026":"none"} stroke={dark} strokeWidth="1.1"/>
 {tier>=2&&<circle cx="60" cy="73" r="26.6" fill="none" stroke={dark} strokeWidth=".8" strokeDasharray="1 3"/>}
 <Symbol x="44" y="57" width="32" height="32" stroke={tier>=3||honor?shine:"#75431e"} strokeWidth={1.75}/>
 {tier>=3&&<path d="M51 104L60 113 69 104" fill="none" stroke={light} strokeWidth="1.6"/>}
 </svg>;
}
