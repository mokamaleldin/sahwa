// Small, deterministic equirectangular overview projection; no external map requests.
export type Point = readonly [number, number];
export type Province = {id:number;name:string;polygons:number[][][][]};
export type CampusPoint = {lat:number;lon:number};
export const MAP_WIDTH=900,MAP_HEIGHT=460;
export function makeProjection(points:CampusPoint[],country=false){
 const lons=points.map(p=>p.lon),lats=points.map(p=>p.lat);
 const centerLon=country?35.25:(Math.min(...lons)+Math.max(...lons))/2;
 const centerLat=country?39:(Math.min(...lats)+Math.max(...lats))/2;
 const cos=Math.cos(centerLat*Math.PI/180);
 const width=country?20*cos:Math.max(.48,Math.max(...lons)-Math.min(...lons)+.25)*cos;
 const height=country?8:Math.max(.28,Math.max(...lats)-Math.min(...lats)+.18);
 const scale=Math.min((MAP_WIDTH-72)/width,(MAP_HEIGHT-64)/height);
 return (lon:number,lat:number):Point=>[MAP_WIDTH/2+(lon-centerLon)*cos*scale,MAP_HEIGHT/2-(lat-centerLat)*scale];
}
export function provincePath(province:Province,project:(lon:number,lat:number)=>Point){
 return province.polygons.flatMap(polygon=>polygon.map(ring=>ring.map(([lon,lat],i)=>{const [x,y]=project(lon,lat);return (i?"L":"M")+x.toFixed(1)+","+y.toFixed(1);}).join("")+"Z")).join("");
}

export type Camera = {x:number;y:number;w:number;h:number};
export function fitBounds(points:readonly Point[],aspect:number,padding=.12):Camera{
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const w=Math.max((maxX-minX)*(1+padding*2),(maxY-minY)*(1+padding*2)*aspect,.01);
 const h=w/aspect;
 return {x:(minX+maxX-w)/2,y:(minY+maxY-h)/2,w,h};
}
export function projectedPoints(p:Province,project:(lon:number,lat:number)=>Point):Point[]{return p.polygons.flat(2).map(([lon,lat])=>project(lon,lat));}
export function zoomCamera(c:Camera,factor:number):Camera{const w=c.w*factor,h=c.h*factor;return {x:c.x+(c.w-w)/2,y:c.y+(c.h-h)/2,w,h};}
export type LabelBox={x:number;y:number;w:number;h:number};
export function layoutLabels(points:readonly Point[],width:number,height:number){
 const w=Math.min(142,Math.max(116,width*.38)),h=40,margin=8;
 const taken:LabelBox[]=[];
 const overlap=(a:LabelBox,b:LabelBox)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
 return points.map(([x,y])=>{
  const candidates:LabelBox[]=[];
  for(const dy of [-50,15,-100,65,-150,115])for(const dx of [14,-w-14,-w/2])candidates.push({x:Math.max(margin,Math.min(width-w-margin,x+dx)),y:Math.max(margin,Math.min(height-h-margin,y+dy)),w,h});
  const cost=(b:LabelBox)=>taken.reduce((n,t)=>n+overlap(b,t)*200,0)+points.reduce((n,p)=>n+overlap(b,{x:p[0]-8,y:p[1]-8,w:16,h:16})*100,0)+Math.hypot(b.x+w/2-x,b.y+h/2-y);
  const best=candidates.reduce((a,b)=>cost(b)<cost(a)?b:a);taken.push(best);return best;
 });
}
