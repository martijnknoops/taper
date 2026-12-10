declare module 'svg-to-pdfkit' {
  // Minimal typing for https://github.com/alafr/SVG-to-PDFKit
  const SVGtoPDF: (doc: PDFKit.PDFDocument, svg: string, x: number, y: number, options?: Record<string, unknown>) => void;
  export default SVGtoPDF;
}
