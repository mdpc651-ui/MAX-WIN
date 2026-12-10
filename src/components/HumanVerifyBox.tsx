import { useCallback, useEffect, useState } from 'react';
import { Cloud, Loader2 } from 'lucide-react';
import { safeFetch, safeJsonResponse } from '../utils/safeFetch';
import { IconCheck, IconRefresh } from './PremiumIcons';
import type { ModalType } from './SupportModal';

interface ChallengePayload {
  challengeId: string;
  nonce: string;
  prefix: string;
  expiresAt: number;
  signature: string;
}

interface HumanVerifyBoxProps {
  onTokenChange: (token: string | null) => void;
  onOpenModal: (type: ModalType) => void;
  resetSignal: string | number;
}

const SHARED_TEXT_ENCODER = new TextEncoder();

async function sha256Hex(message: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const hashBuffer = await window.crypto.subtle.digest(
      'SHA-256',
      SHARED_TEXT_ENCODER.encode(message),
    );
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bytes = SHARED_TEXT_ENCODER.encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen, false);
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

async function solveChallengePoW(nonce: string, prefix: string): Promise<number> {
  for (let i = 0; i < 100000; i++) {
    const hex = await sha256Hex(`${nonce}:${i}`);
    if (hex.startsWith(prefix)) {
      return i;
    }
    if (i % 24 === 23) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }
  return 0;
}

export default function HumanVerifyBox({
  onTokenChange,
  onOpenModal,
  resetSignal,
}: HumanVerifyBoxProps) {
  const [status, setStatus] = useState<'verifying' | 'verified' | 'error'>('verifying');

  const runRealVerification = useCallback(async () => {
    setStatus('verifying');
    onTokenChange(null);

    try {
      const challengeRes = await safeFetch(
        '/api/auth/challenge',
        { cache: 'no-store' },
        { retries: 2, timeoutMs: 9000 },
      );
      if (!challengeRes.ok) throw new Error('Challenge fetch failed');
      const challenge = await safeJsonResponse<ChallengePayload & Record<string, unknown>>(
        challengeRes,
      );
      if (!challenge.nonce || !challenge.prefix) {
        throw new Error('Invalid challenge payload');
      }

      const solution = await solveChallengePoW(challenge.nonce, challenge.prefix);

      const verifyRes = await safeFetch(
        '/api/auth/verify-challenge',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: challenge.challengeId,
            nonce: challenge.nonce,
            expiresAt: challenge.expiresAt,
            signature: challenge.signature,
            solution,
          }),
        },
        { retries: 1, timeoutMs: 9000 },
      );

      if (!verifyRes.ok) throw new Error('Verification failed');
      const result = await safeJsonResponse<{
        verified?: boolean;
        verificationToken?: string;
      }>(verifyRes);
      if (!result.verified || !result.verificationToken) {
        throw new Error('Missing verification token');
      }

      onTokenChange(result.verificationToken);
      setStatus('verified');
    } catch {
      onTokenChange(null);
      setStatus('error');
    }
  }, [onTokenChange]);

  useEffect(() => {
    void runRealVerification();
  }, [resetSignal, runRealVerification]);

  return (
    <div className="flex h-[64px] w-full items-center justify-between rounded-[14px] border border-[#D4AF37]/48 border-b-[2.5px] border-b-[#B8860B]/40 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] px-4 shadow-[0_6px_14px_-4px_rgba(120,88,16,0.10),inset_0_2px_0_rgba(255,255,255,0.98)]">
      <button
        type="button"
        onClick={() => {
          if (status === 'error' || status === 'verified') {
            void runRealVerification();
          }
        }}
        className="flex min-h-[40px] items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#C59526]"
        aria-label={
          status === 'verifying'
            ? 'Verifying security check'
            : status === 'verified'
              ? 'Verification succeeded, click to refresh'
              : 'Verification failed, click to retry'
        }
      >
        {status === 'verifying' && (
          <Loader2
            className="h-7 w-7 shrink-0 animate-spin text-[#16A34A] will-change-transform gpu-layer"
            strokeWidth={2.4}
            aria-hidden="true"
          />
        )}

        {status === 'verified' && (
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-[0_0_12px_rgba(22,163,74,0.32)]">
            <IconCheck className="h-4 w-4" />
          </div>
        )}

        {status === 'error' && (
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-400/60 bg-rose-500/12 text-rose-600">
            <IconRefresh className="h-3.5 w-3.5" />
          </div>
        )}

        <span
          className={`text-[15px] tracking-wide ${
            status === 'verifying'
              ? 'font-serif italic text-[#4A3C28]'
              : status === 'verified'
                ? 'font-sans font-semibold text-[#1A140B]'
                : 'font-sans font-semibold text-rose-600'
          }`}
        >
          {status === 'verifying'
            ? 'Verifying...'
            : status === 'verified'
              ? 'Success!'
              : 'Retry check'}
        </span>
      </button>

      {/* Right Shield Brand & Privacy / Help */}
      <div className="flex flex-col items-end justify-center leading-tight shrink-0">
        <div className="flex flex-col items-end">
          <Cloud className="h-5 w-7 text-[#D97706] fill-[#F59E0B]/35" strokeWidth={2} aria-hidden="true" />
          <span className="mt-0.5 text-[9px] font-bold tracking-[0.14em] text-[#A66E04]">
            CLOUDGUARD
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-1 font-serif italic text-[10px] text-[#7A6748]">
          <button
            type="button"
            onClick={() => onOpenModal('privacy')}
            className="underline underline-offset-2 hover:text-[#A66E04]"
          >
            Privacy
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onOpenModal('forgot')}
            className="underline underline-offset-2 hover:text-[#A66E04]"
          >
            Help
          </button>
        </div>
      </div>
    </div>
  );
}
