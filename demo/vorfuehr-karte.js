/* Vorführ-App: nachgestellte Stadtkarte, Routendienst und GPS, damit die Navigation wie auf einem Navigationsgerät läuft.
 * Kein Netz, keine echten Straßenverläufe, kein echter Standort. Wird von build.mjs --vorfuehren vor der App geladen. */
(function(){
var DLAT=0.0018,DLNG=0.0028; // Abstand der gezeichneten Straßen, rund 200 m
var QUER=['Rheinstraße','Landgraf-Georg-Straße','Bismarckstraße','Pallaswiesenstraße','Hügelstraße','Heinrichstraße','Donnersbergring','Rüdesheimer Straße','Moosbergstraße','Bessunger Straße'];
var LAENGS=['Heidelberger Straße','Karlstraße','Wilhelminenstraße','Neckarstraße','Kasinostraße','Nieder-Ramstädter Straße','Goebelstraße','Frankfurter Straße','Klappacher Straße','Saalbaustraße'];
function name(list,i){return list[((i%list.length)+list.length)%list.length];}
function m(a,b){var k=Math.cos(a[0]*Math.PI/180)*111320;return Math.hypot((b[1]-a[1])*k,(b[0]-a[0])*110540);}
function snap(p){return [Math.round(p[0]/DLAT),Math.round(p[1]/DLNG)];} // Kreuzung als [Reihe, Spalte]
function ll(n){return [n[0]*DLAT,n[1]*DLNG];}

/* ---------- Kartenbild ---------- */
var cache={};
window.__BM_TILE=function(z,x,y,heading){
  var turn=Math.round((((heading||0)%360)+360)%360/90)%4*90; // bei gedrehter Karte stehen Straßennamen nie auf dem Kopf
  function flip(angle){var a=(((angle-turn)%360)+360)%360;return a>90&&a<=270?angle+180:angle;}
  var key=z+'/'+x+'/'+y+'/'+turn;if(cache[key])return cache[key];
  var size=256*Math.pow(2,z);
  function px(lng){return (lng+180)/360*size-x*256;}
  function py(lat){var r=lat*Math.PI/180;return (1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*size-y*256;}
  function lng(wx){return wx/size*360-180;}
  function lat(wy){return Math.atan(Math.sinh(Math.PI*(1-2*wy/size)))*180/Math.PI;}
  var west=lng(x*256),east=lng((x+1)*256),north=lat(y*256),south=lat((y+1)*256);
  var i0=Math.floor(south/DLAT)-1,i1=Math.ceil(north/DLAT)+1,j0=Math.floor(west/DLNG)-1,j1=Math.ceil(east/DLNG)+1;
  var wide=Math.max(3,Math.min(18,Math.pow(2,z-16)*13)),s='<rect width="256" height="256" fill="#E9EDF3"/>',i,j;
  if(i1-i0<40){
    for(i=i0;i<i1;i++)for(j=j0;j<j1;j++){
      var h=Math.abs((i*73+j*151)%17),l=px(j*DLNG)+wide,t=py((i+1)*DLAT)+wide,w=px((j+1)*DLNG)-px(j*DLNG)-2*wide,ht=py(i*DLAT)-py((i+1)*DLAT)-2*wide;
      if(w<=0||ht<=0)continue;
      if(h===0||h===7)s+='<rect x="'+l+'" y="'+t+'" width="'+w+'" height="'+ht+'" rx="6" fill="#CDE8C9"/>';
      else{s+='<rect x="'+l+'" y="'+t+'" width="'+(w*0.46)+'" height="'+(ht*0.44)+'" rx="2" fill="#DBE1EB"/><rect x="'+(l+w*0.54)+'" y="'+t+'" width="'+(w*0.46)+'" height="'+(ht*(h%2?0.7:0.44))+'" rx="2" fill="#DBE1EB"/><rect x="'+l+'" y="'+(t+ht*0.56)+'" width="'+(w*(h%3?0.46:0.8))+'" height="'+(ht*0.44)+'" rx="2" fill="#DBE1EB"/>';}
    }
  }
  var casing='',road='',label='';
  function line(x1,y1,x2,y2,main){casing+='<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="'+(main?'#E4B94E':'#C6CEDB')+'" stroke-width="'+(wide*(main?1.5:1)+2.5)+'"/>';road+='<path d="M'+x1+' '+y1+'L'+x2+' '+y2+'" stroke="'+(main?'#FFE08A':'#FFFFFF')+'" stroke-width="'+(wide*(main?1.5:1))+'"/>';}
  if(i1-i0<40){
    for(i=i0;i<=i1;i++){var yy=py(i*DLAT);line(-10,yy,266,yy,i%4===0);
      if(z>=16)for(j=j0;j<j1;j++)if((i+j)%2===0){var cx=px((j+0.5)*DLNG);label+='<text x="'+cx+'" y="'+(yy+4)+'" transform="rotate('+flip(0)+' '+cx+' '+yy+')">'+name(QUER,i)+'</text>';}}
    for(j=j0;j<=j1;j++){var xx=px(j*DLNG);line(xx,-10,xx,266,j%4===0);
      if(z>=16)for(i=i0;i<i1;i++)if((i+j)%2!==0){var cy=py((i+0.5)*DLAT);label+='<text x="'+xx+'" y="'+(cy+4)+'" transform="rotate('+flip(-90)+' '+xx+' '+cy+')">'+name(LAENGS,j)+'</text>';}}
  }
  var svg='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">'+s+'<g fill="none">'+casing+road+'</g><g font-family="Arial,sans-serif" font-size="11" fill="#586074" text-anchor="middle">'+label+'</g></svg>';
  return (cache[key]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
};

/* ---------- Adressen und Routen (statt OpenRouteService) ---------- */
var PLACES={'Heidelberger Straße 12':[49.8612,8.6520],'Rheinstraße 5':[49.8720,8.6492],'Frankfurter Straße 40':[49.8812,8.6520],'Nieder-Ramstädter Straße 10':[49.8702,8.6604]};
var START=[49.8666,8.6408];
function path(from,to){
  var a=snap(from),b=snap(to),mid=a[0]+Math.round((b[0]-a[0])/2);
  if(mid===a[0])mid=a[0]+(b[0]>=a[0]?1:-1);
  var nodes=[a,[mid,a[1]],[mid,b[1]],b];
  if(a[1]===b[1])nodes=[a,[a[0],a[1]+2],[b[0],a[1]+2],b];
  var pts=[nodes[0]];
  for(var i=1;i<nodes.length;i++){var p=pts[pts.length-1];if(nodes[i][0]!==p[0]||nodes[i][1]!==p[1])pts.push(nodes[i]);}
  return pts;
}
function street(p,q){return p[0]===q[0]?name(QUER,p[0]):name(LAENGS,p[1]);}
function dir(p,q){return p[0]===q[0]?(q[1]>p[1]?90:270):(q[0]>p[0]?0:180);}
function route(coords){
  var nodes=path([coords[0][1],coords[0][0]],[coords[1][1],coords[1][0]]),line=nodes.map(ll),steps=[],dist=0,i;
  for(i=0;i+1<nodes.length;i++){
    dist+=m(line[i],line[i+1]);
    var type=11;if(i){var turn=(dir(nodes[i],nodes[i+1])-dir(nodes[i-1],nodes[i])+360)%360;type=turn===90?1:turn===270?0:turn===180?9:6;}
    steps.push({type:type,name:street(nodes[i],nodes[i+1]),way_points:[i,i+1]});
  }
  steps.push({type:10,name:'-',way_points:[line.length-1,line.length-1]});
  window.__bmLine=line;
  return {features:[{properties:{summary:{distance:dist,duration:dist/8},segments:[{steps:steps}]},geometry:{coordinates:line.map(function(p){return [p[1],p[0]];})}}]};
}
var realFetch=window.fetch;
window.fetch=function(url,init){
  var u=String(url&&url.url||url);
  if(u.indexOf('/openrouteservice/')<0&&u.indexOf('/pelias/')<0)return realFetch.apply(this,arguments);
  var body;
  if(u.indexOf('/pelias/')>=0){var street1=new URL(u).searchParams.get('address'),p=PLACES[street1];var c=p&&ll(snap(p));body={features:c?[{properties:{layer:'address'},geometry:{coordinates:[c[1],c[0]]}}]:[]};}
  else body=route(JSON.parse(init.body).coordinates);
  return Promise.resolve(new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}}));
};

/* ---------- GPS: das Fahrzeug fährt die zuletzt berechnete Route ab ---------- */
var SPEED=14,timers={},nextId=0;
function here(){if(!window.__bmPos)window.__bmPos=ll(snap(START));return window.__bmPos;}
function fix(heading){var p=here();return {coords:{latitude:p[0],longitude:p[1],heading:heading,accuracy:5,altitude:null,altitudeAccuracy:null,speed:SPEED},timestamp:Date.now()};}
function drive(){
  var line=window.__bmLine,p=here();if(!line)return null;
  if(line!==window.__bmDriving){if(m(p,line[0])>300)return null;window.__bmDriving=line;window.__bmSeg=0;window.__bmPos=p=line[0];}
  var left=SPEED,i=window.__bmSeg,heading=null;
  while(i+1<line.length){
    var q=line[i+1],d=m(p,q);
    heading=(Math.atan2((q[1]-p[1])*Math.cos(p[0]*Math.PI/180),q[0]-p[0])*180/Math.PI+360)%360;
    if(d>left){p=[p[0]+(q[0]-p[0])*left/d,p[1]+(q[1]-p[1])*left/d];break;}
    left-=d;p=q;i++;
  }
  window.__bmPos=p;window.__bmSeg=i;return i+1<line.length?heading:null;
}
var geo={
  getCurrentPosition:function(ok){setTimeout(function(){ok(fix(null));},50);},
  watchPosition:function(ok){var id=++nextId;setTimeout(function(){ok(fix(null));},300);timers[id]=setInterval(function(){ok(fix(drive()));},1000);return id;},
  clearWatch:function(id){clearInterval(timers[id]);delete timers[id];}
};
try{Object.defineProperty(navigator,'geolocation',{value:geo,configurable:true});}catch(e){}
try{var perms=navigator.permissions,realQuery=perms&&perms.query.bind(perms);
  Object.defineProperty(navigator,'permissions',{configurable:true,value:{query:function(d){return d&&d.name==='geolocation'?Promise.resolve({state:'granted',addEventListener:function(){},removeEventListener:function(){}}):realQuery?realQuery(d):Promise.reject(new Error('unsupported'));}}});}catch(e){}
})();
