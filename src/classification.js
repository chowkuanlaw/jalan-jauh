import {lineup,garageCars,colours} from './motor.js'
import {onCircuit} from './venue.js'
import {raceGrid,grandPrixRivals} from './race.js'
import {timeStr,LENGTH} from './route.js'
import {lengthLabel} from './hud.js'

// Keep finished times separate from the live distance to the leader.
// No invented times for cars that are still on their way.
export function raceTable(s,p){
  const grid=!s.competing
  const rivals=grid&&onCircuit&&garageCars[s.garage]?.formula?grandPrixRivals(s.garage):null
  const rows=grid?[...raceGrid.map((r,i)=>rivals?{...r,garage:rivals[i],tint:garageCars[rivals[i]].tint}:r),{name:'You',player:true,carId:s.carId}]:s.race.order
  const first=rows[0]
  const gap=r=>{
    if(grid)return ''
    if(r===first)return r.finishTime==null?'Leader':timeStr(r.finishTime)
    if(r.finishTime!=null)return '+'+(r.finishTime-first.finishTime).toFixed(3)+' s'
    if(r.out)return 'Did not finish'
    const d=first.d-r.d
    if(d<.05)return 'Level'
    return lengthLabel(d,p.imperial)+(first.finishTime==null?'':' left')
  }
  return '<table class="lapChart places"><thead><tr><th>Pos</th><th>Driver</th><th>Car</th>'+
    (grid?'':'<th>'+(first.finishTime==null?'Gap':'Result')+'</th>')+'</tr></thead><tbody>'+
    rows.map((r,i)=>{
      const tint=r.player?p.paints[s.garage??s.carId]:r.tint
      return '<tr'+(r.player?' class="playerRow"':'')+'><td>'+(i+1)+'</td><th scope="row">'+r.name+'</th>'+
        '<td><i style="--paint:'+colours[tint][1]+'"></i>'+(r.player?garageCars[s.garage??s.carId]:garageCars[r.garage??r.carId]).name+'</td>'+
        (grid?'':'<td>'+gap(r)+'</td>')+'</tr>'
    }).join('')+'</tbody></table>'
}
// The final order. Cars still driving have no place yet, only a distance.
export function finalTable(s,p,computers=false){
  const rows=s.race.order,first=rows[0]
  return '<ol class="finalOrder">'+rows.map((r,i)=>{
    const home=r.finishTime!=null,garage=r.player?s.garage??s.carId:r.garage??r.carId
    const tag=computers&&!r.player&&!r.car?.net||computers&&r.car?.owner?.startsWith('ai')?' <small>computer</small>':''
    const result=home?r===first?timeStr(r.finishTime):'+'+(r.finishTime-first.finishTime).toFixed(3):r.out?'Did not finish':lengthLabel(LENGTH-r.d,p.imperial)+' to go'
    return '<li class="'+(r.player?'you ':'')+(home||r.out?'':'driving')+'"><b>'+(home||r.out?i+1:'–')+'</b>'+
      '<span class="who"><i style="--paint:'+colours[r.player?p.paints[garage]:r.tint][1]+'"></i>'+r.name+tag+'</span>'+
      '<span class="which">'+garageCars[garage].name+'</span><span class="gap">'+result+'</span></li>'
  }).join('')+'</ol>'
}
export function raceResult(s){
  const r=s.race
  const pos=r.player.out?'Did not finish':['Victory','2nd place','3rd place','4th place','5th place','6th place'][r.place-1]
  return '<span class="raceResult">'+pos+'</span> &nbsp; '+timeStr(s.timing)
}
