import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  authorizeApiMutation,
  readBoundedJsonBody,
  safeDecodeTickerParam,
} from '../lib/security.ts';

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

test('Paket 3 & 4: Security Hardening, App Router Boundaries & Non-Blocking UX', async (t) => {
  await t.test('3.1 authorizeApiMutation rejects spoofed x-forwarded-host when untrusted proxy env is unset', () => {
    const prevVercel = process.env.VERCEL;
    const prevTrust = process.env.TRUST_FORWARDED_HOST;
    delete process.env.VERCEL;
    delete process.env.TRUST_FORWARDED_HOST;
    try {
      const req = new Request('http://localhost:3000/api/analyze', {
        method: 'POST',
        headers: {
          host: 'localhost:3000',
          'x-forwarded-host': 'evil.com',
          origin: 'https://evil.com',
        },
      });
      const res = authorizeApiMutation(req);
      assert.equal(res.authorized, false);
      assert.equal(res.status, 403);
    } finally {
      if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      if (prevTrust !== undefined) process.env.TRUST_FORWARDED_HOST = prevTrust;
    }
  });

  await t.test('3.2 safeDecodeTickerParam handles malformed percent-encoding without throwing', () => {
    assert.equal(safeDecodeTickerParam('%E0%A4%A'), '%E0%A4%A');
    assert.equal(safeDecodeTickerParam('thyao.is'), 'THYAO');
    assert.equal(safeDecodeTickerParam('%54%48%59%41%4F'), 'THYAO');
    assert.equal(safeDecodeTickerParam(''), '');
  });

  await t.test('3.3 readBoundedJsonBody enforces byte limit with dynamic MB message', async () => {
    const req = new Request('http://localhost:3000/api/analyze', {
      method: 'POST',
      headers: { 'content-length': String(6 * 1024 * 1024) },
      body: '{}',
    });
    const res = await readBoundedJsonBody(req, 5 * 1024 * 1024);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 413);
      assert.ok(res.error.includes('5 MB'), `Expected dynamic 5 MB message, got: ${res.error}`);
    }
  });

  await t.test('3.4 analyze and extract routes use readBoundedJsonBody instead of raw req.json()', () => {
    const analyzeSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/analyze/route.ts'), 'utf8');
    const extractSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/extract/route.ts'), 'utf8');
    assert.ok(analyzeSrc.includes('readBoundedJsonBody('), 'analyze/route.ts must use readBoundedJsonBody');
    assert.ok(!analyzeSrc.includes('await req.json()'), 'analyze/route.ts must not call raw await req.json()');
    assert.ok(extractSrc.includes('readBoundedJsonBody('), 'extract/route.ts must use readBoundedJsonBody');
    assert.ok(!extractSrc.includes('await req.json()'), 'extract/route.ts must not call raw await req.json()');
  });

  await t.test('4.1 App Router boundary files (error.tsx, not-found.tsx, loading.tsx) exist and match mirrors', () => {
    for (const rel of ['app/error.tsx', 'app/not-found.tsx', 'app/loading.tsx']) {
      const srcPath = path.join(process.cwd(), 'src', rel);
      const appPath = path.join(process.cwd(), rel);
      assert.ok(fs.existsSync(srcPath), `Missing src/${rel}`);
      assert.ok(fs.existsSync(appPath), `Missing ${rel}`);
      assert.equal(sha256(srcPath), sha256(appPath), `Mirror mismatch for ${rel}`);
    }
  });

  await t.test('4.2 page.tsx removes all native blocking alert/confirm/prompt dialogs', () => {
    const pageSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/page.tsx'), 'utf8');
    assert.equal(/\b(alert|confirm|prompt)\(/.test(pageSrc), false, 'page.tsx must not use native alert/confirm/prompt');
    assert.ok(pageSrc.includes('pendingDeleteReport'), 'page.tsx must render non-blocking delete confirmation modal');
    assert.ok(pageSrc.includes('showUiToast'), 'page.tsx must use non-blocking toast notifications');
  });
});
