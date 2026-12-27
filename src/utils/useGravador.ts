import { useRef, useState } from "react"

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/** Grava áudio do microfone e entrega como dataURL quando a gravação para. */
export function useGravador(onAudio: (audioBase64: string, mimeType: string) => void, onErro: (mensagem: string) => void) {
  const [gravando, setGravando] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)

  const iniciar = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const audio = await blobToDataURL(new Blob(chunks, { type: recorder.mimeType }))
        onAudio(audio, (recorder.mimeType || "audio/webm").split(";")[0])
      }
      recorderRef.current = recorder
      recorder.start()
      setGravando(true)
    } catch {
      onErro("Não foi possível acessar o microfone")
    }
  }

  const parar = () => {
    recorderRef.current?.stop()
    setGravando(false)
  }

  return { gravando, iniciar, parar }
}
