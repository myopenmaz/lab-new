// Keep every request well below the smallest Cloudflare Workers request-body tier.
// R2 multipart requires at least 5 MiB for every part except the final one.
export const PART_BYTES = 8 * 1024 * 1024;
export const DEFAULT_MAX_PDF_MB = 512;

export function maxPdfBytes() {
  const configured = Number(process.env.CBC_MAX_PDF_MB || DEFAULT_MAX_PDF_MB);
  // CBC policy may be lowered, but cannot exceed the operational ceiling without review.
  const mb = Number.isFinite(configured) && configured >= 8 && configured <= 2048
    ? configured : DEFAULT_MAX_PDF_MB;
  return Math.floor(mb * 1024 * 1024);
}

export function expectedPartBytes(size: number, partNumber: number) {
  const count = Math.ceil(size / PART_BYTES);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > count) return 0;
  return Math.min(PART_BYTES, size - (partNumber - 1) * PART_BYTES);
}
