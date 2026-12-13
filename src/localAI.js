'use strict'

// Presentation only: never advance the game RNG or mutate saved world state.
const LocalAI = (() => {
  const model = 'Hermes-3-Llama-3.2-3B-q4f16_1-MLC'
  let worker = null, consent = null, pending = null, sequence = 0
  let status = 'Preparing local AI…'

  const consentKey = 'vagabond.localAI.enabled'
  try { if (localStorage.getItem(consentKey) === 'true') consent = true } catch {}
  function rememberConsent() {
    consent = true
    try { localStorage.setItem(consentKey, 'true') } catch {}
  }

  function cancel() {
    // Detach the conversation, not the model download or resident engine.
    pending = null
  }

  function mobileDevice() {
    return navigator.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || window.matchMedia?.('(pointer: coarse)')?.matches === true
  }

  function generate(prompt, options, progress, done) {
    cancel()
    if (mobileDevice()) return false
    if (!navigator.gpu || typeof Worker === 'undefined') {
      console.warn('[LocalAI] Local AI unavailable', {webGPU:!!navigator.gpu, secureContext:window.isSecureContext})
      return false
    }
    if (consent === false) return false
    try {
      if (!worker) {
        status = 'Preparing local AI…'
        const active = new Worker(new URL('src/localAIWorker.js', document.baseURI), {type:'module'})
        worker = active
        const fail = error => {
          if (worker !== active) return
          console.warn('[LocalAI] Local AI failed:', error)
          const request = pending
          pending = null
          active.terminate()
          worker = null
          request?.done(null)
        }
        active.onmessage = ({data}) => {
          if (worker !== active) return
          if (data.type === 'consent') {
            if (pending?.id !== data.id) return
            if (data.cached || consent === true) rememberConsent()
            else if (consent === null && window.confirm('Enable experimental local AI? The first use downloads a large language model (roughly 2 GB) and may use substantial memory. No game data is sent to an AI service. Continue?')) rememberConsent()
            else consent = false
            if (!consent) { const request = pending; pending = null; request.done(null); return }
            active.postMessage({...pending.payload, authorized:true})
          } else if (data.type === 'progress') {
            status = data.text
            pending?.progress(status)
          } else if (data.type === 'error') fail(data.error)
          else if (data.type === 'result') {
            console.log('[LocalAI] Raw response:', data.id, data.raw)
            if (pending?.id !== data.id) return
            const request = pending
            pending = null
            request.done(data.text)
          }
        }
        active.onerror = event => fail(event.message)
        active.onmessageerror = () => fail('Worker message could not be decoded')
      }
      const id = ++sequence
      const {systemPrompt, ...generationOptions} = options
      const messages = Array.isArray(prompt) ? [...prompt] : [...(systemPrompt ? [{role:'system',content:systemPrompt}] : []), {role:'user',content:prompt}]
      const reputation = WanderingTravellers.reputationPoints()
      if (reputation >= 5) {
        const standing = reputation > 10
          ? 'The traveler is famous and well liked in these lands.'
          : 'The traveler is well liked in these lands.'
        const guidance = standing + ' Let their standing shape your tone without inventing their deeds.'
        const system = messages[0]?.role === 'system' ? messages.shift() : null
        messages.unshift({role:'system',content:system ? system.content + '\n\n' + guidance : guidance})
      }
      const payload = {id, model, messages, options:generationOptions, authorized:consent === true}
      pending = {id, progress, done, payload}
      progress(status)
      worker.postMessage(payload)
      console.log('[LocalAI] Full prompt:', id, messages)
      return true
    } catch (error) {
      console.warn('[LocalAI] Could not start local AI:', error)
      pending = null
      worker?.terminate()
      worker = null
      return false
    }
  }
  return {generate, cancel}
})()
