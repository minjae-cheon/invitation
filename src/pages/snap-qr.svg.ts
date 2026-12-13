import type { APIRoute } from 'astro'
import QRCode from 'qrcode'

// Printable code for the reception tables. Always target the deployed site.
export const GET: APIRoute = async ({ site }) => {
  const url = new URL('/invitation/snap/', site)
  const code = await QRCode.toString(url.href, {
    type: 'svg',
    errorCorrectionLevel: 'Q',
    margin: 4,
    color: { dark: '#253721', light: '#ffffff' },
  })
  return new Response(code, { headers: { 'Content-Type': 'image/svg+xml' } })
}
