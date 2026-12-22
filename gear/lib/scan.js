import jsQR from 'jsqr'

export async function watchCamera(video, onText) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot open the camera. Type the code instead.')
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' } },
  })
  video.srcObject = stream
  await video.play()

  let stopped = false
  let last = ''
  const Detector = globalThis.BarcodeDetector
  let detector = null
  if (Detector) {
    try {
      detector = new Detector({ formats: ['qr_code'] })
    } catch {
      detector = null
    }
  }
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })

  const tick = async () => {
    if (stopped) return
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        let value = ''
        if (detector) {
          const codes = await detector.detect(video)
          value = codes[0]?.rawValue || ''
        }
        if (!value && ctx) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
          value = jsQR(image.data, image.width, image.height)?.data || ''
        }
        if (value && value !== last) {
          last = value
          onText(value)
        }
      } catch {
        detector = null
      }
    }
    if (!stopped) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  return () => {
    stopped = true
    stream.getTracks().forEach((track) => track.stop())
    video.srcObject = null
  }
}
