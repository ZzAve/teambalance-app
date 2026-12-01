import { receiptTotal } from './receipt-total'

const OCR_PATH = `${import.meta.env.BASE_URL}ocr`
const LANGUAGES = ['nld', 'eng']
const READING_EDGE = 2000
const MAX_ENLARGEMENT = 2.5

export async function readReceiptTotal(receipt: Blob): Promise<number | null> {
  const [{ createWorker }, image] = await Promise.all([import('tesseract.js'), enlarged(receipt)])
  const worker = await createWorker(LANGUAGES, 1, {
    workerPath: `${OCR_PATH}/worker.min.js`,
    corePath: OCR_PATH,
    langPath: OCR_PATH,
  })
  try {
    const { data } = await worker.recognize(image)
    return receiptTotal(data.text)
  } finally {
    await worker.terminate()
  }
}

async function enlarged(photo: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(photo)
  const scale = Math.min(MAX_ENLARGEMENT, Math.max(1, READING_EDGE / Math.max(bitmap.width, bitmap.height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}
