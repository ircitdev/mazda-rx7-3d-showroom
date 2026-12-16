const fs=require('fs'),src=fs.readFileSync(process.argv[2]||'index.html','utf8')
function part(a,b){const i=src.indexOf(a); if(i<0||src.indexOf(b,i)<0)throw Error(a);return src.slice(i,src.indexOf(b,i))}
const {stepCar,resetHandling,TRIMS}=new Function(part("const SPEC =","let currentTrimKey")+part("const PHYSICS_STEP","// Три окружности")+'return {stepCar,resetHandling,TRIMS}')()
function run(speed,wet,lock,steer=1,trim='track',turn=1.4){
 const s={heading:0,vx:0,vz:speed/3.6,angularVel:0,steerAngle:0,slipAngleDeg:0}; resetHandling(s)
 let peak=0,x=0,z=0;const hist=[]
 for(let i=0;i<420;i++){
  const t=i/120
  stepCar(s,TRIMS[trim],{up:true,down:false,brake:t<lock}, t<turn?steer:0, wet,1/120)
  x+=s.vx/120;z+=s.vz/120
  peak=Math.max(peak,s.slipAngleDeg)
  if([29,59,119,167,239,359].includes(i))hist.push([s.slipAngleDeg,s.heading*57.3,3.6*Math.hypot(s.vx,s.vz),x,z].map(Math.round))
 }
 return {hist,peak}
}
for(const wet of [0,1])for(const [speed,lock,steer] of [[45,0,1],[65,0,1],[65,.12,1],[85,.18,1],[85,.14,.55],[120,.3,1],[80,0,.4]]){
 const {peak,hist}=run(speed,wet,lock,steer)
 console.log(wet?'wet':'dry',speed,lock,steer,Math.round(peak),hist.map(p=>p.slice(0,3).join('/')).join(' '),'displacement',hist[3].slice(3))
}
const assert = require('node:assert/strict')
let total=0
for(const trim of Object.keys(TRIMS)) for(const wet of [0,1]) {
  for(const speed of [35,55,70,85,115,150]) for(const hand of [0,.035,.15,.5]) for (const steer of [.45,.75,1]) {
    const right=run(speed,wet,hand,steer,trim), left=run(speed,wet,hand,-steer,trim)
    assert.ok(Number.isFinite(right.peak) && Math.abs(right.peak-left.peak)<.001)
    assert.ok(right.peak<56,[trim,wet,speed,hand,steer,right.peak].join(' '))
    assert.ok(right.hist[5][0]<4,'recovery '+JSON.stringify(right))
    if(speed>=55 && speed<=85 && hand>.03 && steer>=.75) assert.ok(right.peak>10)
    total+=2
  }
  const s={heading:0,vx:0,vz:18,angularVel:0,steerAngle:0,slipAngleDeg:0}
  resetHandling(s)
  for(let i=0;i<120*6;i++){
    stepCar(s,TRIMS[trim],{up:false,down:true,brake:false},0,wet,1/120)
    if(i===90)assert.ok(!s.reverse)
  }
  assert.ok(s.reverse && s.vz<0)
}
console.log('PASSED',total,'turns + 6 reverse tests')
