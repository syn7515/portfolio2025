// Home only. All dimensions in cm. The camera tour plays once on load, like a film, then keeps drifting slowly around the last view.
(()=>{
const root=document.documentElement;
const hero=document.querySelector('.hero.kitchen');
const stage=hero.querySelector('.kitchen-stage');
const canvas=stage.querySelector('canvas');
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});
if(!gl){hero.classList.add('still');return} // Theme-specific stills are already in the markup.
const {PI,sin,cos,sqrt,atan2,abs,max,min,hypot}=Math,T=PI*2,clamp=(x,a,b)=>min(b,max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
// vec3 fast paths: the geometry build calls these a few million times, and .map + spread allocated closures on each
// (build 101 ms -> see CLAUDE.md); other lengths (camera keys) keep the generic form
const sub=(a,b)=>a.length===3?[a[0]-b[0],a[1]-b[1],a[2]-b[2]]:a.map((x,i)=>x-b[i]),add=(a,b)=>a.length===3?[a[0]+b[0],a[1]+b[1],a[2]+b[2]]:a.map((x,i)=>x+b[i]),mul=(a,s)=>a.length===3?[a[0]*s,a[1]*s,a[2]*s]:a.map(x=>x*s),norm=a=>{if(a.length!==3)return mul(a,1/(hypot(...a)||1));let l=1/(sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2])||1);return [a[0]*l,a[1]*l,a[2]*l]},cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const interp=(a,b,t)=>add(a,mul(sub(b,a),t)),O=[0,0,0];
let tone=1;
function withTone(k,f){let t=tone;tone=k;f();tone=t}
function mark(f){withTone(1.32,f)}
let storage=new Float32Array(4600000),count=0; // the kitchen is 4.38M floats: at 4M the buffer doubled once (32 MB alloc + 16 MB copy)
function put(p,n){
 if(count+7>storage.length){let a=new Float32Array(storage.length*2);a.set(storage);storage=a}
 storage[count++]=p[0];storage[count++]=p[1];storage[count++]=p[2];storage[count++]=n[0];storage[count++]=n[1];storage[count++]=n[2];storage[count++]=tone
}
function tri(a,b,c,na,nb,nc){if(!na)na=nb=nc=norm(cross(sub(b,a),sub(c,a)));put(a,na);put(b,nb);put(c,nc)}
function quad(a,b,c,d){tri(a,b,c);tri(a,c,d)}
function bridge(a,b){for(let i=0;i<a.length;i++){let j=(i+1)%a.length;quad(a[i],a[j],b[j],b[i])}}
function rect(x,y,z,w,d){return [[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]]}
// Six rounded patches per case, varying normals along the fillet.
function box(x,y,z,w,h,d,k=1,r=0){
 const c=[x,y+h/2,z],e=[w/2,h/2,d/2];r=min(r||max(.18,min(1.35,Math.max(w,d,h)*.013)),min(...e)*.82);
 const inner=e.map(a=>a-r),a=[0,0,0];let l=r>.74?6:4;
 for(let dim=0;dim<3;dim++){
 let u=(dim+1)%3,v=(dim+2)%3;
 const pos=(axis,i)=>l===4?[-e[axis],-inner[axis],inner[axis],e[axis]][i]:[-e[axis],-inner[axis]-r*.5,-inner[axis],inner[axis],inner[axis]+r*.5,e[axis]][i];
 for(let sign of [-1,1]){
 a[dim]=sign*e[dim];let pp=[],nn=[];
 for(let i=0;i<l;i++)for(let j=0;j<l;j++){
 a[u]=pos(u,i);a[v]=pos(v,j);
 let core=a.map((q,k)=>clamp(q,-inner[k],inner[k])),n=norm(sub(a,core));
 nn.push(n);pp.push(add(c,add(core,mul(n,r))))
 }
 for(let i=1;i<l;i++)for(let j=1;j<l;j++){
 let a=i*l+j,b=a-1,c=a-1-l,d=a-l;
 tri(pp[a],pp[b],pp[c],nn[a],nn[b],nn[c]);tri(pp[a],pp[c],pp[d],nn[a],nn[c],nn[d])
 }
 }}
}
function lathe(x,y,z,path,axis=0,L=32,soft=false){
 let p=[x,y,z],h=axis===0?[0,1,0]:axis===1?[0,0,1]:[1,0,0],u=axis===2?[0,1,0]:[1,0,0],v=cross(h,u);
 let rings=[],dirs=[];
 for(let j=0;j<L;j++)dirs.push(add(mul(u,cos(T*j/L)),mul(v,sin(T*j/L))));
 for(let [r,k] of path)rings.push(dirs.map(d=>add(p,add(mul(d,r),mul(h,k)))));
 let ns=[];
 for(let i=1;i<path.length;i++){
 let [dr,dy]=sub(path[i],path[i-1]);ns.push(dirs.map(d=>norm(sub(mul(d,dy),mul(h,dr)))))
 }
 for(let i=1;i<path.length;i++){
 let a=rings[i-1],b=rings[i],n=ns[i-1],q=n,w=n;
 if(soft&&i>=2)q=n.map((d,j)=>norm(add(d,ns[i-2][j])));
 if(soft&&i<ns.length)w=n.map((d,j)=>norm(add(d,ns[i][j])));
 for(let j=0;j<L;j++){let k=(j+1)%L;tri(a[j],b[j],b[k],q[j],w[j],w[k]);tri(b[k],a[k],a[j],w[k],q[k],q[j])}
 }
}
function tube(x,y,z,r,h,axis=0,r2=r,k=1){
 let f=min(r*.14,h*.19,.6);
 lathe(x,y,z,[[0,0],[r-f,0],[r,f],[r2,h-f],[r2-f,h],[0,h]],axis,r>6?48:r>2?24:12)
}
function line(a,b,k=1){
 let h=norm(sub(b,a));if(!hypot(...h))return;
 let u=norm(cross(h,abs(h[0])<.85?[1,0,0]:[0,1,0])),v=cross(h,u),r=.35*k;
 for(let i=0;i<8;i++){
 let d=j=>add(mul(u,cos(j*PI/4)),mul(v,sin(j*PI/4))),m=d(i),n=d(i+1);
 let A=add(a,mul(m,r)),B=add(b,mul(m,r)),C=add(b,mul(n,r)),D=add(a,mul(n,r));
 tri(A,B,C,m,m,n);tri(C,D,A,n,n,m)
 }}
function loop(arr,k=1){for(let i=0;i<arr.length;i++)line(arr[i],arr[(i+1)%arr.length],k)}
function circle(x,y,z,r,axis=0,n=24){return Array.from({length:n},(_,i)=>[x+cos(T*i/n)*r,y,z+sin(T*i/n)*r])}
function hotelPan(x,y,z,w,d){
 let a=rect(x,y,z,w-3,d-3),b=rect(x,y+9,z,w,d);
 bridge(a,b);quad(...a);
 for(let m of [-1,1]){box(x,y+8.6,z+m*d/2,w+2,.92,1.75);box(x+m*w/2,y+8.6,z,1.75,.92,d)}
}
function bowl(x,y,z,r){
 let a=[[0,0],[.31,0],[.34,.04],[.38,.1],[.54,.15],[.74,.28],[.91,.5],[.98,.68],[1,.75],[1.01,.77],[.99,.8],[.96,.79],[.94,.71],[.87,.51],[.71,.31],[.52,.19],[.31,.12],[0,.12]];
 lathe(x,y,z,a.map(([i,j])=>[r*i,r*j]),0,48,true)
}
function plates(x,y,z,n=5,r=12){
 for(let i=0;i<n;i++)lathe(x,y+i*1.7,z,[[0,0],[.55*r,0],[.63*r,.6],[.96*r,1.7],[r,2.2],[r,2.55],[.95*r,2.72],[.68*r,1.56],[.54*r,1.4],[0,1.4]],0,36,true)
}
function kettle(x,y,z,r,h){
 lathe(x,y,z,[[0,0],[r-2,0],[r-.5,.7],[r,2],[r,h-.7],[r+1,h],[r+1,h+.86],[r,h+1],[0,h+1]],0,50);
 lathe(x,y+h+.92,z,[[0,0],[r-.3,0],[r-.45,.7],[r*.86,1.6],[r*.54,2.9],[r*.3,3.2],[0,3.2]],0,50,true);
 for(let s of [-1,1]){
 box(x+4*s,y+h+4,z,1.5,2.5,2.5);box(x+(r+5)*s,y+h-6,z,2,2,11);
 for(let b of [-1,1])box(x+(r+2.5)*s,y+h-6,z+4.5*b,6,1.7,1.75)}
 withTone(1.35,()=>box(x,y+h+6,z,10,2,3))
}
function jar(x,y,z,r,h){lathe(x,y,z,[[0,0],[r-.8,0],[r,.65],[r,h-1.5],[r-.4,h-1],[r-.6,h],[r+.25,h],[r+.25,h+1.4],[r-.1,h+1.7],[r*.35,h+1.7],[.62,h+6.5],[0,h+6.5]],0,28)}
function produce(x,y,z,r){
 let a=[];for(let i=0;i<=24;i++){let u=i*PI/24;a.push([sin(u)*r,(1-cos(u))*.81*r-1.45*Math.exp(-((24-i)**2)*.22)])}
 const start=count;lathe(x,y,z,a,0,42,true);
 for(let i=start;i<count;i+=7){
 let A=storage[i]-x,B=storage[i+2]-z,theta=atan2(A,B),f=.033*sin(6*theta+x)+.017*cos(3*theta);
 storage[i]+=A*f;storage[i+2]+=B*f;
 storage[i+3]+=sin(6*theta+x)*.09;storage[i+5]+=cos(6*theta+x)*.09;
 }
 withTone(1.65,()=>{for(let i=0;i<6;i++){let a=T*i/6+x;let center=[x,y+1.53*r,z],tip=[x+cos(a)*r*.6,y+r*1.53,z+sin(a)*r*.6],side=[x+cos(a-.4)*r*.32,y+1.62*r,z+sin(a-.4)*r*.32],back=[x+cos(a+.4)*r*.32,y+1.62*r,z+sin(a+.4)*r*.32];
 quad(center,side,tip,back);line(center,tip,.55)}
 line([x,y+1.41*r,z],[x-1,y+1.85*r,z+.3],1.7)})
}
function feet(x,z,w,d,h=13,r=3){
 for(let i of [-1,1])for(let j of [-1,1]){let a=x+i*(w/2-6),b=z+j*(d/2-6);tube(a,2,b,r,h-2);tube(a,0,b,r*1.1,2)}
}
function handle(x,y,z,w=30){for(let j of [-1,1])box(x+(w/2-1)*j,y,z,2,2.2,5);box(x,y,z+3,w,2.4,2.1)}
function drawer(x,y,z,w,h){box(x,y,z,w,h,3);box(x,y+h-6,z+1.6,w-6,4,1.5,.7);handle(x,y+h-4,z+4,min(w*.45,30))}
function cabinet(x,z,w,d=84,n=2){
 feet(x,z,w,d);box(x,13,z,w-1,73,d-4);box(x,86,z,w,4,d);
 for(let j=0;j<n;j++){let a=x-w/2+w/n*(j+.5);box(a,15,z+d/2,w/n-1.6,69,4);handle(a,76,z+d/2+4)}
}
function knob(x,y,z){tube(x,y,z,3.2,3.5,1);line([x,y,z+3.6],[x+1,y+2.6,z+3.6],.9)}
function shelf(x,y,z,w,d,n=2,h=62){
 for(let i of [-1,1])for(let j of [-1,1])tube(x+i*(w/2-3),y,z+j*(d/2-3),1.6,h+2)
 for(let i=1;i<=n;i++)box(x,y+h*i/n-3,z,w,3,d)
}
box(46,89,-216,483,23,3);
box(-307,89,38,3,23,356);
// Two-door reach-in refrigerator, vented compressor housing.
feet(-248,-173,122,87,12);box(-248,12,-174,122,195,85);
for(let x of [-278,-218]){
 for(let [y,h] of [[14,75],[90,91]]){box(x,y,-128,58.7,h,7);box(x+(x===-278?23:-23),y+9,-123,2.8,h-18,3.2);box(x,y+h-4,-124,50,.9,1,.58)}
}
box(-248,183,-129,121,23,6);
for(let j=0;j<7;j++)box(-257,186+2.6*j,-125,91,1,1,.62)
mark(()=>box(-199,189,-125,13,9,1));
box(-248,207,-177,116,2,72);
for(let i=0;i<6;i++)line([-290,209,-205+i*9],[-207,209,-205+i*9],.52);
// Double convection oven
feet(-134,-174,94,84,19);
box(-134,19,-174,96,151,85);box(-134,170,-174,98,3,85)
for(let y of [22,96]){
 box(-142,y,-128,75,70,6);box(-142,y+9,-124,61,51,2,.96);withTone(1.3,()=>box(-142,y+12,-122.9,56,45,.65,.7));
 for(let j=0;j<5;j++)line([-169,y+15+8*j,-122.25],[-116,y+15+8*j,-122.25],.47);
 box(-110,y+8,-119,3,53,7);
 mark(()=>box(-95,y+40,-130,11,24,4));
 for(let j=0;j<3;j++)knob(-95,y+9+10*j,-130);
}
for(let i=0;i<3;i++)hotelPan(-143,173+i*3,-172,60,37);
// Cooking line and stock pots
for(let x of [-16,119]){
 cabinet(x,-174,133,84,2);
 box(x,73,-129,133,14,7);for(let i=-2;i<3;i++)knob(x+i*23,80,-125);
}
for(let x of [-56,-16,24])for(let z of [-192,-155]){
 box(x,90,z,35,33*.05,32);
 tube(x,92,z,12,1);loop(circle(x,93.2,z,8),.76);
}
kettle(-54,93,-189,16,30);kettle(-15,93,-155,15,17);
lathe(22,93,-190,[[0,0],[12,0],[15,6],[14,6],[11,1],[0,1]],0,42);box(25,97,-163,3,2,27);
box(119,90,-174,129,4,77);box(119,94,-208,129,12,3);
for(let i=0;i<24;i++)box(63+i*4.8,94,-172,1.2,.64,66);
for(let i of [56,182])box(i,94,-174,3,10,76)
mark(()=>{for(let x of [90,119,148])for(let z of [-188,-155])tube(x,94.4,z,9,2.5)},.85)
cabinet(236,-174,98,84);for(let i=0;i<3;i++)drawer(236,15+23*i,-129,96,21);
for(let i=0;i<3;i++)hotelPan(205+i*30,90,-182,26,40);
for(let i=0;i<5;i++)jar(202+i*12,90,-146,4,15+(i%2)*5);
// Extractor canopy with folded skirt and paired duct risers
box(50,185,-165,277,7,114);
let bot=rect(50,192,-165,275,113),topRect=rect(50,224,-183,240,73);
bridge(bot,topRect);quad(...topRect);loop(topRect);loop(bot);
for(let i=1;i<=4;i++)line(interp(bot[3],bot[2],i/5),interp(topRect[3],topRect[2],i/5),.72);
for(let x of [-16,115]){
 box(x,224,-181,57,4,52);box(x,228,-181,50,31,44);box(x,250,-181,51,3,45,.74);box(x,259,-181,53,2,48);
 for(let j=0;j<7;j++)line([x-21+j*7,261,-199],[x-21+j*7,261,-163],.62)
}
for(let x=-69;x<185;x+=29)box(x,183,-116,14,2,3,.66)
// Side line with inset sink, pre-rinse tap, draining board, pass shelves.
feet(-269,48,80,327,13);box(-269,13,48,76,54,324);box(-269,67,-40,76,19,148);box(-269,67,162,76,19,96);box(-236,67,74,10,19,80);box(-230,82,48,3,4,324);box(-269,67,74,58,1,74);box(-296,68,74,2,21,74);box(-241,68,74,2,21,74);box(-269,68,37,56,21,2);box(-269,68,110,56,21,2);
for(let i=0;i<5;i++){
 let z=-80+i*64;box(-228,16,z,5,67,62);box(-224,73,z,4,2,27)
}
box(-269,86,-40,84,4,152);box(-269,86,163,84,4,100);
box(-303,86,74,16,4,77);box(-234,86,74,14,4,77);
loop(rect(-268,91,74,55,74));loop(rect(-268,91,74,51,70),.76);
tube(-300,90,69,3,9);tube(-300,99,69,1.8,33);
for(let j=0;j<14;j++)loop(circle(-300,108+j*1.66,69,2.5,0,12),.6);
for(let j=0;j<30;j++){
 let pos=i=>[-288-12*cos(i*PI/30),132+12*sin(i*PI/30),69];
 line(pos(j),pos(j+1),4.9)}
tube(-276,117,69,2.3,15);tube(-276,116,69,3,4);
for(let j=0;j<14;j++)line([-291,90.3,119+j*3],[-240,90.3,119+j*3],.65);
bowl(-269,90,187,17);bowl(-247,90,163,12);
shelf(-291,90,-42,33,144,2,78);
for(let z of [-88,-53,-18,10]){plates(-291,129,z,5,11);tube(-291,168,z,9,15);tube(-291,183,z,9.6,2)}
for(let z of [-84,-39,6])hotelPan(-250,90,z,33,39);
// Central stainless prep island. Slatted shelf, nested hotel pans, tools and produce.
feet(14,48,267,104,86,2.6);box(14,86,48,271,108*.046,108);box(14,15,48,264,3,101);
for(let x of [-71,1,73]){box(x,18,54,62,25,64);box(x,41,54,64,3,66);box(x,34,86,20,4,2,.62)}
for(let x of [-75,12,100])drawer(x,69,98,86,16);
shelf(13,91,9,260,28,1,52);
for(let j=0;j<8;j++){
 let x=-96+j*31;
 hotelPan(x,91,15,27,25);
 if(j<3)plates(x,143,10,4+j,11);else if(j===3||j===4)bowl(x,143,10,11);else {jar(x-6,143,10,4.5,18);jar(x+6,143,10,4.5,13)}
}
box(-56,91,60,75,42*.05,44);box(42,91,61,75,2.1,44);
mark(()=>{for(let i=0;i<3;i++)for(let j=0;j<2;j++){
 let x=-76+17*i,z=51+j*16; produce(x,93.1,z,7.6)
}});
bowl(109,91,56,21);bowl(39,93,58,15);
lathe(-107,91,66,[[0,0],[5,.1],[6,.9],[6,16.8],[6.4,17],[6.15,17.3],[5.6,17.25],[5.65,1.4],[0,1.4]],0,36);
utensils(-107,93,66);
// Mobile utility trolley
for(let i of [-1,1])for(let j of [-1,1]){tube(246+34*i,6,61+52*j,5,4,1);tube(246+34*i,10,63+52*j,1.75,88)}
for(let h of [13,48,83]){
 box(246,h,63,76,3,112);
 for(let m of [-1,1])box(246+37*m,h+3,63,2,6,112)
}
for(let z of [11,115])tube(212,98,z,1.75,68,2)
for(let x of [230,262])for(let z of [38,83])plates(x,86,z,5,13)
hotelPan(246,51,59,47,71);
// Continuous cove and work wall. Shallow tile relief.
withTone(.33,()=>{
 box(0,-4,200,2200,4,1600);
 box(0,0,-227,2000,680,6);
 box(-319,0,200,6,660,851);
 box(412,0,200,6,660,851);
 box(0,321,200,1200,7,900);
});
withTone(.46,()=>{
 for(let i=-4;i<6;i++){line([i*80,0,-222],[i*80,0,540],.44);line([-316,0,i*80],[410,0,i*80],.44)}
 for(let y=30;y<=300;y+=30){
 line([-316,y,-223.9],[409,y,-223.9],.76);
 line([-315.84,y,-224],[-315.84,y,415],.76)}
 for(let m=0;m<13;m++){line([-315.8,0,-221+m*51],[-315.8,300,-221+m*51],.76);line([-315+m*60,0,-223.82],[-315+m*60,301,-223.82],.76)}
});
// supply and return duct openings, backsplash rail
for(let x of [-16,115])box(x,260,-181,50,62,44);
for(let x of [-201,221]){box(x,312,-34,12,8,280);withTone(.18,()=>box(x,310,-34,11,2,278))}
// pass on right hand wall
for(let y of [147,201]){
 box(288,y,-204,189,3.2,38);box(288,y+3,-222,189,5,3);
 for(let x of [211,358]){box(x,y-18,-220,3,18,3);line([x,y-18,-218],[x,y-1,-193],4)}
}
for(let x of [215,249,283,317,351]){
 plates(x,204.2,-202,5,13);
 if(x===215||x===249)bowl(x,150.2,-202,12);else {tube(x,150.2,-202,11,20);tube(x,170.2,-202,11.3,1.4)}
}
// hanging utensils between range and extraction filters
tube(74,170,-205,1.05,98,2);
for(let i=0;i<5;i++){
 let x=85+i*19, y=134+(i%2)*4;
 tube(x,146,-202,1.1,25);tube(x,169,-205,.85,4,1);
 if(i<3){box(x,y,-202,8,13,.9);for(let j=-1;j<=1;j++)withTone(1.27,()=>box(x+2*j,y+3,-201.54,.62,7,.23))}
 else tube(x,y+6,-202,5.5,3.8,1,4.6)
}
for(let m=-1;m<=1;m++){let x=-6+m*51;box(x,184,-153,44,2,43);for(let j=-4;j<=4;j++)box(x+j*4.5,183,-153,2.6,1,40)}
// stainless detailing
for(let x of [-16,119])for(let m=-2;m<=2;m++){withTone(1.6,()=>box(x+m*23,81,-121.5,.53,1.9,.48))}
for(let j=0;j<8;j++){let x=-96+j*31;withTone(1.05,()=>box(x,93,15,23,2.4,20))}
// back and side work shelf accessories
for(let x of [-156,-94]){box(x,178,-220,3,24,2);line([x,178,-220],[x,201,-183],4)}
box(-126,202,-199,89,2.6,44);
for(let x of [-154,-126,-98]){bowl(x,204.6,-198,12)}
// last bank of service cupboards
cabinet(345,-174,112,84);
for(let j=0;j<3;j++)drawer(345,15+j*23,-129,106,21);
for(let m=0;m<2;m++){tube(322+m*37,90,-181,14,23);tube(322+m*37,113,-181,14.3,1.5)}
// Suspended ladle bellies and folded handles
for(let j=0;j<2;j++){let x=142+j*19;lathe(x,144-j*4,-198,[[0,0],[4,1.4],[5.4,3.8],[5.6,4.3],[5.1,4.5],[3.8,2.3],[0,1.1]],1,28,true)}

// Build at the origin standing on +Y, then turn about its own axis (yaw), lean by tau toward azimuth phi, and move to base.
function placed(f,base,phi,tau,yaw){
 const s=count;f();
 const k=[sin(phi),0,-cos(phi)],c=cos(tau),sn=sin(tau),cy=cos(yaw),sy=sin(yaw);
 const rot=v=>{v=[v[0]*cy+v[2]*sy,v[1],-v[0]*sy+v[2]*cy];let kv=cross(k,v),d=k[0]*v[0]+k[2]*v[2];return v.map((x,i)=>x*c+kv[i]*sn+k[i]*d*(1-c))};
 for(let i=s;i<count;i+=7){
 let p=rot([storage[i],storage[i+1],storage[i+2]]),n=rot([storage[i+3],storage[i+4],storage[i+5]]);
 storage[i]=p[0]+base[0];storage[i+1]=p[1]+base[1];storage[i+2]=p[2]+base[2];storage[i+3]=n[0];storage[i+4]=n[1];storage[i+5]=n[2]
 }}
// Smooth open surface from fn(u,v): u outward, v around.
function surf(fn,nu,nv){
 const e=1e-3,g=(i,j)=>fn(.03+.97*i/nu,(j%nv)/nv);
 const N=(i,j)=>{let u=.03+.97*i/nu,v=(j%nv)/nv;return norm(cross(sub(fn(min(1,u+e),v),fn(u-e,v)),sub(fn(u,v+e),fn(u,v-e))))};
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++)
 {tri(g(i,j),g(i+1,j),g(i+1,j+1),N(i,j),N(i+1,j),N(i+1,j+1));tri(g(i,j),g(i+1,j+1),g(i,j+1),N(i,j),N(i+1,j+1),N(i,j+1))}
}
// Crock of tools: two spoons with shallow bowls, a slotted turner, a balloon whisk, a scraper.
function utensils(x,y,z){
 const L=24,shaft=()=>lathe(0,0,0,[[0,0],[.42,0],[.42,9],[.3,17],[.27,L],[0,L]],0,10,true);
 const spoon=k=>()=>{shaft();surf((u,v)=>{let t=T*v;return [2.3*k*u*cos(t)*(1+.12*sin(t)),L+3.2*k+3.4*k*u*sin(t),-.95*k*(1-u*u)]},7,28)};
 const turner=()=>{shaft();box(0,L-.6,0,6.2,7.8,.3);withTone(.62,()=>{for(let i=-1;i<=1;i++)for(let f of [-1,1])box(i*1.7,L+1.1,f*.14,.55,4.6,.06)})};
 const scraper=()=>{shaft();box(0,L-.8,0,4.4,7.4,.55)};
 const whisk=()=>{
 lathe(0,0,0,[[0,0],[.75,0],[.8,12],[.55,15.4],[.32,16.6],[0,16.6]],0,14,true);
 for(let m=0;m<5;m++){let a=PI*m/5,pt=i=>{let q=T*i/28,w=2.8*sin(q)*Math.pow((1-cos(q))/2,.35);return [w*cos(a),15.8+12*(1-cos(q))/2,w*sin(a)]};
 for(let i=0;i<28;i++)line(pt(i),pt(i+1),.4)}
 };
 placed(spoon(1),[x-1.5,y,z-1],2.6,.2,.25);
 placed(turner,[x+1,y,z-1.5],-.9,.17,-.35);
 placed(whisk,[x,y,z+1.5],1.5,.12,0);
 placed(spoon(.84),[x+1.5,y,z+.5],.4,.2,.9);
 placed(scraper,[x,y,z-.5],4.2,.13,-1.2);
}
function program(v,f){
 const pg=gl.createProgram();
 for(let [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
 const sh=gl.createShader(t);gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));gl.attachShader(pg,sh);gl.deleteShader(sh)
 }
 gl.linkProgram(pg);if(!gl.getProgramParameter(pg,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pg));
 return pg
}
const view=`
uniform vec3 eye,right,up,look;
uniform vec2 focal,dim;
const float near=2.0,far=2400.;
vec3 camera(vec3 p){return vec3(dot(p,right),dot(p,up),dot(p,look));}
`;
const mesh=program(view+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in float shade;

out vec3 N,world;out float gain;
void main(){
 vec3 p=camera(pos-eye);
 N=normal;gain=shade;world=pos;
 gl_Position=vec4(p.xy*focal,((far+near)*p.z-2.*near*far)/(far-near),p.z);
}`,view+`
in vec3 N,world;in float gain;out vec4 result;
uniform float lettering,night,kitchenOpacity,scan,ember;
uniform vec3 baseCol,eTop,eFront,eSide,eFar,eAlpha;uniform vec3 eMix; // ember = the dark red trial (index.html?red): its own page colour and face tints, set from js (TONE)
// entrance: 40 cm measuring grid, on flat axis-aligned faces only (on fillets and turned shapes it broke into squiggles);
// offset so no grid plane lands on a model edge (model sizes are round numbers), hidden lines removed by the depth test
float gridLine(float v){float w=max(fwidth(v),1e-4);float f=abs(fract((v-13.)/40.-.5)-.5)*40.;return (1.-smoothstep(0.,w*1.2,f))*(1.-smoothstep(7.,14.,w));}
vec3 toSRGB(vec3 c){return mix(1.055*pow(max(c,vec3(0.)),vec3(.41666))-.055,c*12.92,lessThanEqual(c,vec3(.0031308)));}
void main(){
 vec3 eyeVec=eye-world;
 vec3 n=normalize(N);
 if(dot(n,eyeVec)<0.)n=-n;
 // story-view.js: light #ff9a80 #ff5544 #d92c36 #ff6a5a; dark (home only, 2026-12-14: dark and muted, one tone per face like light: coral tops, dusty red fronts, wine sides, plum distance) #9c7a6a #6a4f4e #46323a #231a1f
 vec3 top=mix(vec3(1.000000000,0.323143209,0.215860500),vec3(0.577580440,0.230740049,0.230740049),night);
vec3 front=mix(vec3(1.000000000,0.090841711,0.057805430),vec3(0.502886458,0.149959790,0.201556254),night);
vec3 side=mix(vec3(0.693871761,0.025186860,0.036889450),vec3(0.351532600,0.127437680,0.215860500),night);
vec3 farCol=mix(vec3(1.000000000,0.144128471,0.102241733),vec3(0.090841711,0.052860647,0.068478170),night);
vec3 alpha=mix(vec3(0.360000000,0.200000000,0.300000000),vec3(0.300000000,0.250000000,0.270000000),night);
 if(ember>.5){top=eTop;front=eFront;side=eSide;farCol=eFar;alpha=eAlpha;}
 float u=max(n.y,0.),fr=max(n.z,0.);
 vec3 weights=vec3(u,fr,max(0.,1.-u-fr))/max(1.,u+fr);
 vec3 col=mat3(top,front,side)*weights;
 float a=dot(alpha,weights);
 float d=smoothstep(330.,480.,length(eyeVec)*mix(1.,.74,night));
 if(lettering>.5)d=smoothstep(400.,890.,length(eyeVec));
 float lo=1.-smoothstep(0.,60.,world.y);
 col=mix(col,farCol,clamp(d*.85+lo*.45*(1.-u),0.,1.));
 a*=mix(1.,.5,d);
 a+=.08*pow(max(0.,1.-abs(dot(n,normalize(eyeVec)))),3.);
 float room=1.-step(.5,gain);
 a*=kitchenOpacity*mix(mix(1.,.95,night),mix(.4,.5,night),room)*mix(1.,mix(eMix.x,eMix.y,room),ember); // dark: thin tints over the page colour, as in light (was 2.6/1.35 = near-opaque faces; bright saturated tints at this alpha turned neon, so the tints are dusty)
 // Entrance scan (2026-12-14): a front sweeps away from the camera into the room. Ahead of it a surface is only its
 // measuring grid; the front itself is a thin bright band; behind it the surface is the finished material.
 if(scan<1.){
  float dist=length(eyeVec),F=30.+980.*scan;
  float ahead=smoothstep(F-70.,F,dist);
  vec3 an=abs(n);
  float flat_=smoothstep(.985,.999,max(an.x,max(an.y,an.z)));
  float g=max(max(gridLine(world.x)*(1.-an.x),gridLine(world.y)*(1.-an.y)),gridLine(world.z)*(1.-an.z))*flat_;
  float band=exp(-pow((dist-F)/10.,2.))*(1.-smoothstep(.9,1.,scan));
  // ahead of the front: grid lines on the big planes, everything else a faint ghost with a soft outline
  float ghost=mix(.05,.02,room)+.16*pow(max(0.,1.-abs(dot(n,normalize(eyeVec)))),2.5)*(1.-room);
  float wire=max(g*mix(.3,.24,room),ghost)*smoothstep(0.,.12,scan);
  col=mix(col,front,max(ahead,band));
  a=mix(a,wire,ahead)+band*.42;
 }
 if(lettering>.5){
  float value=dot(weights,vec3(.94,.54,.29))*(1.-.62*d)*(1.-.35*lo);
  result=vec4(vec3(value*a),1.);return;
 }
 vec3 pm=col*a;
 vec3 lin=pow(pow(col,vec3(1./2.2))*a,vec3(2.2));
 vec3 rgb=mix(pm,lin,mix(.8,.45,night))*mix(1.,.68,night)*mix(1.,eMix.z,ember);
 // Neutral output transform in the range occupied by this material.
 float x=min(rgb.r,min(rgb.g,rgb.b));
 rgb-=x<.08?x-6.25*x*x:.04;
 vec3 base=mix(vec3(1.),mix(vec3(9.,9.,11.)/255.,baseCol,ember),night);
 // dark red trial: the faces are plain steps of the page colour (set in js), laid straight over it; none of the light-page colour handling above applies
 if(ember>.5){result=vec4(mix(base,toSRGB(col),clamp(a,0.,1.)),1.);return;}
 result=vec4(min(toSRGB(rgb),vec3(a))+base*(1.-a),1.);
}`);
const vao=gl.createVertexArray();gl.bindVertexArray(vao);
const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,storage.subarray(0,count),gl.STATIC_DRAW);storage=null;
[0,1,2].forEach(i=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,28,i*12)});
// Resolve the moving scene into a screen-aligned grid of monospace glyphs.
// A small depth-tested target keeps geometry sampling independent of pixel ratio.
// Cell width in CSS px = page width / per, within min-max (height 1.52x). 2026-12-28: smaller, so more of the kitchen's detail reads (was 205, 4.5, 8).
const CELL=window.__cell={per:300,min:3.4,max:5.6};
function asciiPass(){
 const glyphs=' .:-=+ox%#@',tile=32;
 const atlas=document.createElement('canvas');
 atlas.width=glyphs.length*tile;atlas.height=tile;
 const ctx=atlas.getContext('2d');
 ctx.fillStyle='white';ctx.font='bold 29px monospace';ctx.textAlign='center';
 [...glyphs].forEach((c,i)=>ctx.fillText(c,(i+.5)*tile,25));
 function texture(){
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
  return tex
 }
 const font=texture();
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); // the small glyphs are drawn from a shrunk copy, not skipped texels
 const scene=texture(),fb=gl.createFramebuffer(),depth=gl.createRenderbuffer();
 const pass=program(`
 out vec2 uv;
 void main(){
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(uv*2.-1.,0.,1.);
 }`,`
 in vec2 uv;
 uniform sampler2D scene,font;
 uniform vec2 cells;
 uniform float lod;
 uniform vec3 paper;
 uniform vec4 lensU; // xy = cursor (uv), z = strength 0-1, w = width/height
 out vec4 result;
 void main(){
  vec2 p=uv*cells,center=(floor(p)+.5)/cells;
  vec2 r=.24/cells;
  vec4 v=vec4(texture(scene,center+r).r,texture(scene,center-r).r,
              texture(scene,center+vec2(r.x,-r.y)).r,texture(scene,center+vec2(-r.x,r.y)).r);
  float edge=max(max(v.x,v.y),max(v.z,v.w))-min(min(v.x,v.y),min(v.z,v.w));
  float light=min(1.,dot(v,vec4(.25))+.38*edge);
  /* scan lens (2026-12-17): around the cursor the picture reads one or two glyphs denser, like a scanner held over the room. Per cell, so the glyph grid stays */
  float ld=length((center-lensU.xy)*vec2(lensU.w,1.)),lens=lensU.z*(1.-smoothstep(.03,.24,ld));
  light=min(1.,light*(1.+.1*lens)+.012*lens); /* 2026-12-17 "밝아지는 양 너무 많아": was *(1+.55)+.07, tone *1.35, fade pulled to 1 */
  float id=floor(light*10.+.5);
  vec2 local=(fract(p)-.5)*vec2(.64,-1.)+.5;
  float ink=textureLod(font,vec2((id+local.x)/11.,local.y),lod).a;
  float mobile=1.-smoothstep(1.,1.7,cells.x/cells.y);
  float fade=mix(.16,1.,smoothstep(.12+.15*mobile,.34+.12*mobile,uv.y));
  fade*=1.-.76*smoothstep(.82,1.,uv.y);
  fade=mix(fade,1.,.22*lens);
  float tone=(light*.08+ink*(.14+.43*light))*(1.+.05*lens);
  result=vec4(mix(paper,vec3(.67,.55,.56)/* 2026-12-17 "조금은 와인색 붙게" *//* 2026-12-17 "무채색으로 좀 빼줘": near-neutral grey at about the same lightness (was .9,.46,.4) */,fade*tone)/* 2026-12-16 "명도 살짝 올려줘": same hue and saturation, lighter (HSL L .59 -> .65): was .88,.37,.3 *//* 2026-12-16 a little less saturated, same hue and luminance: was 1,.34,.25 */,1.);
 }`);
 let cols=0,rows=0;
 return {
  begin(W,H,res){
   const size=max(clamp(W/CELL.per,CELL.min,CELL.max),6.4/res); // (never under 6.4 real pixels: below that a letter is a smudge, so an ordinary monitor shrinks less)
   const x=Math.round(W/size),y=Math.round(H/(size*1.52));
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
   if(cols!==x||rows!==y){
    cols=x;rows=y;
    gl.bindTexture(gl.TEXTURE_2D,scene);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,4*x,4*y,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,4*x,4*y);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
   }
   gl.viewport(0,0,4*x,4*y)
  },
  finish(w,h,base){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);
   gl.disable(gl.DEPTH_TEST);gl.useProgram(pass);gl.bindVertexArray(null);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,font);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,scene);
   gl.uniform1i(gl.getUniformLocation(pass,'font'),1);
   gl.uniform2f(gl.getUniformLocation(pass,'cells'),cols,rows);
   gl.uniform1f(gl.getUniformLocation(pass,'lod'),max(0,Math.log2(tile*rows/h)-.35));
   gl.uniform3fv(gl.getUniformLocation(pass,'paper'),base);
   gl.uniform4f(gl.getUniformLocation(pass,'lensU'),ptr.lx,ptr.ly,ptr.lk,w/h);
   gl.drawArrays(gl.TRIANGLES,0,3)
  }
 }
}
let ascii;
function resize(w,h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
const darkMode=matchMedia('(prefers-color-scheme: dark)');
// Dark red trial (index.html?red, html[data-tone]): the kitchen sits almost in the page colour (2026-12-15: "the hero colour should be nearly the
// same as the wine background"). Each face is the page colour moved a small step (k: top, front, side, far) towards `tint`, so it follows
// whichever red the page is; gain = [objects, room]. window.__tone lets the values be tried from the console.
const TONE=window.__tone={tint:'#ff4a3a',k:[.17,.1,.05,.01],alpha:[.9,.9,.9],gain:[1,.3]};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255),toLin=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
let scanV=1;
function draw(eye,target,fov,kitchenOpacity){
 const W=canvas.clientWidth,H=canvas.clientHeight;
 // (the letters are a flat pass over a small picture, so they can have the screen's own density)
 const letters=!!root.dataset.tone&&root.hasAttribute('data-wide');
 const res=min(2,max(1.15,devicePixelRatio),sqrt((letters?6400000:3600000)/(W*H)));
 let w=Math.round(W*res),h=Math.round(H*res);if(canvas.width!==w||canvas.height!==h)resize(w,h);
 const look=norm(sub(target,eye)),right=norm(cross(look,[0,1,0])),up=norm(cross(right,look)),f=1/Math.tan(fov*PI/360);
 const set=(pr)=>{
 gl.useProgram(pr);
 for(let [key,v] of Object.entries({eye,look,right,up}))gl.uniform3fv(gl.getUniformLocation(pr,key),v);
 gl.uniform2f(gl.getUniformLocation(pr,'focal'),f*h/w,f);
 gl.uniform2f(gl.getUniformLocation(pr,'dim'),w,h);
 };

 gl.enable(gl.DEPTH_TEST);set(mesh);
 const night=getComputedStyle(root).colorScheme==="dark";
 gl.uniform1f(gl.getUniformLocation(mesh,'kitchenOpacity'),kitchenOpacity);gl.uniform1f(gl.getUniformLocation(mesh,'night'),night?1:0);gl.uniform1f(gl.getUniformLocation(mesh,'scan'),scanV);
 const ember=night&&!!root.dataset.tone;let base=[9/255,9/255,11/255];
 gl.uniform1f(gl.getUniformLocation(mesh,'ember'),ember?1:0);
 if(ember){
  const m=getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);if(m)base=m.slice(0,3).map(v=>v/255);
  const U=(k,v)=>gl.uniform3fv(gl.getUniformLocation(mesh,k),v),t=hex(TONE.tint),step=k=>base.map((b,i)=>toLin(b+(t[i]-b)*k));
  U('baseCol',base);U('eTop',step(TONE.k[0]));U('eFront',step(TONE.k[1]));U('eSide',step(TONE.k[2]));U('eFar',step(TONE.k[3]));U('eAlpha',TONE.alpha);U('eMix',[TONE.gain[0],TONE.gain[1],1]);
 }
 const lettering=ember&&root.hasAttribute('data-wide');
 gl.uniform1f(gl.getUniformLocation(mesh,'lettering'),lettering?1:0);
 if(lettering){
  if(!ascii)ascii=asciiPass();
  ascii.begin(W,H,res);gl.clearColor(0,0,0,1)
 }else if(night)gl.clearColor(base[0],base[1],base[2],1);else gl.clearColor(1,1,1,1);
 gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,count/7);
 if(lettering)ascii.finish(w,h,base)
}
const keys=[
// time, camera position, aim, vertical field of view
[0,330,158,-13, -12,113,-52,56],
[.11,180,143,-57, 20,115,-147,48],
[.21,45,132,-63, -34,112,-176,42],
[.285,-34,142,-64,-30,108,-167,40],
[.385,-157,153,-23,-28,116,-155,48],
[.46,-178,156,43,-51,118,-98,50],
[.54,-158,142,133,-38,117,10,46],
[.655,-57,124,166,-48,104,45,38],
[.74,26,129,164,-28,107,47,37],
[.86,154,148,240,-27,112,1,42],
[1,224,166,412,-32,105,-44,45]
];
function pose(t){
 let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
 let a=keys[i],b=keys[i+1],p=keys[max(0,i-1)],q=keys[min(keys.length-1,i+2)],l=b[0]-a[0],u=clamp((t-a[0])/l,0,1);
 let v=a.map((x,j)=>{
 let m=l*(b[j]-p[j])/(b[0]-p[0]),n=l*(q[j]-a[j])/(q[0]-a[0]);
 return x+(b[j]-x)*u*u*(3-2*u)+m*u*(1-u)*(1-u)-n*u*u*(1-u)
 });
 shot(v.slice(1,4),v.slice(4,7),v[7])
}
function shot(e,g,fov){
 /* parallax (2026-12-17): the camera leans a little towards the cursor - a turn around the aim point, never a pan */
 if(ptr.px||ptr.py){const d=sub(e,g),a=-ptr.px*PAR_YAW,c=cos(a),sn=sin(a),r=hypot(...d);e=[g[0]+d[0]*c+d[2]*sn,e[1]+ptr.py*r*PAR_PITCH,g[2]-d[0]*sn+d[2]*c]}
 let mobile=clamp((1.2-innerWidth/innerHeight)*1.5,0,1);
 let s=clamp((hypot(...sub(e,g))-150)/190,0,1);draw(e,g,fov+mobile*21,.6+.4*s*s*s*(10+s*(6*s-15)))
}
// Opening: one move only. The camera starts close on the prep island (FROM, a point on the keys path) and pulls back
// into the wide view, quick off the mark and easing down; the copy rises as it lands. The earlier keys are not played
// (the full tour in a few seconds changed view too often and felt dizzying).
// After that the camera keeps drifting around the room, slowly, for as long as the hero is on screen.
// Time only runs while frames are drawn, so a hidden tab or a scrolled-away hero picks up where it left off.
const SCAN=2600; // entrance scan: the front crosses the room in this long, then the uniform parks at 1 (branch off)
const DUR=5200,COPY=2000/5200, // copy rises as the scan clears the picture (about 2 s in; the uniform itself runs to SCAN)
 FROM=.74,SWAY=.115,SWAY_MS=38000,BOB=7,BOB_MS=53000;
let raf=0,last=0,played=0,seen=true;
/* Cursor (2026-12-17, "패럴랙스 + 스캔 렌즈"): fine pointers only; touch and reduced motion get neither. Targets are eased every frame */
const PAR_YAW=2.2*PI/180,PAR_PITCH=.022;
const fine=matchMedia('(hover:hover) and (pointer:fine)');
const ptr={tx:0,ty:0,px:0,py:0,on:0,lx:.5,ly:.5,lk:0,mx:.5,my:.5};
addEventListener('pointermove',e=>{if(!fine.matches||e.pointerType!=='mouse')return;const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height,inside=x>=0&&x<=1&&y>=0&&y<=1;
 ptr.on=inside?1:0;if(inside){ptr.tx=x*2-1;ptr.ty=1-y*2;ptr.mx=x;ptr.my=1-y}else{ptr.tx=0;ptr.ty=0}},{passive:true});
document.documentElement.addEventListener('pointerleave',()=>{ptr.on=0;ptr.tx=0;ptr.ty=0});
function ease(dt){const k=1-Math.exp(-dt/260),q=1-Math.exp(-dt/90);
 ptr.px+=(ptr.tx-ptr.px)*k;ptr.py+=(ptr.ty-ptr.py)*k;
 ptr.lx+=(ptr.mx-ptr.lx)*q;ptr.ly+=(ptr.my-ptr.ly)*q;
 const intro=root.classList.contains('booting')?0:clamp((played-1800)/900,0,1); /* the lens waits for the entrance scan */
 ptr.lk+=(ptr.on*intro-ptr.lk)*(1-Math.exp(-dt/(ptr.on?180:320)))}
const HOLD=+new URLSearchParams(location.search).get('kt')||0;
function at(ms){
 let u=clamp(ms/DUR,0,1),sc=clamp(ms/SCAN,0,1);scanV=sc*sc*(3-2*sc);
 hero.classList.toggle('copy-in',u>=COPY); // lines rise one after another (css)
 if(u<1){pose(FROM+(1-FROM)*(1-Math.pow(1-u,2.6)));return}
 let k=keys[keys.length-1],e=k.slice(1,4),g=k.slice(4,7),t=ms-DUR,r=clamp(t/5000,0,1);r=r*r*(3-2*r);
 let a=r*SWAY*sin(T*t/SWAY_MS),d=sub(e,g);
 shot([g[0]+d[0]*cos(a)+d[2]*sin(a),e[1]+r*BOB*sin(T*t/BOB_MS),g[2]-d[0]*sin(a)+d[2]*cos(a)],g,k[7])
}
function frame(now){
 if(HOLD){at(HOLD);return} // ?kt=<ms>: hold the opening at that moment (for checking a frame)
 if(root.classList.contains('booting')){last=0;at(0);raf=requestAnimationFrame(frame);return} // behind the loading cover: the opening waits, and starts as the cover lifts
 const dt=clamp(now-(last||now),0,50);played+=dt;last=now;ease(dt);at(played);
 raf=requestAnimationFrame(frame)
}
function pause(){cancelAnimationFrame(raf);raf=0;last=0}
function stop(){pause();hero.classList.remove('live');hero.classList.add('still')}
function restart(){
 if(calm.matches||gl.isContextLost()){stop();return}
 hero.classList.remove('still');hero.classList.add('live');
 at(HOLD||played);
 if(!raf&&seen)raf=requestAnimationFrame(frame)
}
new IntersectionObserver(([x])=>{seen=x.isIntersecting;if(!seen)pause();else if(hero.classList.contains('live')&&!raf)raf=requestAnimationFrame(frame)}).observe(hero);
addEventListener('pageshow',restart);
new ResizeObserver(restart).observe(stage);
new MutationObserver(restart).observe(root,{attributes:true,attributeFilter:['data-scheme','data-theme','data-tone']});
darkMode.addEventListener('change',restart);
calm.addEventListener('change',restart);
canvas.addEventListener('webglcontextlost',stop);
restart();
})();
