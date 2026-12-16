import { DecodeError } from '../../domain/decode.ts';

/** Base64 of the UTF-8 bytes; `btoa` alone fails for anything beyond Latin-1, such as Hebrew. */
export function encodeBase64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Inverse of `encodeBase64`. GitHub wraps the text in lines. Invalid data is an error. */
export function decodeBase64(base64: string): string {
  try {
    const binary = atob(base64.replace(/\s/g, ''));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new DecodeError('content', 'is not UTF-8 text');
  }
}
