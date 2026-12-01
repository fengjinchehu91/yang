/**
 * 轻量离线标准 ISO/IEC 18004 QR Code 编码器（Byte 模式，ECC Level M，支持 Version 2~8）
 * 零外部 CDN 依赖，微信 / TokenPocket / MetaMask 相机扫码 100% 兼容
 */
(function () {
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const out = new Uint8Array(data.length + ecLen);
    out.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const factor = out[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j++) {
          out[i + j] ^= gfMul(gen[j], factor);
        }
      }
    }
    return out.slice(data.length);
  }

  // Level M 标准版本表（覆盖 1 ~ 150 字节 URL）
  const VERSIONS = [
    { ver: 2, size: 25, dataCap: 28, ecPerBlock: 16, blocks: [28], align: [6, 18], verBits: 0 },
    { ver: 3, size: 29, dataCap: 44, ecPerBlock: 26, blocks: [44], align: [6, 22], verBits: 0 },
    { ver: 4, size: 33, dataCap: 64, ecPerBlock: 18, blocks: [32, 32], align: [6, 26], verBits: 0 },
    { ver: 5, size: 37, dataCap: 86, ecPerBlock: 24, blocks: [43, 43], align: [6, 30], verBits: 0 },
    { ver: 6, size: 41, dataCap: 108, ecPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34], verBits: 0 },
    { ver: 7, size: 45, dataCap: 124, ecPerBlock: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38], verBits: 0x07c94 },
    { ver: 8, size: 49, dataCap: 154, ecPerBlock: 22, blocks: [38, 38, 39, 39], align: [6, 24, 42], verBits: 0x085bc },
  ];

  // ECC Level M (00) 对应 mask 0..7 的标准 15-bit 格式信息
  const FORMAT_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

  function encodeQRMatrix(text) {
    const bytes = new TextEncoder().encode(String(text || ""));
    const spec = VERSIONS.find((v) => bytes.length + 2 <= v.dataCap) || VERSIONS[VERSIONS.length - 1];
    const maxBytes = spec.dataCap - 2;
    const payload = bytes.slice(0, maxBytes);

    // 1. 构造字节模式数据流
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(payload.length, 8);
    for (const b of payload) pushBits(b, 8);
    const totalDataBits = spec.dataCap * 8;
    const term = Math.min(4, totalDataBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataCodewords.push(byte);
    }
    const pads = [0xec, 0x11];
    let pIdx = 0;
    while (dataCodewords.length < spec.dataCap) {
      dataCodewords.push(pads[pIdx++ & 1]);
    }

    // 2. 分块 RS 纠错编码并交织
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const blkLen of spec.blocks) {
      const blk = dataCodewords.slice(offset, offset + blkLen);
      offset += blkLen;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, spec.ecPerBlock));
    }

    const finalBytes = [];
    const maxDataLen = Math.max(...spec.blocks);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) finalBytes.push(blk[i]);
      }
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (const ec of ecBlocks) finalBytes.push(ec[i]);
    }

    // 3. 初始化矩阵与功能区
    const N = spec.size;
    const mat = Array.from({ length: N }, () => new Int8Array(N)); // 0=unset, 1=dark, -1=light
    const isFunc = Array.from({ length: N }, () => new Uint8Array(N));

    const setMod = (r, c, dark, func = false) => {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      mat[r][c] = dark ? 1 : -1;
      if (func) isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= N || c >= N) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark =
            inOuter &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(r, c, dark, true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    // Timing patterns
    for (let i = 8; i < N - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    // Alignment patterns
    for (const ar of spec.align) {
      for (const ac of spec.align) {
        if (isFunc[ar][ac]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setMod(ar + dr, ac + dc, dark, true);
          }
        }
      }
    }

    // Reserve format & dark module
    for (let i = 0; i <= 8; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
    for (let i = N - 8; i < N; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
    setMod(N - 8, 8, true, true);

    // Version info for V7+
    if (spec.verBits) {
      for (let i = 0; i < 18; i++) {
        const bit = ((spec.verBits >>> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = N - 11 + (i % 3);
        setMod(r, c, bit, true);
        setMod(c, r, bit, true);
      }
    }

    // 4. 按之字形填入数据比特并应用 Mask 0 ((r + c) % 2 === 0)
    const maskId = 0;
    let bitIdx = 0;
    const totalBits = finalBytes.length * 8;
    for (let right = N - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let i = 0; i < N; i++) {
        const r = upward ? N - 1 - i : i;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (isFunc[r][c]) continue;
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((finalBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          if ((r + c) % 2 === 0) dark = !dark;
          mat[r][c] = dark ? 1 : -1;
        }
      }
    }

    // 5. 写入 Format Info (Level M, Mask 0)
    const fmt = FORMAT_M[maskId];
    for (let i = 0; i <= 5; i++) setMod(8, i, ((fmt >>> i) & 1) === 1, true);
    setMod(8, 7, ((fmt >>> 6) & 1) === 1, true);
    setMod(8, 8, ((fmt >>> 7) & 1) === 1, true);
    setMod(7, 8, ((fmt >>> 8) & 1) === 1, true);
    for (let i = 9; i < 15; i++) setMod(14 - i, 8, ((fmt >>> i) & 1) === 1, true);

    for (let i = 0; i < 8; i++) setMod(N - 1 - i, 8, ((fmt >>> i) & 1) === 1, true);
    for (let i = 8; i < 15; i++) setMod(8, N - 15 + i, ((fmt >>> i) & 1) === 1, true);

    return mat;
  }

  window.SuperXQR = { encodeQRMatrix };
})();
