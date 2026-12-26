// Checks that cutting, repeating and moving pieces of a film shows the same performance: node test/pieces.mjs
import { build } from 'esbuild'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const at = path.dirname(new URL(import.meta.url).pathname), out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pc')), 'p.mjs');
await build({ stdin: { contents: "export * from './pieces.js'; export { story, film } from './cinema.js';", resolveDir: path.join(at, '../src/engine') }, bundle: true, format: 'esm', outfile: out, logLevel: 'error' });
const { split, cutOut, again, move, trim, relay, offsets, part, story, film } = await import(out);
const d=(id,o={})=>({id,name:id,dur:12,fadeIn:1,fadeOut:1,actors:[],cams:[{id:'a',keys:[{t:0},{t:9}],moves:[{t:1,dur:3}]},{id:'b',keys:[{t:5}]}],cuts:[{id:'c1',t:0,cam:'a'},{id:'c2',t:4,cam:'b',tr:{k:'black'}},{id:'c3',t:8,cam:'a'}],titles:[{t:3,dur:3}],sounds:[{t:0,dur:12,fo:1}],time:[{t:5,dur:3,rate:.25}],...o});
let bad=0;const ok=(n,x)=>{console.log(x?'ok  ':'FAIL',n);if(!x)bad++};const near=(a,b)=>Math.abs(a-b)<2e-3;
const P=[d('S1'),d('S2',{time:undefined})];const sum=l=>l.reduce((a,s)=>a+s.dur,0);
for(const t of [2,4,6,7.5,9]){const r=split(P,0,t);let m=0;for(let x=0;x<12;x+=.1){const [s,u]=x<t-1e-6?[r[0],x]:[r[1],x-t];m=Math.max(m,Math.abs(story(s,u)-story(P[0],x)))}ok('split '+t+' same performance '+m.toFixed(5),m<2e-3&&r.length===3&&near(sum(r),24)&&r[0].id==='S1'&&r[1].id!=='S1');const q=part(r[1],-1,r[1].dur);ok('  extends back',near(story(q,0),story(P[0],t-1))||t===2&&0)}
let r=split(P,0,6);ok('active cut kept',r[1].cuts[0].cam==='b'&&r[1].cuts[0].t===0&&near(r[1].cuts[1].t,2)&&r[1].cams.length===2);ok('fades',!r[0].fadeOut&&r[0].fadeIn===1&&!r[1].fadeIn&&r[1].fadeOut===1);ok('names',r[1].name==='S1 · 2');
r=cutOut(P,0,4,8);ok('cut middle',r.length===3&&near(sum(r),20)&&near(story(r[1],0),story(P[0],8)));r=cutOut(P,0,0,4);ok('cut start',r.length===2&&r[0].id==='S1'&&near(r[0].from,4));r=cutOut(P,0,8,12);ok('cut end',r.length===2&&near(r[0].dur,8));r=cutOut(P,1,0,12);ok('whole scene',r.length===1&&r[0]===P[0]);
r=again(P,0,4,8);ok('repeat',r.length===4||r.length===3);ok('  length',near(sum(r),28));
let mv=move(P,0,8,12,0,0);ok('last shot first',near(sum(mv.scenes),24)&&mv.at===0&&near(story(mv.scenes[0],0),story(P[0],8))&&mv.scenes[0].cuts.length===1);
mv=move(P,0,0,4,1,4);ok('into another scene',mv.scenes.length===4&&near(sum(mv.scenes),24)&&near(mv.at,12));mv=move(P,1,0,12,0,0);ok('whole scenes swap',mv.scenes.length===2&&mv.scenes[0]===P[1]);ok('nowhere',!move(P,0,4,8,0,8)&&!move(P,0,4,8,0,4)&&!move(P,0,8,12,1,0));
r=split(split(split(P,0,3),1,3),2,3);ok('many',near(sum(r),24)&&new Set(r.map(x=>x.id)).size===r.length&&new Set(r.map(x=>x.name)).size===r.length);
const D=r[2];let e=0;for(let s=1;s<14;s+=.3)if(film(D,s)>=0)e=Math.max(e,Math.abs(story(D,film(D,s))-s));ok('film() is the inverse '+e.toFixed(4),e<3e-3);
// music over cuts
const heads=(l)=>l.flatMap((x,k)=>x.sounds.filter(z=>!z.of).map(z=>[offsets(l)[k]+z.t,z.dur,z]));const m2=(o)=>[d('A',{time:undefined,sounds:[{id:'m',audio:'m',t:1,dur:9,vol:.5,...o}]}),d('B',{time:undefined,sounds:[]})];
r=split(m2(),0,5);ok('music runs through a split',heads(r).length===1&&near(heads(r)[0][0],1)&&r[1].sounds.length===1&&near(r[1].sounds[0].t,-4)&&r[1].sounds[0].of==='m');
r=cutOut(m2(),0,4,8);ok('music runs through a removed shot',heads(r).length===1&&near(heads(r)[0][0],1)&&near(heads(r)[0][1],9)&&near(r[1].sounds[0].t,-3));
r=cutOut(m2({t:0,dur:12}),0,0,4);ok('music kept when its first shot goes',heads(r).length===1&&near(heads(r)[0][0],0));
mv=move(m2(),0,8,12,0,0);ok('music stays where it is when shots move',near(heads(mv.scenes)[0][0],1)&&heads(mv.scenes).length===1);
r=cutOut(m2({t:5,dur:1}),0,4,8);ok('a sound inside goes with its shot',heads(r).length===0);
r=relay([...m2({over:true,dur:20})]);ok('music over two scenes',r[1].sounds.length===1&&near(r[1].sounds[0].t,-11));r=split(r,1,3);ok('  and three',r.length===3&&r[2].sounds.length===1&&near(r[2].sounds[0].t,-14)&&heads(r).length===1);
// trimming
const T=()=>[d('A',{time:undefined,sounds:[]}),d('B',{time:undefined,sounds:[]})];
r=trim(T(),0,4,8,'r',7);ok('shorten a middle shot',near(sum(r),23)&&r.length===3&&near(story(r[1],0),8));r=trim(T(),0,4,8,'l',5);ok('shorten from its start',near(sum(r),23)&&near(story(r[1],0),5)&&r[1].cuts[0].cam==='b');
r=trim(T(),0,4,8,'r',9.5);ok('lengthen a middle shot',near(sum(r),25.5)&&r.length===4&&r[1].cuts.length===1&&r[1].cuts[0].cam==='b'&&near(r[1].dur,5.5)&&near(story(r[2],0),8));
r=trim(T(),0,4,8,'l',2);ok('lengthen it backwards',near(sum(r),26)&&near(story(r[1],0),2)&&r[1].cuts[0].cam==='b');r=trim(T(),0,8,12,'r',14);ok('lengthen the last shot',r.length===2&&near(r[0].dur,14));
r=trim(T(),0,0,4,'l',-3);ok('nothing before the performance',near(sum(r),24));const c1=cutOut(T(),0,0,4);r=trim(c1,0,0,4,'l',-2);ok('brings back what was cut off',near(sum(r),22)&&near(story(r[0],0),2));
ok('sources untouched',P[0].dur===12&&P[0].cuts.length===3&&P[0].sounds.length===1);
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
