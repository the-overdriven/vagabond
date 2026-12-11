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
      self.postMessage({type:'progress',text:'Thinking…'})
      const {systemPrompt, ...options} = request.options
      const messages = systemPrompt ? [{role:'system',content:systemPrompt},{role:'user',content:request.prompt}] : [{role:'user',content:request.prompt}]
      const reply = await engine.chat.completions.create({messages,...options})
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
