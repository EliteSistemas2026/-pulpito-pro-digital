declare module 'mammoth/mammoth.browser' {
  export interface Message {
    type: 'warning' | 'error'
    message: string
  }
  export interface Image {
    contentType: string
    read(encoding: 'base64'): Promise<string>
  }
  export interface Conversion {
    value: string
    messages: Message[]
  }
  export function convertToHtml(
    input: { arrayBuffer: ArrayBuffer } | { buffer: Buffer },
    options?: {
      styleMap?: string[]
      convertImage?: (image: Image) => Promise<{ src: string; alt?: string }>
    },
  ): Promise<Conversion>
  export const images: {
    imgElement(fn: (image: Image) => Promise<{ src: string; alt?: string }>): (image: Image) => Promise<{ src: string; alt?: string }>
  }
  const mammoth: {
    convertToHtml: typeof convertToHtml
    images: typeof images
  }
  export default mammoth
}
