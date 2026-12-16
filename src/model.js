// SI: power kW, energy kWh, capacitance kWh/K, conductance kW/K, time h.
export const defaults={area:112,out:-3,amplitude:0,target:16,boiler:40,mix:35,lo:15,hi:17,control:'thermostat',onHours:2,offHours:2,boilerControl:'independent',speed:1,watts:133,pumpW1:133,pumpW2:182,pumpW3:195,gasTariff:-1,elecTariff:-1,flow:2,bypass:3,loops:8,H:180,slabGround:35,Kwater:650,Kroom:550,Cslab:4.5,Croom:12,waterLitres:18,primaryK:1000,primaryLoss:12,minPower:5.5,maxPower:24,eta:88,fuel:9.3,band:6,lock:180,startLoss:.025,boilerWatts:80,idleWatts:8,initial:24.7,initialSlab:27,initialWater:40,days:7,warmup:0,maxSupply:45,maxSlab:29,minBoiler:0,verified:false,heatGain:0,ground:10};
export const presets=[['max',30,35,12,14,'thermostat'],['low',35,35,12,14,'thermostat'],['eco',40,35,15,17,'thermostat'],['hold',45,38,18,20,'thermostat'],['comfort',50,40,20,22,'thermostat'],['boost',55,47,22,24,'thermostat'],['lowConstant',30,35,15,17,'constant'],['constant',40,35,15,17,'constant'],['pulse',55,40,15,17,'schedule'],['weather',45,35,15,17,'weather']];
export function preset(p,key){const a=presets.find(x=>x[0]===key);return a?{...p,boiler:a[1],mix:a[2],lo:a[3],hi:a[4],target:(a[3]+a[4])/2,control:a[5]}:p}
export function validate(p){for(const [k,v] of Object.entries(defaults))if(typeof v==='number'&&!Number.isFinite(p[k]))throw Error('Invalid '+k);if(!['thermostat','constant','schedule','weather'].includes(p.control)||p.control==='schedule'&&(p.onHours<.25||p.offHours<.25||p.onHours>24||p.offHours>24)||(p.control==='thermostat'&&p.hi<=p.lo)||p.minPower<=0||p.maxPower<p.minPower||p.eta<=0||p.eta>100||p.fuel<=0||p.days<1||p.days>30||p.warmup<0||p.warmup>14||p.band<=0||p.lock<0||p.loops<1||p.flow<=0||p.waterLitres<1||p.Cslab<=0||p.Croom<=0||p.H<=0||p.Kwater<=0||p.Kroom<=0||p.primaryK<=0||p.slabGround<0||p.primaryLoss<0||p.watts<0||p.startLoss<0||p.boilerWatts<0||p.idleWatts<0||p.maxSupply<=0||p.maxSlab<=0)throw Error('Invalid physical parameters');return p}
export function requiredSupply(p,out=p.out,target=p.target){const room=Math.max(0,p.H/1000*(target-out)-p.heatGain);const slab=target+room/(p.Kroom/1000);const q=room+Math.max(0,p.slabGround/1000*(slab-p.ground));const F=p.loops*p.flow*4.186/60;const G=F*(1-Math.exp(-p.Kwater/1000/F));return slab+q/G}
export function simulate(input,{trace=true,seconds=10}={}){const p=validate({...defaults,...input});seconds=Math.min(seconds,Math.max(.05,.4*(p.waterLitres*4.186/3600)/(p.primaryK/1000+p.primaryLoss/1000)*3600));const dt=seconds/3600, steps=Math.round((p.days+p.warmup)*86400/seconds), warm=Math.round(p.warmup*86400/seconds);let room=p.initial,slab=p.initialSlab,water=p.initialWater,pump=room<=p.lo,thermostatDemand=room<=p.lo,burn=false,off=p.lock,gas=0,elec=0,starts=0,pumpH=0,burnH=0,sum=0,low=Infinity,high=-Infinity,slabMax=-Infinity,supplyMax=-Infinity,loss=0,heat=0,floorHeat=0,energyIn=0,energyOut=0,initialEnergy=0,offGas=0,viol=0,targetError=0,belowTargetH=0,returnSum=0,returnN=0;const points=[], Cw=p.waterLitres*4.186/3600, F=p.loops*p.flow*4.186/60, G=F*(1-Math.exp(-p.Kwater/1000/F));let startTime=-Infinity,burnLengths=[];const detail=[],events=[];let priorState=null;
 for(let i=0;i<steps;i++){const t=i*dt,record=i>=warm,out=p.out+p.amplitude*Math.sin(2*Math.PI*(t-8)/24);if(i===warm){initialEnergy=room*p.Croom+slab*p.Cslab+water*Cw}if(p.control==='thermostat'){if(room<=p.lo)thermostatDemand=true;else if(room>=p.hi)thermostatDemand=false;pump=thermostatDemand}else if(p.control==='schedule'){const cycle=p.onHours+p.offHours;pump=(t%cycle)<p.onHours-1e-9}else pump=true;
 // Protective model cutoff, not a hardware safety device.
 if(slab>=p.maxSlab)pump=false;
 const setMix=p.control==='weather'?Math.min(p.mix,requiredSupply(p,out)):p.mix;
 const supply=Math.min(water,setMix,p.maxSupply);const qWater=pump?Math.max(0,Math.min(G*(supply-slab),p.primaryK/1000*(water-slab))):0;
 const qRoom=p.Kroom/1000*(slab-room), qGround=p.slabGround/1000*(slab-p.ground), qLoss=p.H/1000*(room-out), qPrimary=p.primaryLoss/1000*Math.max(0,water-out);
 const demand=p.boilerControl==='linked'?pump:true;const old=burn;
 if(burn&&(!demand||water>=p.boiler+p.band/2)){burn=false;off=0}else if(!burn&&demand&&off>=p.lock&&water<=p.boiler-p.band/2){burn=true;startTime=t;if(record)starts++}
 if(old&&!burn&&record&&startTime>=p.warmup-1e-8)burnLengths.push(Math.max(0,t-startTime));if(!burn)off+=seconds;
 const power=burn?Math.max(p.minPower,Math.min(p.maxPower,qWater+qPrimary+Cw*(p.boiler-water)/(.025))):0;
 const fuel=power*dt/(p.eta/100)+(burn&&!old?p.startLoss:0);
 if(record){gas+=fuel/p.fuel;offGas+=pump?0:fuel/p.fuel;elec+=((pump?p.watts:0)+(burn?p.boilerWatts:p.idleWatts))*dt/1000;pumpH+=pump?dt:0;burnH+=burn?dt:0;sum+=room;low=Math.min(low,room);high=Math.max(high,room);slabMax=Math.max(slabMax,slab);supplyMax=Math.max(supplyMax,pump?supply:0);loss+=qLoss*dt;heat+=power*dt;floorHeat+=qWater*dt;energyIn+=(power+p.heatGain)*dt;energyOut+=(qPrimary+qGround+qLoss)*dt;if(room<p.target-.75||room>p.target+.75)viol+=dt;targetError+=Math.abs(room-p.target)*dt;if(room<p.target)belowTargetH+=dt;if(pump){returnSum+=supply-qWater/F;returnN++}if(trace){const h=(i-warm)*dt,state=(burn?2:0)+(pump?1:0),changed=state!==priorState;
 const point={h,room,slab,water,out,supply:pump?supply:null,burn:burn?1:0,pump:pump?1:0,gas,power,qWater,qPrimary,netWater:power-qWater-qPrimary,qRoom,qLoss};
 if(changed){events.push({h,burn:point.burn,pump:point.pump});priorState=state}
 if(changed||(i-warm)%Math.max(1,Math.round(60/seconds))===0)detail.push(point);
 if((i-warm)%Math.max(1,Math.round(600/seconds))===0)points.push(point);
 }}
 water+=(power-qWater-qPrimary)*dt/Cw;slab+=(qWater-qRoom-qGround)*dt/p.Cslab;room+=(qRoom+p.heatGain-qLoss)*dt/p.Croom;
 }
 if(![room,slab,water,gas,elec].every(Number.isFinite))throw Error("Unstable simulation; review parameters");const finalEnergy=room*p.Croom+slab*p.Cslab+water*Cw,avg=sum/(steps-warm);return {gas,elec,starts,pumpH,burnH,avg,low,high,slabMax,supplyMax,offGas,viol,targetError:targetError/((steps-warm)*dt),belowTargetH,loss,heat,floorHeat,returnTemp:returnN?returnSum/returnN:null,meanBurn:burnLengths.length?60*burnLengths.reduce((a,b)=>a+b,0)/burnLengths.length:null,energyError:energyIn-energyOut-(finalEnergy-initialEnergy),points,detail,events,stepSeconds:seconds,minBurn:burnLengths.length?60*Math.min(...burnLengths):null,maxBurn:burnLengths.length?60*Math.max(...burnLengths):null,completedCycles:burnLengths.length,final:{room,slab,water},theoretical:!p.verified||p.minBoiler<=0||p.boiler<p.minBoiler,days:p.days};}
export const optimizerBoilers=[30,35,40,45,50,55,60];
export const optimizerMixers=[30,35,40,45,50];
export const optimizerThermostats=[[12,14],[14,16],[16,18],[18,20],[20,22],[22,24]];
export const optimizerTargets=[12,14,16,18,20,22,24];
export const optimizerDeltas=[2,4,6,8,0]; // 0 = no upper room-temperature limit in minimum mode
export const optimizerGoals=['minimum','maximum','range'];
// Manual limits span the endpoints reachable by the original target/excursion options.
export const optimizerLimits=Array.from({length:15},(_,i)=>4+2*i);
export function optimizerBounds(input){
 const goal=input.optimizerGoal??'minimum',delta=input.optimizerDelta??4,target=input.target;
 if(!optimizerGoals.includes(goal))throw Error('Invalid temperature orientation');
 if(goal==='range'){
  const lower=input.optimizerLower,upper=input.optimizerUpper;
  if(!optimizerLimits.includes(lower)||!optimizerLimits.includes(upper)||lower>=upper)throw Error('Invalid room temperature range: select increasing limits in steps of 2°C');
  return {goal,lower,upper,target:(lower+upper)/2,delta:upper-lower};
 }
 if(!optimizerTargets.includes(target))throw Error('Target must be 12–24°C in steps of 2°C');
 if(!optimizerDeltas.includes(delta)||(goal==='maximum'&&!delta))throw Error('Allowed temperature excursion must be 2, 4, 6, 8°C or unlimited in minimum mode');
 return {goal,lower:goal==='maximum'?target-delta:target,upper:goal==='maximum'?target:delta?target+delta:null,target,delta};
}
export const optimizerBoilerControls=['independent','linked'];
export function modelCost(p,r){return Number.isFinite(p?.gasTariff)&&p.gasTariff>=0&&Number.isFinite(p?.elecTariff)&&p.elecTariff>=0&&Number.isFinite(r?.gas)&&Number.isFinite(r?.elec)?r.gas*p.gasTariff+r.elec*p.elecTariff:null}
export function optimize(input,priority='gas'){
 const p={...defaults,...input},results=[];
 if(priority==='cost'&&modelCost(p,{gas:0,elec:0})==null)throw Error('Both gas and electricity tariffs are required for cost optimization');
 const {goal,lower,upper,target,delta}=optimizerBounds(p);
 const modes=[...optimizerThermostats.map(([lo,hi])=>({control:'thermostat',lo,hi})),{control:'constant',lo:target,hi:target+2}];
 // All requested setpoints are simulated. The actual supply cap stays in the heat model.
 for(const boiler of optimizerBoilers)for(const mix of optimizerMixers)for(const mode of modes)for(const boilerControl of optimizerBoilerControls){
  const alternativeControl=boilerControl!==p.boilerControl;
  const q={...p,...mode,boiler,mix,boilerControl,target,optimizerGoal:goal,optimizerDelta:delta,optimizerLower:lower,optimizerUpper:upper,days:14,warmup:10,initial:target,initialSlab:target+4,initialWater:boiler};
  const r=simulate(q,{trace:false,seconds:10});
  if(alternativeControl)r.theoretical=true;
  const deficit=Math.max(0,lower-r.low),upperExcess=upper==null?0:Math.max(0,r.high-upper);
  const limitExcess=Math.max(0,r.slabMax-p.maxSlab-.1)+Math.max(0,r.supplyMax-p.maxSupply-.1);
  const feasible=deficit<=1e-6&&upperExcess<=1e-6&&limitExcess<=1e-6;
  results.push({q,r,feasible,deficit,upperExcess,limitExcess,lower,upper,alternativeControl,cost:modelCost(q,r)});
 }
 const acceptable=results.filter(x=>x.feasible),gMin=Math.min(...acceptable.map(x=>x.r.gas)),sMin=Math.min(...acceptable.map(x=>x.r.starts)),gSpan=Math.max(1e-9,Math.max(...acceptable.map(x=>x.r.gas))-gMin),sSpan=Math.max(1,Math.max(...acceptable.map(x=>x.r.starts))-sMin);
 const balance=x=>acceptable.length?Math.max((x.r.gas-gMin)/gSpan,(x.r.starts-sMin)/sSpan):0;
 const objective=x=>priority==='cost'?x.cost:priority==='elec'?x.r.elec:priority==='temperature'?x.r.targetError:priority==='cycles'?x.r.starts:priority==='balance'?balance(x):x.r.gas;
 return results.sort((a,b)=>Number(b.feasible)-Number(a.feasible)||(!a.feasible&&!b.feasible?(a.deficit+a.upperExcess+a.limitExcess)-(b.deficit+b.upperExcess+b.limitExcess):0)||objective(a)-objective(b)||(priority==='temperature'?(a.r.high-a.r.low)-(b.r.high-b.r.low):a.r.gas-b.r.gas||a.r.starts-b.r.starts))
}
// Group already-ranked results, never removing a candidate from calculation or ranking.
// Each member must be close to the representative (not a chain of increasingly different modes).
export function groupOptimizerResults(results){
 const groups=[];
 const near=(a,b,tolerance)=>Math.abs(a-b)<=tolerance+1e-9;
 const relative=(a,b,floor)=>near(a,b,Math.max(floor,.05*Math.max(Math.abs(a),Math.abs(b))));
 const rate=(x,key)=>x.r[key]/x.r.days;
 const matches=(a,b)=>a.feasible===b.feasible&&a.alternativeControl===b.alternativeControl&&a.r.theoretical===b.r.theoretical&&
  a.q.boilerControl===b.q.boilerControl&&a.q.control===b.q.control&&
  (a.q.mix>a.q.maxSupply)===(b.q.mix>b.q.maxSupply)&&
  (a.deficit>1e-6)===(b.deficit>1e-6)&&(a.upperExcess>1e-6)===(b.upperExcess>1e-6)&&(a.limitExcess>1e-6)===(b.limitExcess>1e-6)&&
  ['low','avg','high'].every(k=>near(a.r[k],b.r[k],.3))&&
  relative(rate(a,'gas'),rate(b,'gas'),.05)&&relative(rate(a,'elec'),rate(b,'elec'),.05)&&
  (a.cost==null||b.cost==null?a.cost==null&&b.cost==null:relative(a.cost/a.r.days,b.cost/b.r.days,1))&&
  near(rate(a,'starts'),rate(b,'starts'),1)&&['burnH','pumpH'].every(k=>near(rate(a,k),rate(b,k),.5))&&
  relative(rate(a,'offGas'),rate(b,'offGas'),.05);
 for(const x of results){const group=groups.find(g=>matches(g[0],x));if(group)group.push(x);else groups.push([x]);}
 return groups;
}
export function envelope(parts,volume,ach){return parts.reduce((s,x)=>s+x.area*x.u,0)+.33*volume*ach}

// All recommended candidates obey the same constraints. Compromise uses normalized regret, not a fictional gas price for a start.
export function bestModes(results){const a=results.filter(x=>x.feasible);if(!a.length)return [];
 const gas=[...a].sort((x,y)=>x.r.gas-y.r.gas||x.r.starts-y.r.starts)[0];
 const cycles=[...a].sort((x,y)=>x.r.starts-y.r.starts||x.r.gas-y.r.gas)[0];
 const dg=Math.max(1e-9,cycles.r.gas-gas.r.gas),dc=Math.max(1,gas.r.starts-cycles.r.starts);
 const score=x=>Math.max((x.r.gas-gas.r.gas)/dg,(x.r.starts-cycles.r.starts)/dc);
 const balance=[...a].sort((x,y)=>score(x)-score(y)||x.r.gas-y.r.gas||x.r.starts-y.r.starts)[0];
 const elec=a.filter(x=>Number.isFinite(x.r.elec)).sort((x,y)=>x.r.elec-y.r.elec||x.r.gas-y.r.gas)[0];
 const priced=a.filter(x=>Number.isFinite(x.cost)).sort((x,y)=>x.cost-y.cost||x.r.gas-y.r.gas)[0];
 const temperature=a.filter(x=>Number.isFinite(x.r.targetError)).sort((x,y)=>x.r.targetError-y.r.targetError||(x.r.high-x.r.low)-(y.r.high-y.r.low))[0];
 return [{type:'gas',...gas},{type:'cycles',...cycles},{type:'balance',...balance},...(elec?[{type:'elec',...elec}]:[]),...(priced?[{type:'cost',...priced}]:[]),...(temperature?[{type:'temperature',...temperature}]:[])];}
