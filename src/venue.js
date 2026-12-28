// Where the game takes place. The road and the two loops are separate worlds,
// so the choice is made once, from the page address: /play?track=sepang.
const query=typeof location==='undefined'?null:new URLSearchParams(location.search)
const place=globalThis.__venue??query?.get('track')
export const trackIds=['','sepang','kota']
export const trackId=Math.max(0,trackIds.indexOf(place??''))
// The city shares everything with the circuit except its layout, its scenery
// and the traffic on it.
export const onCity=trackId===2
export const onCircuit=trackId>0
export const trackNames=['Laluan Senja','Litar Sepang','Kota KL']
export const circuitName=onCity?trackNames[2]:trackNames[1]
// New lengths go at the end: saved settings and rooms refer to them by number.
export const lapChoices=[3,5,10,1,2]
export const lapsFrom=v=>{const n=Number(v);return Number.isInteger(n)&&n>=1&&n<=20?n:3}
export const startLaps=lapsFrom(query?.get('laps'))
export const TRIAL_LAPS=3
// The same page in another place, or this one.
export const trackQuery=(track=trackId,rest='')=>{const id=trackIds[Number(track)],q=[rest,id?'track='+id:''].filter(Boolean).join('&');return q&&'?'+q}
