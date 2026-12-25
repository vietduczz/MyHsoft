import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export interface ExtractionProgress {
  stage: string
  percent: number
}

export async function extractTextFromPdf(
  file: File,
  onProgress?: (p: ExtractionProgress) => void,
): Promise<string> {
  onProgress?.({ stage: 'Đang nạp trình đọc PDF...', percent: 15 })
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

  const buffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: buffer }).promise
  const pages: string[] = []

  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.({
      stage: `Đang đọc trang ${i}/${pdf.numPages}...`,
      percent: 20 + Math.round((i / pdf.numPages) * 75),
    })
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const line = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    pages.push(line)
  }

  onProgress?.({ stage: 'Hoàn tất đọc PDF', percent: 100 })
  return pages.join('\n').trim()
}

export async function extractTextFromImage(
  file: File,
  onProgress?: (p: ExtractionProgress) => void,
): Promise<string> {
  onProgress?.({ stage: 'Đang tải bộ OCR Tiếng Việt + Anh...', percent: 10 })
  const Tesseract = await import('tesseract.js')
  const result = await Tesseract.recognize(file, 'vie+eng', {
    logger: (info) => {
      if (info.status === 'recognizing text' && typeof info.progress === 'number') {
        onProgress?.({
          stage: `Đang nhận diện chữ (${Math.round(info.progress * 100)}%)...`,
          percent: 25 + Math.round(info.progress * 70),
        })
      }
    },
  })
  onProgress?.({ stage: 'Hoàn tất nhận diện ảnh', percent: 100 })
  return result.data.text.trim()
}

export function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || '')
      const commaIdx = result.indexOf(',')
      resolve({
        base64: commaIdx >= 0 ? result.slice(commaIdx + 1) : result,
        mimeType: file.type || 'application/octet-stream',
      })
    }
    reader.onerror = () => reject(new Error('Không thể đọc file tải lên.'))
    reader.readAsDataURL(file)
  })
}
