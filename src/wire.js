// The room's radio. Live rooms use Supabase Realtime broadcast channels, so no
// database table is read or written. Add #local to the address to test between
// tabs of one browser without a server.
let client,config
async function realtime(){
  if(client)return client
  config??=fetch('/api/config',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
  const c=await config
  if(!c?.url||!c?.key){config=null;throw Error('setup')}
  turn=c.turn
  const {RealtimeClient}=await import('@supabase/realtime-js')
  return client=new RealtimeClient(c.url.replace(/\/$/,'')+'/realtime/v1',{params:{apikey:c.key,eventsPerSecond:20}})
}
// An optional relay for voice chat, for networks that block direct lines.
let turn
export const relay=()=>turn
export const isLocal=()=>/(^#|&)local\b/.test(location.hash)

export class Wire{
  constructor(name,receive){this.name='jj-'+name;this.receive=receive}
  async open(){
    if(isLocal()){
      this.tab=new BroadcastChannel(this.name)
      this.tab.onmessage=e=>this.receive(e.data)
      return this
    }
    const c=await realtime()
    if(this.closed)return this
    const ch=this.channel=c.channel(this.name,{config:{broadcast:{self:false,ack:false}}})
    ch.on('broadcast',{event:'m'},({payload})=>this.receive(payload))
    await new Promise((ok,bad)=>{
      const timer=setTimeout(()=>bad(Error('network')),9000)
      ch.subscribe(state=>{
        if(state==='SUBSCRIBED'){clearTimeout(timer);ok()}
        else if(state==='CHANNEL_ERROR'||state==='TIMED_OUT'){clearTimeout(timer);bad(Error('network'))}
      })
    })
    return this
  }
  send(data){
    try{
      if(this.tab)this.tab.postMessage(data)
      else if(this.channel?.state==='joined')this.channel.send({type:'broadcast',event:'m',payload:data})
    }catch{}
  }
  close(){
    this.closed=true
    this.tab?.close()
    if(this.channel)try{client.removeChannel(this.channel)}catch{}
    this.tab=this.channel=null
  }
}
