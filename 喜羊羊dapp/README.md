# SuperX AI · 喜羊羊 — BSC 全球算力出海 DApp 全栈部署手册

本工程包含完整的前端手机版 DApp、运营管理控制台、Node.js 实时结算与签名后端，以及 3 个 BSC 主网 Solidity 业务合约。

---

## 一、目录结构

```text
superx-dapp/
├── frontend/                  # 手机端 DApp + 管理端静态资源（后端直接托管，零构建步骤）
│   ├── index.html / app.js / styles.css / web3.js / poster.js
│   ├── admin.html / admin.js  # 管理控制台（仅通过 ADMIN_PATH 路由访问，直访 /admin.html 返回 404）
│   ├── vendor/                # 本地离线依赖（ethers.umd.min.js、qr.js）
│   └── assets/                # 全部喜羊羊视觉与 10 款头像素材
├── backend/                   # Node.js 后端（实时产矿引擎、LP 滚存、8% 龙虎榜、EIP-712 签名、BSC 链同步）
│   ├── src/server.mjs         # HTTP 服务与定时任务入口
│   ├── src/ops-cli.mjs        # 服务器本机私密运维脚本（不在任何网页暴露）
│   ├── .env                   # 已预填管理员钱包白名单（上线前改 RESET_EMPTY=1 与私密 ADMIN_PATH）
│   └── package.json
└── contracts/                 # BSC Hardhat 合约工程
    ├── contracts/             # SuperXComputeProtocol / SuperXRewardVault / SuperXLPRouter
    ├── scripts/deploy.js      # 一键部署 3 个合约并自动绑定矿池钱包
    ├── test/SuperXDApp.test.js
    └── .env                   # 已预填 5 个业务钱包地址
```

---

## 二、公网 Linux 服务器快速部署（推荐：Node.js 20 + PM2 + Nginx HTTPS）

### 1. 环境准备（Ubuntu / Debian 示例）
```bash
# 安装 Node.js 20+ 与 PM2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs nginx certbot python3-certbot-nginx
sudo npm install -g pm2
```

### 2. 上传并安装后端依赖
```bash
# 解压源码到 /opt/superx-dapp 后：
cd /opt/superx-dapp/backend
npm install --omit=dev
```

### 3. 修改生产环境配置文件 `backend/.env`
上线前务必检查并修改以下 4 项：
```env
HOST=127.0.0.1
PORT=3088

# ① 正式上线设为 1，启动纯空真实账本（切勿保留演示数据）
RESET_EMPTY=1

# ② 已预填的管理员钱包白名单（可按需增删，英文逗号分隔）
ADMIN_WALLETS=0xcD5FEe0A1B5c6f11B82924bbfc507BBDe82d924B,0x274085d7053B4cC02D012D0179f035dde8693A92

# ③ 改成只有您知道的私密管理路径（改后 /admin 与 /admin.html 均返回 404）
ADMIN_PATH=/ops-xiyangyang-2026

# ④ 生产环境必须保持 0（关闭本机临时预览）
ALLOW_LOCAL_PREVIEW=0

# ⑤ 后端 EIP-712 签发凭证专用空钱包私钥（钱包内 0 资金即可）
BACKEND_SIGNER_PRIVATE_KEY=

# ⑥ 建议替换为稳定的 BSC 主网付费 RPC（如 QuickNode / NodeReal / Ankr）
BSC_RPC_URL=https://bsc-dataseed.binance.org/
```

### 4. 用 PM2 启动并设置开机自启
```bash
cd /opt/superx-dapp/backend
pm2 start src/server.mjs --name superx-dapp
pm2 save
pm2 startup
```

### 5. 配置 Nginx 反向代理 + 免费 HTTPS 证书
创建 `/etc/nginx/sites-available/superx-dapp`（将 `your-domain.com` 换成您的域名）：
```nginx
server {
    listen 80;
    server_name your-domain.com;

    client_max_body_size 5m;

    location / {
        proxy_pass http://127.0.0.1:3088;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
启用站点并签发 HTTPS 证书（Web3 钱包在手机端必须通过 HTTPS 访问）：
```bash
sudo ln -s /etc/nginx/sites-available/superx-dapp /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d your-domain.com
```

> 若暂不使用 Nginx 而直接通过 `IP:3088` 或 Docker 暴露服务，把 `backend/.env` 中的 `HOST` 改为 `0.0.0.0` 并放行安全组 `3088` 端口即可。

---

## 三、BSC 主网智能合约一键部署

1. 在 `contracts/.env` 中补填以下 3 项（其余 5 个收款/矿池/创世根钱包已全部预填好）：
   - `DEPLOYER_PRIVATE_KEY`：部署钱包私钥（放 `0.05 ~ 0.1 BNB` 做 Gas）
   - `REWARD_TOKEN_ADDRESS`：「喜羊羊」代币合约地址（已建好 PancakeSwap V2 `喜羊羊/WBNB` 底池）
   - `BACKEND_SIGNER_ADDRESS`：后端空钱包签名地址（与 `backend/.env` 中 `BACKEND_SIGNER_PRIVATE_KEY` 对应）
2. 安装依赖并部署：
   ```bash
   cd /opt/superx-dapp/contracts
   npm install
   npm run test           # 可选：先跑一遍合约安全测试
   npm run deploy:mainnet # 一键部署 3 个合约并自动绑定矿池钱包
   ```
3. 打开 `https://your-domain.com/你的ADMIN_PATH`，用白名单管理员钱包签名登录：
   - 在「代币合约对接 & 协议钱包配置」填入部署输出的 5 个合约地址并保存；
   - 使用自有矿池钱包 `0x94e5383c509c040Fa550e8cDF96bcEC2C95AF558` 点击「一键授权给金库合约」设置发放额度（随时可一键清零止损）；
   - 将初始底池地址/做市商地址加入 LP 排除名单即可正式对外运营。

---

## 四、已预置钱包地址核对清单

| 角色 | 地址 |
|---|---|
| 管理员白名单 #1 | `0xcD5FEe0A1B5c6f11B82924bbfc507BBDe82d924B` |
| 管理员白名单 #2 / 创世根推荐人 | `0x274085d7053B4cC02D012D0179f035dde8693A92` |
| 自有喜羊羊矿池钱包 | `0x94e5383c509c040Fa550e8cDF96bcEC2C95AF558` |
| 20% 国库收款 / 4% 直推回流钱包 | `0x4B1e5860688a75F4adC872Eba53C06B2F38199C8` |
| 8% 团队/龙虎榜奖池钱包 | `0x5c373b53b70E7978Ad82C801aC1D7320F4BA1d30` |

---

## 五、全量测试命令

```bash
# 后端经济模型与鉴权测试
cd backend && npm run test:all

# 智能合约安全与闭环测试
cd contracts && npm test
```
