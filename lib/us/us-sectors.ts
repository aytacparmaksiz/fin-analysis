import type { UsSectorArchetype } from './types.ts';

export interface UsSectorProfile {
  archetype: UsSectorArchetype;
  sectorLabel: string;
  subSectorLabel: string;
  damodaranIndustry: string;
  benchmarkEvToEbitda: number;
  benchmarkPe: number;
  benchmarkPb: number;
  benchmarkPFfo: number;
}

export function resolveUsSectorProfile(
  sicRaw: string | null | undefined,
  sicDescRaw: string | null | undefined,
  companyNameRaw: string | null | undefined
): UsSectorProfile {
  const sic = Number(String(sicRaw || '').trim());
  const text = `${sicDescRaw || ''} ${companyNameRaw || ''}`.toUpperCase();

  // 1. US REITs (SIC 6798 or REIT keywords)
  if (sic === 6798 || /\bREIT\b|REAL ESTATE INVESTMENT TRUST|REALTY INCOME|PROLOGIS|EQUINIX|AMERICAN TOWER|SIMON PROPERTY/.test(text)) {
    const isRetailReit = /RETAIL|REALTY INCOME|SIMON PROPERTY|KIMCO|REGENCY/.test(text);
    return {
      archetype: 'US_REIT',
      sectorLabel: 'ABD GYO (US REIT)',
      subSectorLabel: isRetailReit ? 'Ticari & Perakende GYO' : 'Gayrimenkul Yatırım Ortaklığı',
      damodaranIndustry: isRetailReit ? 'Retail (REITs)' : 'R.E.I.T.',
      benchmarkEvToEbitda: 17.5,
      benchmarkPe: 0,
      benchmarkPb: 1.85,
      benchmarkPFfo: 16.5,
    };
  }

  // 2. US Insurance & Insurance-Led Conglomerates (SIC 6310-6411)
  if ((sic >= 6310 && sic <= 6411) || /\bINSURANCE\b|ASSURANCE|REINSURANCE|BERKSHIRE HATHAWAY|CHUBB|PROGRESSIVE|TRAVELERS|ALLSTATE|METLIFE|AFLAC/.test(text)) {
    const isLife = sic === 6311 || /\bLIFE\b|METLIFE|PRUDENTIAL|AFLAC/.test(text);
    return {
      archetype: 'US_INSURANCE',
      sectorLabel: 'ABD Sigortacılık',
      subSectorLabel: isLife ? 'Hayat & Emeklilik Sigortası' : 'Elementer & Reasürans Sigortacılık',
      damodaranIndustry: isLife ? 'Insurance (Life)' : 'Insurance (Prop/Cas.)',
      benchmarkEvToEbitda: 0,
      benchmarkPe: 14.5,
      benchmarkPb: 1.65,
      benchmarkPFfo: 0,
    };
  }

  // 3. US Banks, Investment Banks & Depository Institutions (SIC 6020-6099, 6140-6221)
  if (
    (sic >= 6020 && sic <= 6099) ||
    (sic >= 6140 && sic <= 6221) ||
    /\bBANK\b|BANCORP|BANCSHARES|JPMORGAN|CITIGROUP|WELLS FARGO|GOLDMAN SACHS|MORGAN STANLEY/.test(text)
  ) {
    const isBroker =
      (sic >= 6200 && sic <= 6221) || /GOLDMAN SACHS|MORGAN STANLEY|SCHWAB|BLACKROCK/.test(text);
    const isMoneyCenter =
      sic === 6021 || /JPMORGAN|BANK OF AMERICA|CITIGROUP|WELLS FARGO/.test(text);
    return {
      archetype: 'US_BANK',
      sectorLabel: 'ABD Bankacılık & Finans',
      subSectorLabel: isBroker
        ? 'Yatırım Bankacılığı & Varlık Yönetimi'
        : isMoneyCenter
        ? 'Küresel Para Merkezi Bankası'
        : 'Bölgesel Ticari Bankacılık',
      damodaranIndustry: isBroker
        ? 'Brokerage & Investment Banking'
        : isMoneyCenter
        ? 'Bank (Money Center)'
        : 'Banks (Regional)',
      benchmarkEvToEbitda: 0,
      benchmarkPe: isBroker ? 16.0 : 13.0,
      benchmarkPb: isBroker ? 2.1 : 1.55,
      benchmarkPFfo: 0,
    };
  }

  // 4. Payment Networks & Asset Managers (Asset-light FinTech / Non-bank Financial Services -> US_CORE / High-ROIC)
  if (
    sic === 6282 ||
    /VISA\b|MASTERCARD|AMERICAN EXPRESS|S&P GLOBAL|MOODY'S|BLACKSTONE|KKR\b/.test(text)
  ) {
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Finansal Teknoloji & Ödeme Ağları',
      subSectorLabel: 'Ödeme Altyapısı & Sermaye Piyasaları',
      damodaranIndustry: 'Financial Svcs. (Non-bank & Insur)',
      benchmarkEvToEbitda: 20.5,
      benchmarkPe: 27.0,
      benchmarkPb: 9.0,
      benchmarkPFfo: 0,
    };
  }

  // 5. US Tech: Semiconductors, Software, Cloud, Hardware, Digital Platforms
  if (
    (sic >= 7370 && sic <= 7379) ||
    sic === 3559 ||
    (sic >= 3570 && sic <= 3579) ||
    (sic >= 3660 && sic <= 3679) ||
    /\bSOFTWARE\b|\bSEMICONDUCTOR|\bCLOUD\b|\bMICROSYSTEMS|\bCOMPUTERS|\bINTERNET\b|ALPHABET|MICROSOFT|APPLE|NVIDIA|META PLATFORMS|BROADCOM|ADVANCED MICRO|QUALCOMM|ORACLE|SALESFORCE|ADOBE|PALANTIR|SERVICENOW|CROWDSTRIKE|NETFLIX/.test(
      text
    )
  ) {
    if (
      sic === 3559 ||
      /APPLIED MATERIALS|LAM RESEARCH|KLA CORP|ASML/.test(text)
    ) {
      return {
        archetype: 'US_TECH',
        sectorLabel: 'Yarı İletken & Donanım Ekipmanları',
        subSectorLabel: 'Yarı İletken Üretim Ekipmanları',
        damodaranIndustry: 'Semiconductor Equip',
        benchmarkEvToEbitda: 21.0,
        benchmarkPe: 27.5,
        benchmarkPb: 9.5,
        benchmarkPFfo: 0,
      };
    }
    if (
      sic === 3674 ||
      /SEMICONDUCTOR|NVIDIA|ADVANCED MICRO|\bAMD\b|INTEL\b|QUALCOMM|BROADCOM|TEXAS INSTRUMENTS|MICRON|ANALOG DEVICES/.test(text)
    ) {
      return {
        archetype: 'US_TECH',
        sectorLabel: 'Teknoloji — Yarı İletkenler',
        subSectorLabel: 'Yarı İletken & Yapay Zeka Donanımı',
        damodaranIndustry: 'Semiconductor',
        benchmarkEvToEbitda: 23.5,
        benchmarkPe: 29.5,
        benchmarkPb: 10.5,
        benchmarkPFfo: 0,
      };
    }
    if (/ALPHABET|META PLATFORMS|NETFLIX|BOOKING|AIRBNB|UBER|SPOTIFY|PINTEREST|SNAP/.test(text)) {
      return {
        archetype: 'US_TECH',
        sectorLabel: 'Teknoloji — Dijital Platformlar',
        subSectorLabel: 'İnternet & Dijital Medya Platformları',
        damodaranIndustry: 'Software (Internet)',
        benchmarkEvToEbitda: 19.5,
        benchmarkPe: 26.0,
        benchmarkPb: 7.5,
        benchmarkPFfo: 0,
      };
    }
    if ((sic >= 3570 && sic <= 3579) || /APPLE|DELL|HEWLETT|ARISTA|CISCO/.test(text)) {
      return {
        archetype: 'US_TECH',
        sectorLabel: 'Teknoloji — Ekosistem & Donanım',
        subSectorLabel: 'Tüketici Teknolojisi & Ağ Sistemleri',
        damodaranIndustry: 'Computers/Peripherals',
        benchmarkEvToEbitda: 22.0,
        benchmarkPe: 28.5,
        benchmarkPb: 12.0,
        benchmarkPFfo: 0,
      };
    }
    return {
      archetype: 'US_TECH',
      sectorLabel: 'Teknoloji — Kurumsal Yazılım & Bulut',
      subSectorLabel: 'Kurumsal Yazılım (SaaS) & Bulut Bilişim',
      damodaranIndustry: 'Software (System & Application)',
      benchmarkEvToEbitda: 24.0,
      benchmarkPe: 30.0,
      benchmarkPb: 9.5,
      benchmarkPFfo: 0,
    };
  }

  // 6. US Energy & Utilities (SIC 1310-1389, 2911, 4910-4949)
  if (
    (sic >= 1310 && sic <= 1389) ||
    sic === 2911 ||
    (sic >= 4910 && sic <= 4949) ||
    /\bPETROLEUM\b|\bOIL\b|\bEXXON\b|\bCHEVRON\b|\bCONOCOPHILLIPS\b|\bSCHLUMBERGER\b|\bNEXTERA\b|\bDUKE ENERGY\b|\bSOUTHERN CO/.test(
      text
    )
  ) {
    const isUtil = (sic >= 4910 && sic <= 4949) || /ELECTRIC|UTILITIES|NEXTERA|DUKE ENERGY|SOUTHERN CO/.test(text);
    const isEandP = sic === 1311 || /CONOCOPHILLIPS|EOG RESOURCES|OCCIDENTAL|DEVON/.test(text);
    return {
      archetype: 'US_ENERGY_UTIL',
      sectorLabel: isUtil ? 'ABD Altyapı & Elektrik (Utilities)' : 'ABD Enerji, Petrol & Doğalgaz',
      subSectorLabel: isUtil
        ? 'Regüle Elektrik & Yenilenebilir Altyapı'
        : isEandP
        ? 'Petrol & Doğalgaz Arama-Üretim (E&P)'
        : 'Entegre Enerji & Rafineri',
      damodaranIndustry: isUtil
        ? 'Utility (General)'
        : isEandP
        ? 'Oil/Gas (Production and Exploratio'
        : 'Oil/Gas (Integrated)',
      benchmarkEvToEbitda: isUtil ? 12.0 : 7.5,
      benchmarkPe: isUtil ? 18.0 : 13.5,
      benchmarkPb: isUtil ? 1.9 : 1.8,
      benchmarkPFfo: 0,
    };
  }

  // 7. US Healthcare, Pharma, Biotech & MedTech
  if (
    (sic >= 2830 && sic <= 2836) ||
    (sic >= 3840 && sic <= 3851) ||
    (sic >= 8000 && sic <= 8099) ||
    /PHARMA|BIOTECH|THERAPEUTICS|MEDICAL|HEALTH|ELI LILLY|JOHNSON & JOHNSON|MERCK|ABBVIE|PFIZER|AMGEN|GILEAD|VERTEX|INTUITIVE SURGICAL|STRYKER|ABBOTT|UNITEDHEALTH/.test(
      text
    )
  ) {
    const isBiotech = sic === 2836 || /BIOTECH|THERAPEUTICS|AMGEN|GILEAD|VERTEX|REGENERON|MODERNA/.test(text);
    const isMedTech = (sic >= 3840 && sic <= 3851) || /SURGICAL|STRYKER|MEDTRONIC|BOSTON SCIENTIFIC|ABBOTT|DANAHER|THERMO FISHER/.test(text);
    const isProvider = (sic >= 8000 && sic <= 8099) || /UNITEDHEALTH|HUMANA|ELEVANCE|CVS|HCA\b/.test(text);
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Sağlık, İlaç & Medikal Teknoloji',
      subSectorLabel: isMedTech
        ? 'Medikal Cihaz & Yaşam Bilimleri'
        : isBiotech
        ? 'Biyoteknoloji'
        : isProvider
        ? 'Sağlık Hizmetleri & Yönetilen Bakım'
        : 'Küresel İlaç (Big Pharma)',
      damodaranIndustry: isMedTech
        ? 'Healthcare Products'
        : isBiotech
        ? 'Drugs (Biotechnology)'
        : isProvider
        ? 'Healthcare Support Services'
        : 'Drugs (Pharmaceutical)',
      benchmarkEvToEbitda: isMedTech ? 19.5 : isProvider ? 12.5 : 16.5,
      benchmarkPe: isMedTech ? 26.5 : isProvider ? 17.5 : 22.5,
      benchmarkPb: 5.5,
      benchmarkPFfo: 0,
    };
  }

  // 8. US Retail, E-Commerce & Consumer
  if (
    (sic >= 5200 && sic <= 5999) ||
    /AMAZON|WALMART|COSTCO|HOME DEPOT|LOWE'S|TARGET|MCDONALD|STARBUCKS|CHIPOTLE|NIKE/.test(text)
  ) {
    const isEcomOrClub = /AMAZON|COSTCO|WALMART/.test(text);
    const isRestaurant = sic === 5812 || /MCDONALD|STARBUCKS|CHIPOTLE|YUM!/.test(text);
    const isHomeImp = sic === 5211 || /HOME DEPOT|LOWE'S/.test(text);
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Perakende, E-Ticaret & Tüketici',
      subSectorLabel: isEcomOrClub
        ? 'Küresel E-Ticaret & Ölçekli Perakende'
        : isRestaurant
        ? 'Restoran & Zincir Gıda'
        : isHomeImp
        ? 'Yapı Market & Özel Perakende'
        : 'Genel Perakende',
      damodaranIndustry: isRestaurant
        ? 'Restaurant/Dining'
        : isHomeImp
        ? 'Retail (Building Supply)'
        : 'Retail (General)',
      benchmarkEvToEbitda: isEcomOrClub ? 18.5 : isRestaurant ? 17.0 : 14.5,
      benchmarkPe: isEcomOrClub ? 27.0 : isRestaurant ? 24.0 : 20.5,
      benchmarkPb: 6.0,
      benchmarkPFfo: 0,
    };
  }

  // 9. Consumer Staples (Beverages, Food, Household Products)
  if (
    (sic >= 2000 && sic <= 2199) ||
    sic === 2844 ||
    sic === 2840 ||
    /PROCTER & GAMBLE|COCA-COLA|PEPSICO|MONDELEZ|COLGATE|PHILIP MORRIS|ALTRIA/.test(text)
  ) {
    const isBev = sic === 2086 || /COCA-COLA|PEPSICO|MONSTER/.test(text);
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Temel Tüketim & Hızlı Tüketim (Staples)',
      subSectorLabel: isBev ? 'İçecek & Küresel Marka' : 'Temel Gıda & Ev Ürünleri',
      damodaranIndustry: isBev ? 'Beverage (Soft)' : 'Household Products',
      benchmarkEvToEbitda: 16.5,
      benchmarkPe: 23.0,
      benchmarkPb: 6.5,
      benchmarkPFfo: 0,
    };
  }

  // 10. Aerospace & Defense, Automotive, Industrials, Telecom
  if ((sic >= 3720 && sic <= 3729) || sic === 3760 || /BOEING|LOCKHEED|RAYTHEON|RTX|NORTHROP|GENERAL DYNAMICS|GE AEROSPACE/.test(text)) {
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Havacılık & Savunma Sanayii',
      subSectorLabel: 'Havacılık, Uzay & Savunma Sistemleri',
      damodaranIndustry: 'Aerospace/Defense',
      benchmarkEvToEbitda: 16.0,
      benchmarkPe: 22.5,
      benchmarkPb: 5.0,
      benchmarkPFfo: 0,
    };
  }

  if (sic === 3711 || sic === 3714 || /TESLA|FORD MOTOR|GENERAL MOTORS/.test(text)) {
    const isEvTech = /TESLA/.test(text);
    return {
      archetype: isEvTech ? 'US_TECH' : 'US_CORE',
      sectorLabel: isEvTech ? 'Elektrikli Araç & Otonom Teknoloji' : 'Otomotiv & Yan Sanayi',
      subSectorLabel: isEvTech ? 'EV, Batarya & Otonom Sistemler' : 'Otomotiv Üretimi',
      damodaranIndustry: 'Auto & Truck',
      benchmarkEvToEbitda: isEvTech ? 22.0 : 8.5,
      benchmarkPe: isEvTech ? 32.0 : 11.0,
      benchmarkPb: isEvTech ? 7.5 : 1.5,
      benchmarkPFfo: 0,
    };
  }

  if ((sic >= 4810 && sic <= 4899) || /AT&T|VERIZON|T-MOBILE|COMCAST/.test(text)) {
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Telekomünikasyon & Medya Altyapısı',
      subSectorLabel: 'Kablosuz İletişim & Ağ Hizmetleri',
      damodaranIndustry: 'Telecom. Services',
      benchmarkEvToEbitda: 8.5,
      benchmarkPe: 14.0,
      benchmarkPb: 1.9,
      benchmarkPFfo: 0,
    };
  }

  if ((sic >= 3510 && sic <= 3569) || /CATERPILLAR|DEERE|HONEYWELL|EATON|PARKER-HANNIFIN|UNION PACIFIC/.test(text)) {
    return {
      archetype: 'US_CORE',
      sectorLabel: 'Sanayi, Makine & Mühendislik',
      subSectorLabel: 'Endüstriyel Ekipman & Otomasyon',
      damodaranIndustry: 'Machinery',
      benchmarkEvToEbitda: 15.0,
      benchmarkPe: 21.0,
      benchmarkPb: 4.5,
      benchmarkPFfo: 0,
    };
  }

  return {
    archetype: 'US_CORE',
    sectorLabel: 'Sanayi, Tüketici & Hizmetler',
    subSectorLabel: 'Çeşitlendirilmiş Kurumsal Faaliyetler',
    damodaranIndustry: 'Diversified',
    benchmarkEvToEbitda: 14.5,
    benchmarkPe: 20.5,
    benchmarkPb: 4.0,
    benchmarkPFfo: 0,
  };
}
