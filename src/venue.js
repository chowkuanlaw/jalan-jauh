// Where the game takes place. The road and the circuit are separate worlds,
// so the choice is made once, from the page address: /play?track=sepang.
const query=typeof location==='undefined'?null:new URLSearchParams(location.search)
export const onCircuit=(globalThis.__venue??query?.get('track'))==='sepang'
export const circuitName='Litar Sepang'
export const lapChoices=[3,5,10]
export const lapsFrom=v=>{const n=Number(v);return Number.isInteger(n)&&n>=1&&n<=20?n:3}
export const startLaps=lapsFrom(query?.get('laps'))
export const TRIAL_LAPS=3
export const trackNames=['Laluan Senja',circuitName]
// The same page in the other place, or this one.
export const trackQuery=(circuit=onCircuit,rest='')=>{const q=[rest,circuit?'track=sepang':''].filter(Boolean).join('&');return q&&'?'+q}
