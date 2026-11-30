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
