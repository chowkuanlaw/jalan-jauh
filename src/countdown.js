// Five, four, three, two, one, Go. Shared by the normal race and the rooms.
export const COUNT=5
export function countText(left){
  if(left>COUNT)return 'Ready'
  if(left>0)return String(Math.max(1,Math.ceil(left-1e-6)))
  return left>-1.1?'Go':''
}
// The five red lamps over the grid: one more each second, then all out.
export const redLights=text=>{const n=Number(text);return n>0?COUNT+1-n:0}
export function showCount(flag,text,audio){
  if(!flag||flag.textContent===text)return
  flag.textContent=text
  flag.hidden=!text
  flag.className=text?'race '+(text==='Go'?'go':text==='Ready'?'ready':'digit'):''
  if(!text)return
  // Restart the pop for each number.
  void flag.offsetWidth
  flag.classList.add('pop')
  audio?.cue(text==='Go'?'confirm':'tap')
}
// The normal race. It counts game time, so a pause holds it where it is.
export class RaceStart {
  left=-9
  get locked(){return this.left>0}
  arm(){this.left=COUNT+1}
  cancel(){this.left=-9}
  // True on the step that starts the race.
  tick(seconds){
    if(this.left<-2)return false
    const held=this.left>0
    this.left-=Math.min(.4,Math.max(0,seconds))
    return held&&this.left<=0
  }
  get text(){return this.left<-2?'':countText(this.left)}
}
