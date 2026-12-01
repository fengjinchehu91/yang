import { createRequire } from "node:module";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let ethersLib = null;
try {
  ethersLib = require("ethers");
} catch {
  try {
    ethersLib = require(path.resolve(__dirname, "../../../../node_modules/ethers"));
  } catch {
    ethersLib = null;
  }
}

export function verifyPersonalMessage(message, signature) {
  if (!ethersLib) {
    throw new Error("服务端未加载 ethers 验签库，无法校验钱包签名");
  }
  return ethersLib.verifyMessage(message, signature);
}

/**
 * EIP-712 签名器：
 *  - 当配置了 BACKEND_SIGNER_PRIVATE_KEY 且安装了 ethers 时，签发真实 BSC 链上可验签的 EIP-712 签名
 *  - 未配置私钥的本地演示模式下，签发带结构校验的演示签名凭证，方便全流程无阻体验
 */
export class EIP712Signer {
  constructor(privateKey = process.env.BACKEND_SIGNER_PRIVATE_KEY || "") {
    this.privateKey = privateKey;
    this.wallet = privateKey && ethersLib ? new ethersLib.Wallet(privateKey) : null;
  }

  get address() {
    if (this.wallet) return this.wallet.address;
    return "0xDemoSigner000000000000000000000000000000";
  }

  async signReferralSplit({ chainId, protocolAddress, buyer, amountWei, nonce, recipients, amountsWei, deadline }) {
    if (!this.wallet || !protocolAddress) {
      const mockSig =
        "0x" +
        crypto
          .createHash("sha256")
          .update(`split:${buyer}:${amountWei}:${nonce}:${deadline}`)
          .digest("hex")
          .padEnd(130, "0");
      return { signature: mockSig, mode: "DEMO" };
    }

    const domain = {
      name: "SuperXComputeProtocol",
      version: "1",
      chainId: Number(chainId),
      verifyingContract: protocolAddress,
    };
    const types = {
      ReferralSplit: [
        { name: "buyer", type: "address" },
        { name: "amountUSDT", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "payoutsHash", type: "bytes32" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const payoutsHash = ethersLib.keccak256(
      ethersLib.AbiCoder.defaultAbiCoder().encode(["address[]", "uint256[]"], [recipients, amountsWei])
    );
    const signature = await this.wallet.signTypedData(domain, types, {
      buyer,
      amountUSDT: BigInt(amountWei),
      nonce: BigInt(nonce),
      payoutsHash,
      deadline: BigInt(deadline),
    });
    return { signature, mode: "EIP712_LIVE" };
  }

  async signClaimVoucher({ chainId, vaultAddress, claimId, user, category, usdAmountWei, fixedTokenAmountWei, deadline }) {
    if (!this.wallet || !vaultAddress) {
      const mockSig =
        "0x" +
        crypto
          .createHash("sha256")
          .update(`claim:${claimId}:${user}:${category}:${usdAmountWei}:${deadline}`)
          .digest("hex")
          .padEnd(130, "0");
      return { signature: mockSig, mode: "DEMO" };
    }

    const domain = {
      name: "SuperXRewardVault",
      version: "1",
      chainId: Number(chainId),
      verifyingContract: vaultAddress,
    };
    const types = {
      ClaimVoucher: [
        { name: "claimId", type: "uint256" },
        { name: "user", type: "address" },
        { name: "category", type: "uint8" },
        { name: "usdAmount", type: "uint256" },
        { name: "fixedTokenAmount", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const signature = await this.wallet.signTypedData(domain, types, {
      claimId: BigInt(claimId),
      user,
      category: Number(category),
      usdAmount: BigInt(usdAmountWei),
      fixedTokenAmount: BigInt(fixedTokenAmountWei),
      deadline: BigInt(deadline),
    });
    return { signature, mode: "EIP712_LIVE" };
  }
}
