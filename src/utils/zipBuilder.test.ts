import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZipArchive, computeCrc32 } from './zipBuilder';

test('computeCrc32 matches standard IEEE 802.3 CRC32 vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildZipArchive emits valid PKZIP local headers, central directory, and EOCD', () => {
  const encoder = new TextEncoder();
  const fileA = encoder.encode('hello-photo-1');
  const fileB = encoder.encode('hello-photo-2');
  const zip = buildZipArchive([
    { fileName: 'photo_1_Enhanced_2x.jpg', data: fileA },
    { fileName: 'photo_2_Enhanced_2x.jpg', data: fileB },
  ]);

  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // First Local File Header signature PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of Central Directory signature PK\x05\x06 at tail - 22
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  // Total entries count == 2
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);
});
