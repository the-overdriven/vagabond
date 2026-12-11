'use strict'

// Presentation only: never advance the game RNG or mutate saved world state.
const LocalAI = (() => {
  const model = 'Hermes-3-Llama-3.2-3B-q4f16_1-MLC'
  let worker = null, consent = null, pending = null, sequence = 0
  let status = 'Preparing local AI…'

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
    if (consent === null) consent = window.confirm('Enable experimental local AI? The first use downloads a large language model (roughly 2 GB) and may use substantial memory. No game data is sent to an AI service. Continue?')
    if (!consent) return false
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
          if (data.type === 'progress') {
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
      pending = {id, progress, done}
      progress(status)
      const messages = Array.isArray(prompt) ? prompt : [{role:"user", content:prompt}]
      worker.postMessage({id, model, messages, options})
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
