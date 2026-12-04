import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Mobile Responsiveness & Viewport Safety Audit', () => {
  it('1. globals.css enforces overflow-x: clip, iOS 16px anti-zoom inputs, and safe-area bottom clearance', () => {
    const css = readSrc('src/app/globals.css');
    assert.ok(css.includes('overflow-x: clip;'), 'html/body must enforce overflow-x: clip without breaking sticky');
    assert.ok(css.includes('@media (max-width: 639px)'), 'globals.css must include mobile media query');
    assert.ok(css.includes('font-size: 16px !important;'), 'mobile inputs must be >=16px to prevent iOS Safari auto-zoom');
    assert.ok(css.includes('.pb-mobile-safe'), 'globals.css must define .pb-mobile-safe');
  });

  it('2. SnowflakeRadar expands viewBox when showLabels=true so outer labels never clip on mobile', () => {
    const radar = readSrc('src/app/simply/snowflake-radar.tsx');
    assert.ok(
      radar.includes('viewBox={showLabels ? "-32 0 344 280" : "0 0 280 280"}'),
      'SnowflakeRadar must expand viewBox horizontally when showLabels is true'
    );
    assert.ok(!radar.includes('className="overflow-visible"'), 'SnowflakeRadar SVG must not overflow container bounds');
  });

  it('3. MarketCockpit index strip uses a balanced 3x2 grid on mobile', () => {
    const cockpit = readSrc('src/app/components/market-cockpit.tsx');
    assert.ok(
      cockpit.includes('grid grid-cols-3 gap-x-3 gap-y-2.5 w-full sm:w-auto sm:flex'),
      'Cockpit indices strip must use 3-column grid on mobile'
    );
  });

  it('4. LoginModal and SpotlightSearch use dynamic viewport height (dvh) for mobile keyboard safety', () => {
    const login = readSrc('src/app/components/login-modal.tsx');
    const spotlight = readSrc('src/app/components/spotlight-search.tsx');
    assert.ok(login.includes('max-h-[90dvh] overflow-y-auto'), 'LoginModal must scroll cleanly inside 90dvh');
    assert.ok(spotlight.includes('max-h-[88dvh]') && spotlight.includes('max-h-[60dvh]'), 'SpotlightSearch must respect dvh with mobile keyboard');
  });

  it('5. page.tsx header, notification dropdown, compare tray, and bottom nav are mobile-safe', () => {
    const page = readSrc('src/app/page.tsx');
    assert.ok(
      page.includes('fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0'),
      'Notification dropdown must span viewport safely on mobile instead of overflowing left'
    );
    assert.ok(page.includes('pb-mobile-safe'), 'Main container must clear fixed mobile bottom nav');
    assert.ok(page.includes('max-h-[90dvh]'), 'Compare modal must use 90dvh');
  });

  it('6. simply-view.tsx eliminates -mx-4 overflow, uses viewport-safe (i) popovers, and tightens mobile table columns', () => {
    const simply = readSrc('src/app/simply/simply-view.tsx');
    assert.ok(!simply.includes('-mx-4 px-4 sm:-mx-6 sm:px-6'), 'simply-view must not use -mx-4 inside p-3 container');
    assert.ok(simply.includes('-mx-3 px-3 sm:-mx-6 sm:px-6'), 'simply-view sticky bar must match p-3 sm:p-6 gutters');
    assert.ok(simply.includes('max-sm:fixed max-sm:left-3 max-sm:right-3'), 'simply-view (i) popovers must be viewport-safe on mobile');
    assert.ok(simply.includes('min-w-[135px] max-w-[150px] sm:min-w-[200px] sm:max-w-none sticky left-0'), 'Financial table sticky column must be compact on mobile');
  });
});
