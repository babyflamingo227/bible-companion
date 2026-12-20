const fs=require('fs');const vm=require('vm');
const ctx={};vm.createContext(ctx);
vm.runInContext(fs.readFileSync('../../www/js/data.js','utf8')+';this.BK=BK;this.E=E;this.SL=SL;this.P=P;this.J=J;this.WIND=WIND;',ctx);
const refs=new Set();
for(const k in ctx.E) ctx.E[k].v.forEach(v=>refs.add(v[0]));
ctx.SL.forEach(v=>refs.add(v[0])); ctx.P.forEach(p=>refs.add(p.r)); refs.add("John 14:27");
fs.writeFileSync('refs.json',JSON.stringify({refs:[...refs],BK:ctx.BK,E:Object.fromEntries(Object.entries(ctx.E).map(([k,v])=>[k,{r:v.r,e:v.e}])),P:ctx.P,WIND:ctx.WIND,J:Object.fromEntries(Object.entries(ctx.J).map(([k,v])=>[k,{n:v.n,s:v.s}]))},null,1));
console.log([...refs].length,[...refs].join(' | '));
