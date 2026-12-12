// Keep the engine resident across conversations; serialize inference requests.
let enginePromise, latest, busy = false
self.onmessage = ({data}) => {
  latest = data
  if (!busy) void run()
}
async function run() {
  busy = true
  try {
    while (latest && !latest.authorized) {
      const request = latest
      latest = null
      let cached = false
      try {
        const {hasModelInCache} = await import('https://esm.run/@mlc-ai/web-llm@0.2.79')
        cached = await hasModelInCache(request.model)
      } catch (error) { console.warn('[LocalAI] Cache check failed:', error) }
      if (!latest) self.postMessage({type:'consent',id:request.id,cached})
    }
    if (!latest) return
    const model = latest.model
    enginePromise ||= (async () => {
      const {CreateMLCEngine} = await import('https://esm.run/@mlc-ai/web-llm@0.2.79')
      return CreateMLCEngine(model, {
        initProgressCallback: p => self.postMessage({type:'progress',text:`Preparing local AI… ${Math.round((p.progress || 0)*100)}%`})
      }, {context_window_size:4096})
    })()
    const engine = await enginePromise
    while (latest) {
      const request = latest
      latest = null
      self.postMessage({type:'progress',text:'Thinking…'})
      const reply = await engine.chat.completions.create({messages:request.messages,...request.options})
      const raw = reply.choices?.[0]?.message?.content
      const text = raw?.trim().replace(/\s+/g,' ')
      if (!text) throw Error('Empty AI response')
      self.postMessage({type:'result',id:request.id,text,raw})
    }
  } catch (error) {
    latest = null
    self.postMessage({type:'error',error:String(error?.message || error)})
  } finally { busy = false }
}
