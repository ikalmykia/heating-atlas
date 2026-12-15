export * from './domain/scenarios.js';
export * from './domain/intervals.js';
export * from './domain/tariffs.js';
export function localDate(d=new Date()){const z=new Date(d.getTime()-d.getTimezoneOffset()*60000);return z.toISOString().slice(0,16)}
export function pumpWatts(p,speed=p.speed){const v=p['pumpW'+speed];return Number.isFinite(v)&&v>=0?v:null}
