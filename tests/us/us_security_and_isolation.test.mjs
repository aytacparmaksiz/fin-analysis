import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isValidUsTicker, normalizeUsTicker } from '../../lib/us/us-security.ts';

function collectFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('US Security & Zero-Leakage Isolation', () => {
  it('validates NYSE/NASDAQ tickers and rejects wildcards/injections', () => {
    assert.equal(isValidUsTicker('AAPL'), true);
    assert.equal(isValidUsTicker('NVDA'), true);
    assert.equal(isValidUsTicker('BRK-B'), true);
    assert.equal(isValidUsTicker('BRK.B'), true);
    assert.equal(normalizeUsTicker('brk.b '), 'BRK-B');

    assert.equal(isValidUsTicker('%'), false);
    assert.equal(isValidUsTicker('AAPL;DROP'), false);
    assert.equal(isValidUsTicker('<script>'), false);
    assert.equal(isValidUsTicker(''), false);
  });

  it('contains zero BIST/TR leakage inside lib/us and app/us', () => {
    const root = process.cwd();
    const files = [
      ...collectFiles(path.join(root, 'lib', 'us')),
      ...collectFiles(path.join(root, 'app', 'us')),
      ...collectFiles(path.join(root, 'app', 'api', 'us')),
    ];
    const forbidden = /\b(BIST|TCMB|EVDS|TMS 29|İş Yatırım|isyatirim|bist-service|valuation_reports(?!_))\b/;
    for (const f of files) {
      const content = fs.readFileSync(f, 'utf8');
      assert.equal(
        forbidden.test(content),
        false,
        `Forbidden TR/BIST reference found in isolated US file: ${f}`
      );
    }
  });
});
