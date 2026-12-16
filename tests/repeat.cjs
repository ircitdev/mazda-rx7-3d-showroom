const fs=require('fs'),assert=require('node:assert/strict'),src=fs.readFileSync('index.html','utf8')
function part(a,b){const i=src.indexOf(a);if(i<0||src.indexOf(b,i)<0)throw Error(a);return src.slice(i,src.indexOf(b,i))}
const {stepCar,resetHandling,advanceCar,TRIMS,courts}=new Function(part('const SPEC =','let currentTrimKey')+part('const CITY_SIZE','let animateTransit')+part('const PHYSICS_STEP','let driveAccumulator')+`
const buildingBoxes=[],poleObstacles=[];
for(let x=-110;x<=110;x+=44)for(let z=-110;z<=110;z+=44){
 if(courts.some(p=>p.x===x&&p.z===z))continue;
 buildingBoxes.push({minX:x-12.4,maxX:x+12.4,minZ:z-12.4,maxZ:z+12.4});
}
return {stepCar,resetHandling,advanceCar,TRIMS,courts}
`.replace('const buildingBoxes=[],poleObstacles=[];',''))()
let tests=0
for(const start of [{x:0,z:0},...courts])for(const side of [1,-1])for(const steer of (start.x?[1,.85,.68]:[1]))for(const trim of Object.keys(TRIMS))for(const wet of [0,1,'cycle']){
 const s={heading:0,vx:0,vz:0,angularVel:0,steerAngle:0,slipAngleDeg:0,x:start.x,z:start.z};resetHandling(s)
 let min=100,max=0,dist=0,peak=0;
 for(let i=0;i<120*60;i++){
  const t=i/120
  stepCar(s,TRIMS[trim],{up:true,down:false,brake:false}, side*steer, wet==='cycle'?Math.min(1,Math.max(0,(31.5-t)/1.5)):wet,1/120)
  const hit=advanceCar(s,1/120)
  assert.ok(!hit,'hit '+[trim,wet,side,steer,t,s.x,s.z])
  if(t>4){
   min=Math.min(min,s.slipAngleDeg);max=Math.max(max,s.slipAngleDeg)
   dist=Math.max(dist,Math.hypot(s.x-start.x,s.z-start.z))
   peak=Math.max(peak,Math.abs(s.angularVel))
  }
 }
 assert.ok(min>20&&max<54&&dist<19&&Math.abs(s.heading)>2*Math.PI*10,[start.x,trim,wet,steer,min,max,dist,s.heading])
 tests++
}
console.log('OK continuous 60s',tests)
