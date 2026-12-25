/* A small QR code maker, written for this app so nothing has to be downloaded.
   It makes one size only: version 4 (33 by 33 squares) at the lowest error
   correction, in byte mode, which holds up to 78 characters. That is enough
   for a join link. Works in the browser (window.MafiaQR) and in Node. */
(function (root) {
  'use strict';

  var SIZE = 33, DATA = 80, ECC = 20, MAX = 78;

  /* Reed-Solomon over GF(256), the error correction QR codes use. */
  var EXP = [], LOG = [];
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function eccFor(data) {
    var gen = [1], i, j;
    for (i = 0; i < ECC; i++) {
      var next = [];
      for (j = 0; j <= gen.length; j++) next[j] = (j < gen.length ? mul(gen[j], EXP[i]) : 0) ^ (j > 0 ? gen[j - 1] : 0);
      gen = next;
    }
    // gen holds the generator, lowest power first; divide the data by it.
    var rem = [];
    for (i = 0; i < ECC; i++) rem[i] = 0;
    data.forEach(function (b) {
      var f = b ^ rem.shift();
      rem.push(0);
      for (j = 0; j < ECC; j++) rem[j] ^= mul(gen[ECC - 1 - j], f);
    });
    return rem;
  }

  function utf8(text) {
    var out = [], s = unescape(encodeURIComponent(text));
    for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function codewords(bytes) {
    var bits = [];
    function put(v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); }
    put(4, 4);               // byte mode
    put(bytes.length, 8);
    bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, DATA * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      data.push(v);
    }
    for (var pad = 0xEC; data.length < DATA; pad ^= 0xEC ^ 0x11) data.push(pad);
    return data.concat(eccFor(data));
  }

  var MASKS = [
    function (x, y) { return (x + y) % 2 === 0; },
    function (x, y) { return y % 2 === 0; },
    function (x, y) { return x % 3 === 0; },
    function (x, y) { return (x + y) % 3 === 0; },
    function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; },
    function (x, y) { return (x * y) % 2 + (x * y) % 3 === 0; },
    function (x, y) { return ((x * y) % 2 + (x * y) % 3) % 2 === 0; },
    function (x, y) { return ((x + y) % 2 + (x * y) % 3) % 2 === 0; }
  ];

  /* The fixed parts: three corner squares, the small square, the timing lines. */
  function blank() {
    var m = [], fn = [], x, y;
    for (y = 0; y < SIZE; y++) { m[y] = []; fn[y] = []; for (x = 0; x < SIZE; x++) { m[y][x] = 0; fn[y][x] = false; } }
    function set(x, y, v) { if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) { m[y][x] = v ? 1 : 0; fn[y][x] = true; } }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    }
    for (var i = 0; i < SIZE; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    finder(3, 3); finder(SIZE - 4, 3); finder(3, SIZE - 4);
    for (y = -2; y <= 2; y++) for (x = -2; x <= 2; x++) set(26 + x, 26 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    return { m: m, fn: fn, set: set };
  }

  function format(q, mask) {
    var data = (1 << 3) | mask, rem = data, i; // 1 = lowest error correction
    for (i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    var bits = ((data << 10) | rem) ^ 0x5412;
    function bit(n) { return (bits >>> n) & 1; }
    for (i = 0; i <= 5; i++) q.set(8, i, bit(i));
    q.set(8, 7, bit(6)); q.set(8, 8, bit(7)); q.set(7, 8, bit(8));
    for (i = 9; i < 15; i++) q.set(14 - i, 8, bit(i));
    for (i = 0; i < 8; i++) q.set(SIZE - 1 - i, 8, bit(i));
    for (i = 8; i < 15; i++) q.set(8, SIZE - 15 + i, bit(i));
    q.set(8, SIZE - 8, 1);
  }

  /* How hard a pattern is to read: lower is better. The four standard tests. */
  function penalty(m) {
    var score = 0, dark = 0, x, y, k;
    function line(get) {
      var run = 1, hist = 0;
      for (var i = 0; i < SIZE; i++) {
        hist = ((hist << 1) | get(i)) & 0x7FF;
        if (i >= 10 && (hist === 0x5D || hist === 0x5D0)) score += 40; // looks like a corner square
        if (i > 0 && get(i) === get(i - 1)) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else run = 1;
      }
    }
    for (y = 0; y < SIZE; y++) (function (y) { line(function (i) { return m[y][i]; }); })(y);
    for (x = 0; x < SIZE; x++) (function (x) { line(function (i) { return m[i][x]; }); })(x);
    for (y = 0; y < SIZE; y++) for (x = 0; x < SIZE; x++) {
      dark += m[y][x];
      if (x + 1 < SIZE && y + 1 < SIZE && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
    }
    k = Math.floor(Math.abs(dark * 20 - SIZE * SIZE * 10) / (SIZE * SIZE));
    return score + k * 10;
  }

  /* Returns { size, rows, mask } where rows[y][x] is 1 for a dark square, or null
     if the text is too long. forceMask is for testing. */
  function make(text, forceMask) {
    var bytes = utf8(text);
    if (bytes.length > MAX) return null;
    var words = codewords(bytes);
    var best = null;
    for (var mask = 0; mask < 8; mask++) {
      if (forceMask !== undefined && mask !== forceMask) continue;
      var q = blank();
      format(q, mask); // reserves the format squares before the data is laid
      var i = 0;
      for (var right = SIZE - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < SIZE; vert++) {
          for (var j = 0; j < 2; j++) {
            var x = right - j;
            var y = ((right + 1) & 2) === 0 ? SIZE - 1 - vert : vert;
            if (q.fn[y][x]) continue;
            var bit = i < words.length * 8 ? (words[i >>> 3] >>> (7 - (i & 7))) & 1 : 0;
            i++;
            q.m[y][x] = bit ^ (MASKS[mask](x, y) ? 1 : 0);
          }
        }
      }
      var p = penalty(q.m);
      if (!best || p < best.p) best = { p: p, rows: q.m, mask: mask };
    }
    return { size: SIZE, rows: best.rows, mask: best.mask };
  }

  /* An SVG picture of the code: always black on white, with the quiet border scanners need. */
  function svg(text) {
    var q = make(text);
    if (!q) return '';
    var edge = 4, d = '';
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.rows[y][x]) d += 'M' + (x + edge) + ' ' + (y + edge) + 'h1v1h-1z';
    var n = q.size + edge * 2;
    return '<svg class="qr" viewBox="0 0 ' + n + ' ' + n + '" role="img" aria-label="QR code to join this room" shape-rendering="crispEdges">' +
      '<rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  var api = { make: make, svg: svg, MAX: MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MafiaQR = api;
})(typeof window !== 'undefined' ? window : globalThis);
