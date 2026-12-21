// 지도를 새로 추가하거나 바꿨을 때 maps/ 폴더를 다시 만드는 도구
//   node tools/build-maps.mjs <저장소 폴더>      (Node 20 이상, 설치할 것 없음)
// 저장소의 metadata/floors.json, metadata/packages.json, maps/*.bin 을 읽어
//   maps/<id>.pts.bin  화면용 점(최대 48만 점, 섞은 순서)
//   maps/<id>.col.bin  2D 변환용 세로 칸
//   maps/index.json    층 목록과 기본 도면,  maps/files.json  내려받기 목록,  maps/ring.json  연습용 복도 결과
import fs from 'fs';
import { fileURLToPath } from 'url';
import { buildColumns, makePlan, packColumns, shapes, pathOf, floorSurface, floorAt, unpackColumns } from '../js/plan.js';
import { Sim, ringWorld, mul, between } from '../js/simcore.js';
if (!process.argv[2]) { console.error('쓰는 법: node tools/build-maps.mjs <저장소 폴더>'); process.exit(1); }
const OUT = fileURLToPath(new URL('../maps/', import.meta.url)); fs.mkdirSync(OUT, { recursive: true });
const R=process.argv[2].replace(/\/?$/,'/'), MAX=480000;
const F=JSON.parse(fs.readFileSync(R+'metadata/floors.json')).floors;
const rd=f=>{const b=fs.readFileSync(R+f);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const B={information:['info','정보관'],engineering:['eng','공학관'],'industry-cooperation':['ind','산학협력관']}; const out=[];
let seed=7; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
for(const x of F){
 const ls=Object.values(x.lods), [k,bn]=B[x.building||'information'], alg=x.algorithm, id=`${k}-${x.id.toLowerCase()}-${alg==='LIO-SAM'?'liosam':'fastlio'}`;
 const blurry=id==='info-2f-fastlio', hi=rd(ls.at(-1).xyz.path), src=rd((alg==='LIO-SAM'?ls[1]:ls.at(-1)).xyz.path);
 const col=buildColumns(hi,{res:0.05,flatFloor:blurry?0:null});
 const opt=blurry?{lo:0.9,hi:2,fill:0.9,speck:0.6,inside:false,loose:false,straight:false}:{};
 const q=makePlan(col,opt), s=shapes(q);
 // 점: 무작위 순서로 섞어 앞부분만 받아도 전체 모양이 보이게 한다
 const n=src.length/3, idx=new Uint32Array(n); for(let i=0;i<n;i++)idx[i]=i; for(let i=n-1;i>0;i--){const j=Math.floor(rnd()*(i+1));const t=idx[i];idx[i]=idx[j];idx[j]=t}
 const fl=blurry?null:floorSurface(src,col.floor), c=Math.cos(col.angle), sn=Math.sin(col.angle);
 const x0=col.u0-4,y0=col.v0-4,W=col.w*0.05+8,H=col.h*0.05+8; const buf=[]; let m=0; const ab=new ArrayBuffer(MAX*8), dv=new DataView(ab);
 for(let t=0;t<n&&m<MAX;t++){const i=idx[t],X=src[3*i],Y=src[3*i+1],Z=src[3*i+2],h=Z-(fl?floorAt(fl,X,Y):0); if(h<-0.6||h>4.4)continue; const u=X*c+Y*sn-x0,v=-X*sn+Y*c-y0; if(u<0||v<0||u>=W||v>=H)continue;
  const gx=Math.floor((u-4)/0.05),gy=Math.floor((v-4)/0.05); let wl=0; for(let a=-2;a<=2&&!wl;a++)for(let b=-2;b<=2;b++){const p=gx+a,r=gy+b; if(p>=0&&r>=0&&p<col.w&&r<col.h&&q.wall[r*col.w+p]){wl=1;break}}
  const g=gx>=0&&gy>=0&&gx<col.w&&gy<col.h&&q.room[gy*col.w+gx];
  dv.setUint16(m*8,Math.round(u/W*65535),true);dv.setUint16(m*8+2,Math.round(v/H*65535),true);dv.setUint16(m*8+4,Math.max(0,Math.min(65535,Math.round((Z-col.floor+3)/10*65535))),true);dv.setUint8(m*8+6,Math.max(0,Math.min(255,Math.round((h+1)/0.0216))));dv.setUint8(m*8+7,wl?255:g?128:0);m++}
 fs.writeFileSync(OUT+`${id}.pts.bin`,Buffer.from(ab,0,m*8)); const pk=packColumns(col); fs.writeFileSync(OUT+`${id}.col.bin`,pk);
 const rt=unpackColumns(pk,{w:col.w,h:col.h}); if(rt.mask.some((v,i)=>v!==col.mask[i])) throw 'pack mismatch';
 let path=null; if(x.trajectory.available||x.id==='4F'){const T=rd('maps/4F/4F_trajectory.bin'),P=[]; for(let i=0;i<T.length/3;i+=4){const X=T[3*i],Y=T[3*i+1];P.push(+(X*c+Y*sn-col.u0-q.box.x0*.05).toFixed(2),+(-X*sn+Y*c-col.v0-q.box.y0*.05).toFixed(2))} path=P}
 const r=o=>+o.toFixed(5);
 out.push({id,building:k,buildingName:bn,floor:x.id,algo:alg,source:(x.building||'information')+'.'+x.id+'.'+alg.toLowerCase(),points:m,full:x.canonical.points,pts:{x0:r(x0),y0:r(y0),z0:r(col.floor-3),W:r(W),H:r(H),D:10,bytes:m*8},col:{w:col.w,h:col.h,res:0.05,u0:r(col.u0),v0:r(col.v0),angle:+col.angle.toFixed(8),floor:r(col.floor),bytes:pk.length},box:q.box,size:[s.W,s.H],area:Math.round(q.area),opts:q.opts,blurry,walls:pathOf(s.walls.concat(s.rest),s.H),room:pathOf(s.room,s.H),path});
 console.log(id,m,(m*8/1e6).toFixed(1)+'MB',(pk.length/1e6).toFixed(2)+'MB',s.W,s.H,q.area.toFixed(0)+'㎡','json',JSON.stringify(out.at(-1)).length);
}
const ord={info:0,eng:1,ind:2}; out.sort((a,b)=>ord[a.building]-ord[b.building]||a.floor.localeCompare(b.floor)||b.algo.localeCompare(a.algo));
fs.writeFileSync(OUT+'index.json','[\n'+out.map(o=>JSON.stringify(o)).join(',\n')+'\n]\n');

const p=JSON.parse(fs.readFileSync(R+'metadata/packages.json')), M=out;
const files=M.map(m=>{const [b,f,a]=m.source.split('.'),pre=`${b}.${f}.${a}.`,h=p.hosted.filter(x=>x.name.startsWith(pre)),g=e=>{const x=h.find(x=>x.name.endsWith(e));return x?{url:x.url,bytes:x.bytes,name:x.name,sha256:x.sha256}:null};return{id:m.id,npy:g('.npy'),zip:g('.zip'),npz:g('.npz')}});
fs.writeFileSync(OUT+'files.json','[\n'+files.map(o=>JSON.stringify(o)).join(',\n')+'\n]\n'); 
const r=ringWorld(), s=new Sim(r.world,r.path,{slip:3,bias:8}); let snap=null; const tl=s.tryLoop.bind(s); s.tryLoop=i=>{const b=s.keys.map(k=>k.G.slice());const n=s.loops.length;tl(i);if(s.loops.length>n&&!snap)snap={b,a:s.keys.map(k=>k.G.slice()),j:i,i:s.loops[n].i,jump:s.loops[n].jump,t:s.t}};
while(!s.done)s.step(.05); const q=a=>a.map(v=>+v.toFixed(3));
let e=snap.j,bd=9; for(let k=snap.j;k<s.keys.length;k++){const d=Math.hypot(s.keys[k].truth[0]-s.keys[0].truth[0],s.keys[k].truth[1]-s.keys[0].truth[1]); if(d<bd){bd=d;e=k}}
const rows=s.keys.slice(0,e+1).map((k,i)=>({before:q(i<=snap.j?snap.b[i]:mul(snap.b[snap.j],between(snap.a[snap.j],k.G))),after:q(k.G),steps:q(k.D),truth:q(k.truth),hit:Array.from(k.hit).filter((_,z)=>(z>>1)%2===0).map(v=>+v.toFixed(2))}));
fs.writeFileSync(OUT+'ring.json','[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n');
const L=rows.at(-1),E=k=>Math.hypot(L[k][0]-L.truth[0],L[k][1]-L.truth[1]).toFixed(2);console.log('end',e,'gap to start',bd.toFixed(2),'err steps',E('steps'),'before',E('before'),'after',E('after'),'loops',s.loops.length);
