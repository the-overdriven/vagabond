// Keep the engine resident across conversations; serialize inference requests.
let enginePromise, latest, busy = false
self.onmessage = ({data}) => {
  latest = data
  if (!busy) void run()
}
async function run() {
  busy = true
  try {
    const model = latest.model
    enginePromise ||= (async () => {
      const {CreateMLCEngine} = await import('https://esm.run/@mlc-ai/web-llm@0.2.79')
      return CreateMLCEngine(model, {
        initProgressCallback: p => self.postMessage({type:'progress',text:`Preparing local AI… ${Math.round((p.progress || 0)*100)}%`})
      }, {context_window_size:2048})
    })()
    const engine = await enginePromise
    while (latest) {
      const request = latest
      latest = null
      self.postMessage({type:'progress',text:'Old Hunter is thinking…'})
      const reply = await engine.chat.completions.create({messages:[{role:'user',content:request.prompt}],temperature:0.6,top_p:0.9,max_tokens:256})
      const text = reply.choices?.[0]?.message?.content?.trim().replace(/\s+/g,' ')
      if (!text) throw Error('Empty dialogue')
      self.postMessage({type:'result',id:request.id,text})
    }
  } catch (error) {
    latest = null
    self.postMessage({type:'error',error:String(error?.message || error)})
  } finally { busy = false }
}
