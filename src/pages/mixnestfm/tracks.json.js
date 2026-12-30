// The MixNestFM song list. Every build reads the MP3s in public/mixnestfm/music,
// so adding a song means adding a file named "Artist - Title.mp3". Nothing else to edit.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const FOLDER = join(process.cwd(), 'public/mixnestfm/music');

const KBPS = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], // MPEG 1
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], // MPEG 2 and 2.5
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// The exact length of an MP3: the length of its audio frames added up.
// The player works out who's on from these lengths, so a rounded guess would drift.
export function mp3Seconds(b) {
  let p = 0;
  if (b.toString('latin1', 0, 3) === 'ID3') p = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  let seconds = 0;
  let first = true;
  while (p + 4 <= b.length) {
    const version = (b[p + 1] >> 3) & 3; // 3 = MPEG 1, 2 = MPEG 2, 0 = MPEG 2.5
    const kbps = KBPS[version === 3 ? 1 : 2][b[p + 2] >> 4];
    const rate = RATES[version]?.[(b[p + 2] >> 2) & 3];
    const isFrame = b[p] === 0xff && (b[p + 1] & 0xe6) === 0xe2 && kbps && rate;
    if (!isFrame) { p++; continue; }
    const samples = version === 3 ? 1152 : 576;
    const size = Math.floor((samples / 8) * kbps * 1000 / rate) + ((b[p + 2] >> 1) & 1);
    // Encoders often put a silent info frame first. It isn't part of the song.
    const info = first && /Xing|Info/.test(b.toString('latin1', p, p + 48));
    if (!info) seconds += samples / rate;
    first = false;
    p += size;
  }
  return Math.round(seconds * 100) / 100;
}

export function readTracks(folder = FOLDER) {
  const tracks = [];
  for (const file of readdirSync(folder)) {
    if (file.startsWith('.')) continue;
    const seconds = /\.mp3$/i.test(file) ? mp3Seconds(readFileSync(join(folder, file))) : 0;
    if (!seconds) { console.warn(`MixNestFM skipped "${file}": it isn't an MP3 it can read.`); continue; }
    const name = file.replace(/\.mp3$/i, '').normalize('NFC');
    const cut = name.indexOf(' - ');
    tracks.push({
      file,
      artist: cut < 0 ? '' : name.slice(0, cut).trim(),
      title: (cut < 0 ? name : name.slice(cut + 3)).trim(),
      seconds,
    });
  }
  // By title, so one artist's songs don't all play in a row
  return tracks.sort((a, b) => a.title.localeCompare(b.title, 'en') || a.file.localeCompare(b.file, 'en'));
}

export const GET = () => new Response(JSON.stringify(readTracks()));
