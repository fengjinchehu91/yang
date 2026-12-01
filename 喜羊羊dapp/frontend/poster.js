/**
 * SuperX AI · 喜羊羊 1080×1920 高清专属邀请海报动态生成器
 * - 1:1 复刻已批准的暖奶油 + 深祖母绿 + 香槟金视觉设计
 * - 根据每个用户的自定义头像、自定义昵称、实时 V0~V6 星级等级、钱包地址与专属二维码实时合成
 */
(function () {
  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawCircleImage(ctx, img, cx, cy, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (img) {
      const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const sx = ((img.naturalWidth || img.width) - minSide) / 2;
      const sy = ((img.naturalHeight || img.height) - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, cx - r, cy - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = "#0a3f2c";
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  function levelBadgeLabel(level, levelName) {
    const lv = Number(level || 0);
    const titles = {
      0: "V0 算力节点",
      1: "V1 启航节点",
      2: "V2 精英节点",
      3: "V3 荣耀节点",
      4: "V4 领航节点",
      5: "V5 巨鲸节点",
      6: "V6 至尊节点",
    };
    return titles[lv] || `${levelName || "V0"} 算力节点`;
  }

  async function renderInvitePoster(canvas, { nickname, maskedAddress, avatarSrc, level, levelName, inviteLink }) {
    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // 1. 整体暖奶油白底
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#fbf7ef");
    bgGrad.addColorStop(1, "#f6efe1");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. 加载用户上传的品牌喜羊羊原图与用户自定义头像
    const bust = `?v=${Date.now()}`;
    const [brandSheepImg, userImg] = await Promise.all([
      loadImage("/assets/sheep_brand.jpg" + bust),
      loadImage((avatarSrc || "/assets/sheep_brand.jpg") + (avatarSrc && avatarSrc.startsWith("data:") ? "" : bust)),
    ]);

    // 顶部深祖母绿鎏金弧形视觉区（彻底零接缝、100% 矢量清晰）
    const headerH = 650;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, headerH - 46);
    ctx.quadraticCurveTo(W * 0.5, headerH + 38, 0, headerH - 46);
    ctx.closePath();
    const topGrad = ctx.createLinearGradient(0, 0, W, headerH);
    topGrad.addColorStop(0, "#05261a");
    topGrad.addColorStop(0.55, "#0b4731");
    topGrad.addColorStop(1, "#062e20");
    ctx.fillStyle = topGrad;
    ctx.fill();

    // 柔和香槟金光晕与星点
    const glow = ctx.createRadialGradient(W * 0.76, headerH * 0.48, 30, W * 0.76, headerH * 0.48, 340);
    glow.addColorStop(0, "rgba(247, 210, 122, 0.28)");
    glow.addColorStop(1, "rgba(247, 210, 122, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, headerH + 40);

    // 底部极细鎏金弧线装饰
    ctx.beginPath();
    ctx.moveTo(0, headerH - 48);
    ctx.quadraticCurveTo(W * 0.5, headerH + 36, W, headerH - 48);
    ctx.strokeStyle = "rgba(247, 210, 122, 0.65)";
    ctx.lineWidth = 4;
    ctx.stroke();

    // 左侧品牌标题排版
    const tx = 86;
    roundRect(ctx, tx, 114, 412, 54, 27);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(247, 210, 122, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#f7d27a";
    ctx.font = '800 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText("SINGAPORE COMPUTE · BSC", tx + 28, 150);

    const brandTitleGrad = ctx.createLinearGradient(tx, 215, tx, 295);
    brandTitleGrad.addColorStop(0, "#fff6d6");
    brandTitleGrad.addColorStop(0.55, "#f3cc73");
    brandTitleGrad.addColorStop(1, "#c89638");
    ctx.fillStyle = brandTitleGrad;
    ctx.font = '900 72px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("SuperX AI", tx, 258);
    ctx.fillText("喜羊羊", tx, 346);

    ctx.fillStyle = "#d9efe1";
    ctx.font = '700 28px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("BSC 链上通缩飞轮", tx, 414);
    ctx.fillStyle = "#f7d27a";
    ctx.font = '800 28px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("2% 税满 10 BNB 自动拉盘", tx, 458);

    // 右侧直接无损融合用户上传的超萌大眼喜羊羊原图（纯黑底用 lighten 融合完美消失！）
    if (brandSheepImg) {
      ctx.save();
      ctx.globalCompositeOperation = "lighten";
      const sSize = 460;
      ctx.drawImage(brandSheepImg, W - sSize - 42, 118, sSize, sSize);
      ctx.restore();
    }
    ctx.restore();

    const logoImg = brandSheepImg;

    // 3. 四周香槟金细线外框
    ctx.save();
    roundRect(ctx, 32, 32, W - 64, H - 64, 34);
    ctx.strokeStyle = "rgba(214, 174, 96, 0.72)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // 4. 个人专属荣耀名片卡片（动态渲染每个人的头像、昵称、实时等级、钱包地址）
    const cardX = 82;
    const cardW = W - 164;
    const profY = 694;
    const profH = 264;

    ctx.save();
    ctx.shadowColor = "rgba(60, 45, 10, 0.08)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRect(ctx, cardX, profY, cardW, profH, 28);
    ctx.fillStyle = "#fffdf8";
    ctx.fill();
    ctx.restore();

    roundRect(ctx, cardX, profY, cardW, profH, 28);
    ctx.strokeStyle = "#dfd2b8";
    ctx.lineWidth = 3;
    ctx.stroke();

    // 内层淡金描边
    roundRect(ctx, cardX + 10, profY + 10, cardW - 20, profH - 20, 22);
    ctx.strokeStyle = "rgba(231, 181, 74, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 圆形亮金光环用户头像
    const avCx = cardX + 140;
    const avCy = profY + profH / 2;
    const avR = 88;
    const ringGrad = ctx.createLinearGradient(avCx - avR, avCy - avR, avCx + avR, avCy + avR);
    ringGrad.addColorStop(0, "#fff2bd");
    ringGrad.addColorStop(0.5, "#e7b54a");
    ringGrad.addColorStop(1, "#b9852a");
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR + 8, 0, Math.PI * 2);
    ctx.fillStyle = ringGrad;
    ctx.fill();
    drawCircleImage(ctx, userImg || logoImg, avCx, avCy, avR);

    // 昵称 + 星级等级胶囊
    const infoX = cardX + 266;
    const displayName = (nickname && nickname.trim()) || maskedAddress || "喜羊羊节点";
    ctx.fillStyle = "#0a3f2c";
    ctx.font = '900 46px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    const maxNameW = 340;
    let shownName = displayName;
    while (ctx.measureText(shownName).width > maxNameW && shownName.length > 2) {
      shownName = shownName.slice(0, -1);
    }
    if (shownName !== displayName) shownName += "…";
    ctx.fillText(shownName, infoX, profY + 104);

    // 等级金色胶囊
    const badgeText = levelBadgeLabel(level, levelName);
    ctx.font = '800 26px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    const badgeW = Math.min(220, ctx.measureText(badgeText).width + 42);
    const badgeX = Math.min(cardX + cardW - badgeW - 28, infoX + ctx.measureText(shownName).width + 18);
    const badgeY = profY + 64;
    const pillGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + 50);
    pillGrad.addColorStop(0, "#f9dc8b");
    pillGrad.addColorStop(1, "#dfad43");
    roundRect(ctx, badgeX, badgeY, badgeW, 50, 25);
    ctx.fillStyle = pillGrad;
    ctx.fill();
    ctx.fillStyle = "#3b2a06";
    ctx.textAlign = "center";
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 34);
    ctx.textAlign = "left";

    // 钱包地址 + 邀请语
    ctx.fillStyle = "#5a6760";
    ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(maskedAddress || "0x7a9f...9f2e", infoX, profY + 158);

    ctx.fillStyle = "#1d2a23";
    ctx.font = '700 28px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("诚邀您加入喜羊羊全球算力协议", infoX, profY + 210);

    // 5. 三大核心权益精致卡片（浅薄荷绿到浅米金渐变）
    const features = [
      {
        icon: "3×",
        title: "算力 3 倍金本位",
        desc: "200 U 起投 · 日化 1% · 60% 买币黑洞销毁",
      },
      {
        icon: "4%",
        title: "4% 直推 USDT 秒到",
        desc: "V1~V6 极差 4%~24% · 平级 2% 均分",
      },
      {
        icon: "LP",
        title: "USDT 一键组 LP 滚存",
        desc: "200 U 起步 · 钱包自持 · 每日分 50% USDT",
      },
    ];

    features.forEach((f, idx) => {
      const fy = 1026 + idx * 198;
      const fh = 166;
      const fGrad = ctx.createLinearGradient(cardX, fy, cardX + cardW, fy);
      fGrad.addColorStop(0, "#e6f3ec");
      fGrad.addColorStop(0.52, "#f7f5ea");
      fGrad.addColorStop(1, "#fbeef3".replace("#fbeef3", "#fdf1d7"));

      ctx.save();
      ctx.shadowColor = "rgba(60, 45, 10, 0.05)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      roundRect(ctx, cardX, fy, cardW, fh, 26);
      ctx.fillStyle = fGrad;
      ctx.fill();
      ctx.restore();

      roundRect(ctx, cardX, fy, cardW, fh, 26);
      ctx.strokeStyle = "#dfd2b8";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 左侧圆章图标
      const icX = cardX + 94;
      const icY = fy + fh / 2;
      const icGrad = ctx.createLinearGradient(icX - 44, icY - 44, icX + 44, icY + 44);
      icGrad.addColorStop(0, "#f7d27a");
      icGrad.addColorStop(1, "#c89638");
      ctx.beginPath();
      ctx.arc(icX, icY, 44, 0, Math.PI * 2);
      ctx.fillStyle = icGrad;
      ctx.fill();

      ctx.fillStyle = "#062e20";
      ctx.font = '900 32px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(f.icon, icX, icY + 11);
      ctx.textAlign = "left";

      // 文案
      ctx.fillStyle = "#0a3f2c";
      ctx.font = '900 42px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(f.title, cardX + 172, fy + 74);

      ctx.fillStyle = "#3c4b43";
      ctx.font = '600 28px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(f.desc, cardX + 172, fy + 126);
    });

    // 6. 底部深祖母绿圆角扫码横幅 + 真实可扫二维码
    const footX = 56;
    const footW = W - 112;
    const footY = 1656;
    const footH = 198;
    const footGrad = ctx.createLinearGradient(footX, footY, footX + footW, footY + footH);
    footGrad.addColorStop(0, "#0b4631");
    footGrad.addColorStop(1, "#062a1d");
    roundRect(ctx, footX, footY, footW, footH, 99);
    ctx.fillStyle = footGrad;
    ctx.fill();
    ctx.strokeStyle = "rgba(247, 210, 122, 0.55)";
    ctx.lineWidth = 3;
    ctx.stroke();

    // 白色圆角二维码卡片（略微突出底部横幅，视觉更有立体感）
    const qrBoxSize = 236;
    const qrBoxX = footX + 68;
    const qrBoxY = footY - 22;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    roundRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 26);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();

    // 绘制真实标准 QR 矩阵
    const targetUrl = inviteLink || window.location.href;
    if (window.SuperXQR) {
      const mat = window.SuperXQR.encodeQRMatrix(targetUrl);
      const n = mat.length;
      const pad = 18;
      const drawSize = qrBoxSize - pad * 2;
      const cell = drawSize / n;
      ctx.fillStyle = "#062e20";
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (mat[r][c] === 1) {
            ctx.fillRect(qrBoxX + pad + c * cell, qrBoxY + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }
      // 二维码中心镶嵌喜羊羊圆标
      const qCx = qrBoxX + qrBoxSize / 2;
      const qCy = qrBoxY + qrBoxSize / 2;
      ctx.beginPath();
      ctx.arc(qCx, qCy, 26, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      drawCircleImage(ctx, logoImg, qCx, qCy, 21);
    }

    // 右侧扫码引导文案
    const qrTextX = qrBoxX + qrBoxSize + 40;
    const titleGrad = ctx.createLinearGradient(qrTextX, footY + 50, qrTextX, footY + 110);
    titleGrad.addColorStop(0, "#fff2c2");
    titleGrad.addColorStop(1, "#e7b54a");
    ctx.fillStyle = titleGrad;
    ctx.font = '900 48px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("扫码加入我的算力节点", qrTextX, footY + 96);

    ctx.fillStyle = "#d9efe1";
    ctx.font = '600 26px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("支持 TP · OKX · MetaMask 钱包浏览器", qrTextX, footY + 148);
  }

  window.SuperXPoster = { renderInvitePoster };
})();
