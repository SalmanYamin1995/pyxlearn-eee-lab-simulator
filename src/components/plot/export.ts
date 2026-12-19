function download(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The chart as a standalone drawing, without the hover marks. */
function svgText(svg: SVGSVGElement): string {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.querySelector('[data-hover]')?.remove()
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  return new XMLSerializer().serializeToString(copy)
}

export const downloadCsv = (text: string) => download('graph.csv', new Blob([text], { type: 'text/csv;charset=utf-8' }))

export const downloadSvg = (svg: SVGSVGElement) =>
  download('graph.svg', new Blob([svgText(svg)], { type: 'image/svg+xml' }))

/** Rasterised at three times the size on screen, so it stays sharp in a report. */
export async function downloadPng(svg: SVGSVGElement, scale = 3): Promise<void> {
  const { width, height } = svg.viewBox.baseVal
  const image = new Image()
  const url = URL.createObjectURL(new Blob([svgText(svg)], { type: 'image/svg+xml' }))
  try {
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width * scale
    canvas.height = height * scale
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
    if (blob) download('graph.png', blob)
  } finally {
    URL.revokeObjectURL(url)
  }
}
