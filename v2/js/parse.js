import { T } from './i18n.js';
// 사용자가 연 3D 지도 파일 읽기: NPY, PLY, PCD, XYZ/CSV. 큰 파일은 조각내어 읽고 최대 1,200만 점만 쓴다.
const LIM = 12e6, SZ = { f4: 4, f8: 8, i1: 1, u1: 1, i2: 2, u2: 2, i4: 4, u4: 4, i8: 8, u8: 8 };
const get = { f4: (d, o) => d.getFloat32(o, true), f8: (d, o) => d.getFloat64(o, true), i1: (d, o) => d.getInt8(o), u1: (d, o) => d.getUint8(o), i2: (d, o) => d.getInt16(o, true), u2: (d, o) => d.getUint16(o, true), i4: (d, o) => d.getInt32(o, true), u4: (d, o) => d.getUint32(o, true) };

async function records(file, start, stride, n, off, type, on) {
  const step = Math.max(1, Math.ceil(n / LIM)), out = new Float32Array(Math.ceil(n / step) * 3), per = Math.max(1, Math.floor(32e6 / stride)); let k = 0;
  for (let a = 0; a < n; a += per) { const c = Math.min(per, n - a), d = new DataView(await file.slice(start + a * stride, start + (a + c) * stride).arrayBuffer()); for (let i = (step - a % step) % step; i < c; i += step) { const q = i * stride; if (q + stride > d.byteLength) break; const x = get[type[0]](d, q + off[0]), y = get[type[1]](d, q + off[1]), z = get[type[2]](d, q + off[2]); if (x === x && y === y && z === z && Math.abs(x) < 1e6) { out[k++] = x; out[k++] = y; out[k++] = z; } } on?.(Math.min(1, (a + c) / n)); await 0; }
  return out.slice(0, k);
}
async function text(file, start, cols, on, count = Infinity) { const t = await file.slice(start).text(), L = t.split(/\r?\n/), o = []; let n = 0; for (const l of L) { if (n >= count) break; const v = l.trim().split(/[\s,;]+/); const x = +v[cols[0]], y = +v[cols[1]], z = +v[cols[2]]; if (v.length > cols[2] && x === x && y === y && z === z && l.trim()) { o.push(x, y, z); } n++; } on?.(1); return Float32Array.from(o); }

export async function parse(file, on) {
  const ext = file.name.split('.').pop().toLowerCase(), head = new Uint8Array(await file.slice(0, 8192).arrayBuffer()), asc = new TextDecoder('latin1').decode(head);
  if (ext === 'npy') {
    if (asc.slice(1, 6) !== 'NUMPY') throw Error(T('NPY 파일이 아닙니다.')); const v = head[6], hl = v === 1 ? head[8] | head[9] << 8 : head[8] | head[9] << 8 | head[10] << 16 | head[11] << 24, s0 = (v === 1 ? 10 : 12), h = asc.slice(s0, s0 + hl), sh = h.match(/shape':\s*\((\d+),\s*(\d+)/), ty = h.match(/descr':\s*'[<|=]?(f4|f8)'/), fo = /fortran_order':\s*True/.test(h);
    if (!sh || !ty || fo || +sh[2] < 3) throw Error(T('x, y, z가 들어 있는 (점 수, 3 이상) 모양의 float 배열만 읽을 수 있습니다.')); const w = SZ[ty[1]], c = +sh[2]; return records(file, s0 + hl, w * c, +sh[1], [0, w, 2 * w], [ty[1], ty[1], ty[1]], on);
  }
  if (ext === 'ply') {
    const e = asc.indexOf('end_header'); if (!asc.startsWith('ply') || e < 0) throw Error(T('PLY 머리글을 읽지 못했습니다.')); const st = asc.indexOf('\n', e) + 1, h = asc.slice(0, e).split(/\r?\n/), T = { float: 'f4', float32: 'f4', double: 'f8', float64: 'f8', uchar: 'u1', uint8: 'u1', char: 'i1', int8: 'i1', short: 'i2', int16: 'i2', ushort: 'u2', uint16: 'u2', int: 'i4', int32: 'i4', uint: 'u4', uint32: 'u4' }; let n = 0, inV = false, o = 0; const P = {}, names = [];
    for (const l of h) { const t = l.trim().split(/\s+/); if (t[0] === 'element') { inV = t[1] === 'vertex'; if (inV) n = +t[2]; } if (t[0] === 'property' && inV) { P[t[2]] = [o, T[t[1]]]; names.push(t[2]); o += SZ[T[t[1]]]; } } if (!P.x || !P.y || !P.z) throw Error(T('PLY에 x, y, z가 없습니다.'));
    if (/format ascii/.test(asc)) return text(file, st, ['x', 'y', 'z'].map(k => names.indexOf(k)), on, n); if (/big_endian/.test(asc)) throw Error(T('big-endian PLY는 읽을 수 없습니다.')); return records(file, st, o, n, [P.x[0], P.y[0], P.z[0]], [P.x[1], P.y[1], P.z[1]], on);
  }
  if (ext === 'pcd') {
    const g = k => asc.match(new RegExp(`^${k} (.+)$`, 'm'))?.[1].trim().split(/\s+/), f = g('FIELDS'), s = g('SIZE'), ty = g('TYPE'), cn = g('COUNT') || f?.map(() => 1), n = +(g('POINTS')?.[0] || 0), d = asc.match(/^DATA (\S+)\r?\n/m); if (!f || !d) throw Error(T('PCD 머리글을 읽지 못했습니다.')); const st = asc.indexOf(d[0]) + d[0].length, ix = ['x', 'y', 'z'].map(k => f.indexOf(k)); if (ix.includes(-1)) throw Error(T('PCD에 x, y, z가 없습니다.'));
    if (d[1] === 'ascii') return text(file, st, ix, on); if (d[1] !== 'binary') throw Error(T('압축된 PCD(binary_compressed)는 읽을 수 없습니다. binary로 저장해 주세요.')); const off = []; let o = 0; f.forEach((_, i) => { off.push(o); o += s[i] * cn[i]; }); return records(file, st, o, n, ix.map(i => off[i]), ix.map(i => ty[i].toLowerCase() + s[i]), on);
  }
  if (['xyz', 'txt', 'csv'].includes(ext)) { if (file.size > 600e6) throw Error(T('글자로 된 파일은 600 MB까지 읽을 수 있습니다.')); return text(file, 0, [0, 1, 2], on); }
  throw Error(T('NPY, PLY, PCD, XYZ 파일을 열어 주세요.'));
}
