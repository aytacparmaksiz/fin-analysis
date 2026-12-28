import type { UsSectorArchetype } from './types.ts';

export interface UsSectorProfile {
  archetype: UsSectorArchetype;
  sectorLabel: string;
  damodaranIndustry: string;
  benchmarkEvToEbitda: number;
  benchmarkPe: number;
  benchmarkPb: number;
  benchmarkPFfo: number;
}

const ARCHETYPE_DEFAULTS: Record<UsSectorArchetype, Omit<UsSectorProfile, 'damodaranIndustry'>> = {
  US_TECH: {
    archetype: 'US_TECH',
    sectorLabel: 'Teknoloji / Yazılım & Yarı İletken',
    benchmarkEvToEbitda: 22.0,
    benchmarkPe: 28.0,
    benchmarkPb: 8.5,
    benchmarkPFfo: 0,
  },
  US_CORE: {
    archetype: 'US_CORE',
    sectorLabel: 'Sanayi, Tüketici & Sağlık (US Core)',
    benchmarkEvToEbitda: 13.5,
    benchmarkPe: 20.0,
    benchmarkPb: 4.0,
    benchmarkPFfo: 0,
  },
  US_BANK: {
    archetype: 'US_BANK',
    sectorLabel: 'ABD Bankacılık & Finansal Kurumlar',
    benchmarkEvToEbitda: 0,
    benchmarkPe: 12.5,
    benchmarkPb: 1.45,
    benchmarkPFfo: 0,
  },
  US_INSURANCE: {
    archetype: 'US_INSURANCE',
    sectorLabel: 'ABD Sigortacılık',
    benchmarkEvToEbitda: 0,
    benchmarkPe: 13.0,
    benchmarkPb: 1.55,
    benchmarkPFfo: 0,
  },
  US_REIT: {
    archetype: 'US_REIT',
    sectorLabel: 'ABD GYO (US REIT)',
    benchmarkEvToEbitda: 16.5,
    benchmarkPe: 0,
    benchmarkPb: 1.8,
    benchmarkPFfo: 15.5,
  },
  US_ENERGY_UTIL: {
    archetype: 'US_ENERGY_UTIL',
    sectorLabel: 'ABD Enerji & Altyapı (Utilities)',
    benchmarkEvToEbitda: 9.5,
    benchmarkPe: 16.0,
    benchmarkPb: 2.0,
    benchmarkPFfo: 0,
  },
};

export function resolveUsSectorProfile(
  sicRaw: string | null | undefined,
  sicDescRaw: string | null | undefined,
  companyNameRaw: string | null | undefined
): UsSectorProfile {
  const sic = Number(String(sicRaw || '').trim());
  const text = `${sicDescRaw || ''} ${companyNameRaw || ''}`.toUpperCase();

  // 1. US REITs (SIC 6798 or REIT keywords)
  if (sic === 6798 || /\bREIT\b|REAL ESTATE INVESTMENT TRUST/.test(text)) {
    return {
      ...ARCHETYPE_DEFAULTS.US_REIT,
      damodaranIndustry: 'R.E.I.T.',
    };
  }

  // 2. US Banks (SIC 6020-6099, 6141-6199)
  if ((sic >= 6020 && sic <= 6099) || (sic >= 6140 && sic <= 6199) || /\bBANK\b|BANCORP/.test(text)) {
    return {
      ...ARCHETYPE_DEFAULTS.US_BANK,
      damodaranIndustry: sic === 6021 ? 'Bank (Money Center)' : 'Banks (Regional)',
    };
  }

  // 3. US Insurance (SIC 6311-6411)
  if ((sic >= 6310 && sic <= 6411) || /\bINSURANCE\b|ASSURANCE|REINSURANCE/.test(text)) {
    return {
      ...ARCHETYPE_DEFAULTS.US_INSURANCE,
      damodaranIndustry: 'Insurance (Prop/Cas.)',
    };
  }

  // 4. US Tech / Semiconductors / Software / Internet
  if (
    (sic >= 7370 && sic <= 7379) ||
    sic === 3571 ||
    sic === 3577 ||
    sic === 3674 ||
    sic === 3679 ||
    /\bSOFTWARE\b|\bSEMICONDUCTOR|\bCLOUD\b|\bMICROSYSTEMS|\bCOMPUTERS|\bINTERNET\b|ALPHABET|MICROSOFT|APPLE|NVIDIA|META PLATFORMS/.test(
      text
    )
  ) {
    let damodaranIndustry = 'Software (System & Application)';
    if (sic === 3674 || /SEMICONDUCTOR|NVIDIA|AMD|INTEL|QUALCOMM|BROADCOM/.test(text)) {
      damodaranIndustry = 'Semiconductor';
    } else if (/INTERNET|ALPHABET|META|PLATFORM|DIGITAL/.test(text)) {
      damodaranIndustry = 'Software (Internet)';
    } else if (sic === 3571 || /APPLE|HARDWARE|COMPUTER/.test(text)) {
      damodaranIndustry = 'Computers/Peripherals';
    }
    return {
      ...ARCHETYPE_DEFAULTS.US_TECH,
      damodaranIndustry,
    };
  }

  // 5. US Energy & Utilities (SIC 1311-1389, 2911, 4911-4941)
  if (
    (sic >= 1310 && sic <= 1389) ||
    sic === 2911 ||
    (sic >= 4910 && sic <= 4949) ||
    /\bOIL\b|\bGAS\b|\bPETROLEUM\b|\bELECTRIC\b|\bUTILITIES\b|\bENERGY\b/.test(text)
  ) {
    const isUtil = sic >= 4910 && sic <= 4949;
    return {
      ...ARCHETYPE_DEFAULTS.US_ENERGY_UTIL,
      damodaranIndustry: isUtil ? 'Utility (General)' : 'Oil/Gas (Integrated)',
    };
  }

  // 6. US Core (Industrial, Consumer, Healthcare, Retail)
  let damodaranIndustry = 'Diversified';
  if ((sic >= 2830 && sic <= 2836) || /PHARMA|BIOTECH|HEALTH|MEDICAL/.test(text)) {
    damodaranIndustry = 'Drugs (Pharmaceutical)';
  } else if ((sic >= 5200 && sic <= 5999) || /RETAIL|STORE|WALMART|COSTCO|AMAZON/.test(text)) {
    damodaranIndustry = 'Retail (General)';
  } else if (sic >= 3711 && sic <= 3728) {
    damodaranIndustry = sic === 3721 ? 'Aerospace/Defense' : 'Auto & Truck';
  }

  return {
    ...ARCHETYPE_DEFAULTS.US_CORE,
    damodaranIndustry,
  };
}
