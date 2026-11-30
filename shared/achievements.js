export const LEVELS=[{count:5,title:"بذرة الخير"},{count:10,title:"رفيق الصحوة"},{count:20,title:"غارس الأثر"},{count:50,title:"باني الصحوة"},{count:100,title:"أثر ممتد"}];
export const WORK_CATEGORIES={media:"الإعلام المركزي",relations:"العلاقات",technology:"التقنية",finance:"المالية",competitions:"المسابقات",programs:"المساقات والبرامج",teams:"بناء الفرق",community:"خدمة المجتمع",other:"مساهمة أخرى"};
export const HONORS={leadership:"وسام القيادة",teams:"وسام بناء الفرق",media:"وسام العطاء الإعلامي",relations:"وسام بناء العلاقات",technology:"وسام المساهمة التقنية",continuity:"وسام استمرارية العطاء",initiative:"وسام المبادرة والابتكار",mentoring:"وسام تأهيل الأعضاء",community:"وسام خدمة المجتمع"};
export function journey(records){
 const work=records.filter(r=>r.recordType==="work").sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const honors=records.filter(r=>r.recordType==="honor");
 const earned=LEVELS.filter(l=>work.length>=l.count).map(l=>({...l,date:work[l.count-1].date}));
 const next=LEVELS.find(l=>l.count>work.length)||null;
 return {total:work.length,events:work.filter(r=>r.category==="event").length,led:work.filter(r=>r.category==="event"&&r.role==="lead").length,earned,next,honors,records:[...work].reverse()};
}

export const LEVEL_DESCRIPTIONS=["كل أثر يبدأ ببذرة.","الصحبة التي تعين على الخير.","غرس يتجدد بالعطاء.","عطاء ينهض به العمل.","خير يمتد إلى من بعدك."];
export const HONOR_IDENTITY={leadership:{name:"وسام الأمانة",meaning:"القيادة وتحمل المسؤولية"},teams:{name:"وسام البنيان",meaning:"بناء الفرق وجمع الطاقات"},media:{name:"وسام البيان",meaning:"العطاء الإعلامي وصناعة الوعي"},relations:{name:"وسام الوصل",meaning:"بناء العلاقات ومد جسور التعاون"},technology:{name:"وسام الإتقان",meaning:"المساهمة التقنية وتحسين العمل"},continuity:{name:"وسام الثبات",meaning:"استمرارية العطاء"},initiative:{name:"وسام المبادرة",meaning:"الابتكار والمبادرة بالخير"},mentoring:{name:"وسام الغرس",meaning:"تأهيل الأعضاء وتنمية قدراتهم"},community:{name:"وسام النفع",meaning:"خدمة المجتمع"}};
