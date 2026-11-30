"use client";
import {useId} from "react";
const marks:Record<string,string>={
 seed:"M60 92V65Q34 65 36 43Q59 43 60 65Q62 45 84 38Q85 64 60 65M44 93Q60 85 76 93",
 fellowship:"M35 72L47 60L60 72L73 60L85 72M34 72L47 85L60 72L73 85L86 72M45 55Q45 44 55 44Q60 44 60 53Q60 44 66 44Q76 44 76 55",
 growth:"M60 96V43M60 77Q35 76 37 54Q58 55 60 77M60 67Q62 45 82 45Q83 66 60 67M45 96H75",
 building:"M34 94V64Q34 43 60 30Q86 43 86 64V94H34M46 94V65Q46 53 60 45Q74 53 74 65V94M60 68V90",
 legacy:"M34 94V65Q34 43 60 30Q86 43 86 65V94M45 94V67Q45 52 60 45Q75 52 75 67V94M60 16V24M23 38L31 45M97 38L89 45M20 72H28M92 72H100",
 leadership:"M60 92V39M41 47L60 39L79 47L79 66Q79 81 60 94Q41 81 41 66ZM51 66L57 73L70 57",
 teams:"M35 91V65Q35 55 45 49Q55 55 55 65V91M55 91V54Q55 41 65 35Q75 41 75 54V91M75 91V65Q75 55 85 49Q95 55 95 65V91M29 92H101",
 media:"M36 45Q50 38 60 49Q70 38 84 45V82Q70 77 60 89Q50 77 36 82ZM60 49V89M43 55L51 57M69 57L77 55M43 65L51 67M69 67L77 65",
 relations:"M36 83L49 70L60 82L73 69L85 82M31 73L46 57L59 69L73 55L89 72M37 54L43 48M77 46L83 52",
 technology:"M38 53H82V89H38ZM48 43V53M60 43V53M72 43V53M48 89V99M60 89V99M72 89V99M28 65H38M28 77H38M82 65H92M82 77H92M52 62L44 71L52 80M68 62L76 71L68 80",
 continuity:"M43 43H77M43 94H77M47 44V53Q47 62 60 69Q73 76 73 85V94M73 44V53Q73 62 60 69Q47 76 47 85V94M49 89L60 80L71 89",
 initiative:"M60 96V83M48 91H72M46 78Q46 70 40 63Q32 39 60 35Q88 39 80 63Q74 70 74 78ZM60 23V29M25 42L33 46M95 42L87 46",
 mentoring:"M36 85Q48 78 60 88Q72 78 84 85V55Q72 48 60 58Q48 48 36 55ZM60 58V88M60 51V40M60 42Q49 40 49 32Q59 32 60 42M60 42Q71 40 71 32Q61 32 60 42",
 community:"M60 91L34 66Q20 43 43 40Q54 40 60 52Q66 40 77 40Q100 43 86 66Z M47 69L55 77L73 57"
};
const palettes=[["#e9bf8b","#916136","#f9dfb7","#552a1d"],["#e8d7b0","#9a7846","#fff2d4","#752026"],["#e7c577","#a37b33","#fff0bb","#4a6255"],["#e8c47b","#a06f32","#fff1c9","#752026"],["#f3d492","#9b6d28","#fff5d6","#350e15"]];
const levelMarks=["seed","fellowship","growth","building","legacy"];
const rosette=(n:number,r:number,inner:number)=>Array.from({length:n*2},(_,i)=>{const a=i*Math.PI/n-Math.PI/2,d=i%2?inner:r;return (60+d*Math.cos(a)).toFixed(2)+","+(66+d*Math.sin(a)).toFixed(2)}).join(" ");
export default function AchievementMedal({level=2,honor,earned=true}:{level?:number;honor?:string;earned?:boolean}){
 const id=useId().replaceAll(":",""),gold=id+"-gold",enamel=id+"-enamel";
 const tier=Math.max(0,Math.min(4,level)),[light,dark,shine,ground]=palettes[tier];
 const mark=marks[honor||levelMarks[tier]]||marks.seed;
 const arch="M60 10Q109 34 109 63V99L60 123 11 99V63Q11 34 60 10Z";
 const outline=honor||tier>=3?arch:tier===2?undefined:"M60 12Q104 36 104 67Q104 102 60 120Q16 102 16 67Q16 36 60 12Z";
 return <svg viewBox="0 0 120 132" className={"achievement-medal sahwa-seal"+(earned?"":" achievement-medal-locked")} aria-hidden="true" focusable="false">
 <defs><linearGradient id={gold} x1="0" y1="0" x2="1" y2="1"><stop stopColor={shine}/><stop offset=".28" stopColor={light}/><stop offset=".55" stopColor={dark}/><stop offset=".78" stopColor={light}/><stop offset="1" stopColor={shine}/></linearGradient><radialGradient id={enamel} cx=".4" cy=".15" r=".95"><stop stopColor={ground}/><stop offset="1" stopColor="#350e15"/></radialGradient></defs>
 {outline?<path d={outline} fill={"url(#"+gold+")"} stroke={dark} strokeWidth="1.4"/>:<polygon points={rosette(8,53,44)} fill={"url(#"+gold+")"} stroke={dark} strokeWidth="1.4"/>}
 <path d="M60 21Q99 41 99 66V94L60 113 21 94V66Q21 41 60 21Z" fill={"url(#"+enamel+")"} stroke={shine} strokeWidth="1.4"/>
 {tier>=2&&<path d="M60 27Q94 45 94 66V91L60 107 26 91V66Q26 45 60 27Z" fill="none" stroke={light} strokeWidth=".8" strokeDasharray="1 3"/>}
 <g stroke={shine} fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={mark}/></g>
 <g fill={shine}>{Array.from({length:honor?3:tier+1},(_,i)=><circle key={i} cx={60+(i-((honor?3:tier+1)-1)/2)*7} cy="103" r="1.7"/>)}</g>
 </svg>;
}
