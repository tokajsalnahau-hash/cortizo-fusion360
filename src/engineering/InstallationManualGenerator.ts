import type { WinterGardenParams } from '../render/FusionSceneManager';
import { resolveIzosGlassSpec } from '../render/izoGlassCatalog';
import type { CzechNormsFullReport } from './CzechNormsEngine';

export type GlazingSystemDiagramType = 'fixed' | 'tilt-turn' | 'sliding';

export interface EpdmAndDrainageSpec {
  readonly profileCode: string;
  readonly nameCs: string;
  readonly glassRangeMm: string;
  readonly totalLengthMeters: number;
  readonly placementNoteCs: string;
}

export interface InstallationPhaseStep {
  readonly phaseNumber: number;
  readonly titleCs: string;
  readonly normRef: string;
  readonly criticalCheckCs: string;
  readonly stepsCs: readonly string[];
}

/**
 * Vygeneruje technický SVG diagram rozmístění nosných (červených) a distančních (modrých)
 * zasklívacích podložek dle ČSN EN 12488 a metodiky IZOS + polohy odvodňovacích drážek 5×30 mm.
 */
export function generateGlazingBlockingSvg(
  type: GlazingSystemDiagramType,
  widthMm = 1400,
  heightMm = 2200,
): string {
  const vbW = 420;
  const vbH = 300;
  const x = 60;
  const y = 32;
  const w = 300;
  const h = 216;
  const padSizeW = 30;
  const padSizeH = 8;

  const isDoubleSliding = type === 'sliding';
  const sashSplitX = x + w * 0.5;

  const pads: string[] = [];
  const addPad = (px: number, py: number, pw: number, ph: number, kind: 'bearing' | 'distance', label: string) => {
    const fill = kind === 'bearing' ? '#ef4444' : '#0ea5e9';
    const stroke = kind === 'bearing' ? '#fca5a5' : '#7dd3fc';
    pads.push(
      `<rect x="${px}" y="${py}" width="${pw}" height="${ph}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`,
      `<text x="${px + pw / 2}" y="${py - 4}" text-anchor="middle" font-family="monospace" font-size="8.5" fill="${stroke}">${label}</text>`,
    );
  };

  if (type === 'fixed') {
    // Pevné zasklení COR 70: 2 nosné dole (100 mm od rohů), 2 distanční po stranách nahoře
    addPad(x + 26, y + h - 10, padSizeW, padSizeH, 'bearing', 'Nosná');
    addPad(x + w - 26 - padSizeW, y + h - 10, padSizeW, padSizeH, 'bearing', 'Nosná');
    addPad(x + 4, y + 26, padSizeH, padSizeW, 'distance', 'Dist.');
    addPad(x + w - 12, y + 26, padSizeH, padSizeW, 'distance', 'Dist.');
  } else if (type === 'tilt-turn') {
    // OS okno: úhlopříčné vypodložkování přenášející váhu křídla do spodního pantu (vlevo dole -> vpravo nahoře)
    addPad(x + 24, y + h - 10, padSizeW, padSizeH, 'bearing', 'Nosná (Pant)');
    addPad(x + 4, y + h - 46, padSizeH, padSizeW, 'distance', 'Dist.');
    addPad(x + w - 24 - padSizeW, y + 4, padSizeW, padSizeH, 'bearing', 'Nosná (Nůžky)');
    addPad(x + w - 12, y + 24, padSizeH, padSizeW, 'distance', 'Dist.');
  } else {
    // Posuvná křídla COR 4200 / Vision: nosné přímo nad pojezdovými vozíky v obou křídlech
    const wHalf = w * 0.5 - 12;
    addPad(x + 20, y + h - 10, padSizeW, padSizeH, 'bearing', 'Vozík L');
    addPad(x + wHalf - 46, y + h - 10, padSizeW, padSizeH, 'bearing', 'Vozík P');
    addPad(x + 4, y + 28, padSizeH, padSizeW, 'distance', 'Dist.');
    addPad(sashSplitX + 20, y + h - 10, padSizeW, padSizeH, 'bearing', 'Vozík L');
    addPad(x + w - 50, y + h - 10, padSizeW, padSizeH, 'bearing', 'Vozík P');
    addPad(x + w - 12, y + 28, padSizeH, padSizeW, 'distance', 'Dist.');
  }

  // Odvodňovací drážky 5×30 mm v dolním rámu
  const drainSlots = [x + 36, x + w * 0.5 - 11, x + w - 58]
    .map(
      (sx) =>
        `<rect x="${sx}" y="${y + h + 4}" width="22" height="5" rx="2" fill="#f59e0b"/><text x="${sx + 11}" y="${y + h + 18}" text-anchor="middle" font-family="monospace" font-size="8" fill="#fbbf24">5×30</text>`,
    )
    .join('');

  const typeTitle =
    type === 'fixed'
      ? 'Pevné zasklení (COR 70)'
      : type === 'tilt-turn'
        ? 'Otevíravě-sklopné křídlo (COR 70 OS)'
        : 'Posuvné dveře / Portál (COR 4200 / Vision)';

  const glassDiagonal =
    type === 'tilt-turn'
      ? `<line x1="${x + 14}" y1="${y + h - 14}" x2="${x + w - 14}" y2="${y + 14}" stroke="#f59e0b" stroke-width="1.4" stroke-dasharray="4 3"/>`
      : '';

  const centerStile = isDoubleSliding
    ? `<rect x="${sashSplitX - 5}" y="${y + 6}" width="10" height="${h - 12}" fill="#2b3342" stroke="#64748b" stroke-width="1"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" class="w-full h-auto bg-[#0f131a]">
  <text x="${vbW / 2}" y="18" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="bold" fill="#e2e8f0">${typeTitle} — ČSN EN 12488 (${widthMm} × ${heightMm} mm)</text>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1a2433" stroke="#475569" stroke-width="6"/>
  <rect x="${x + 10}" y="${y + 10}" width="${w - 20}" height="${h - 20}" fill="#0ea5e9" fill-opacity="0.16" stroke="#38bdf8" stroke-width="1.2"/>
  ${centerStile}
  ${glassDiagonal}
  ${pads.join('')}
  ${drainSlots}
  <text x="${vbW / 2}" y="${vbH - 28}" text-anchor="middle" font-family="monospace" font-size="9" fill="#94a3b8">Odsazení podložek: 100 mm od rohu (min. 50 mm od okraje skla, délka podložky 80–100 mm)</text>
  <g font-family="sans-serif" font-size="9.5">
    <rect x="64" y="${vbH - 18}" width="10" height="8" fill="#ef4444"/><text x="78" y="${vbH - 11}" fill="#fca5a5">Nosná podložka</text>
    <rect x="176" y="${vbH - 18}" width="10" height="8" fill="#0ea5e9"/><text x="190" y="${vbH - 11}" fill="#7dd3fc">Distanční podložka</text>
    <rect x="292" y="${vbH - 18}" width="10" height="8" fill="#f59e0b"/><text x="306" y="${vbH - 11}" fill="#fde68a">Odvodnění 5×30 mm</text>
  </g>
</svg>`;
}

/**
 * Výpočet přesných délek EPDM těsnění, silikonování a počtu odvodňovacích drážek
 */
export function computeEpdmAndDrainageSpec(params: WinterGardenParams): {
  readonly gaskets: readonly EpdmAndDrainageSpec[];
  readonly drainageSlotsTotal: number;
  readonly drainageNoteCs: string;
} {
  const { widthMm, depthMm, frontHeightMm, ridgeHeightMm, rafterCount } = params;
  const rafterLenMm = Math.hypot(depthMm, Math.max(150, ridgeHeightMm - frontHeightMm));

  const frontPerimeterM = ((widthMm * 2 + frontHeightMm * 2) / 1000) * 1.015;
  const sidesPerimeterM = (((depthMm * 2 + (frontHeightMm + ridgeHeightMm)) * 2) / 1000) * 1.015;
  const roofSeamsM = ((rafterLenMm * rafterCount * 2 + widthMm * 2) / 1000) * 1.02;

  const drainageSlotsTotal = Math.max(6, Math.ceil(widthMm / 650) * 2 + Math.ceil((depthMm * 2) / 700));

  const gaskets: EpdmAndDrainageSpec[] = [
    {
      profileCode: 'EPDM-261115',
      nameCs: 'Zasklívací těsnění EPDM vnější + vnitřní klínek (sklo 44–52 mm)',
      glassRangeMm: '44 – 52 mm trojsklo',
      totalLengthMeters: Math.round((frontPerimeterM + sidesPerimeterM) * 2 * 10) / 10,
      placementNoteCs: 'Vkládat v celku přes horní rohy s mírným přitlačením (+1.5 % délky), v rozích šikmo zastřihnout 45°.',
    },
    {
      profileCode: 'EPDM-261136',
      nameCs: 'Středové a dorazové komorové těsnění křídel',
      glassRangeMm: 'COR 70 / COR 4200',
      totalLengthMeters: Math.round((frontPerimeterM * 1.35) * 10) / 10,
      placementNoteCs: 'V rozích vulkanizovat nebo slepit kyanoakrylátovým lepidlem na EPDM pro vzduchotěsnost.',
    },
    {
      profileCode: 'EPDM-ROOF-BUTYL',
      nameCs: 'Střešní EPDM těsnění krokví + přítlačných lišt COR Roof',
      glassRangeMm: 'VSG / ESG 44–52 mm',
      totalLengthMeters: Math.round(roofSeamsM * 10) / 10,
      placementNoteCs: 'Nepřerušované vedení po celé délce krokve až přes okapovou hranu žlabu.',
    },
    {
      profileCode: 'SIL-NEUTRAL-OXIME',
      nameCs: 'Neutrální stavební silikon (exteriér kompatibilní s PVB fólií VSG)',
      glassRangeMm: 'Styk sklo–hliník / klempířství',
      totalLengthMeters: Math.round(((widthMm + depthMm * 2) / 1000 + 8) * 10) / 10,
      placementNoteCs: 'VÝHRADNĚ neutrální (alkoxid/oxim) bez obsahu kyseliny octové – nepoužívat acetátový silikon na hrany VSG!',
    },
  ];

  return {
    gaskets,
    drainageSlotsTotal,
    drainageNoteCs: `Odvodňovací drážky 5×30 mm s černými větracími krytkami (max. rozteč 600–700 mm, vždy 2 drážky v každém poli, min. 50 mm od rohu rámu). Celkem ${drainageSlotsTotal} ks krytek.`,
  };
}

/**
 * 7-fázový technologický montážní postup na stavbě pro Cortizo & IZOS
 */
export function generateSevenPhaseInstallationProtocol(
  params: WinterGardenParams,
): readonly InstallationPhaseStep[] {
  const wallGlass = resolveIzosGlassSpec(params.glassTint, params.glassType, 'wall');
  const roofGlass = resolveIzosGlassSpec(params.roofGlassTint, params.glassType, 'roof');
  const rafterLenMm = Math.round(Math.hypot(params.depthMm, Math.max(150, params.ridgeHeightMm - params.frontHeightMm)));

  return [
    {
      phaseNumber: 1,
      titleCs: '1. Stavební připravenost a zaměření laserem',
      normRef: 'ČSN 74 6077 / ČSN 73 0212',
      criticalCheckCs: `Tolerance rovinnosti základové desky a zdiva domu max. ±2.0 mm / 1 m (na šířce ${params.widthMm} mm max. ±3.5 mm).`,
      stepsCs: [
        'Vyznačit křížovým rotačním laserem čistou podlahovou váhorys ±0.00 m a osu napojení pozednice na nosnou fasádu domu.',
        'Zkontrolovat připravenost elektroinstalace 230 V / 24 V DC pro LED krokve, větrací světlík a screenové rolety.',
        'Ověřit úhlopříčky půdorysu základové desky (rozdíl úhlopříček max. 3 mm) a přítomnost hydroizolace pod prahy.',
      ],
    },
    {
      phaseNumber: 2,
      titleCs: '2. Kotvení nosných profilů, přerušení tepelných mostů & připojovací spára',
      normRef: 'ČSN 74 6077 & ČSN 73 0540-2',
      criticalCheckCs: 'Tři funkční roviny spáry: parotěsná uvnitř (Sd > 50 m), tepelná izolace uprostřed, paropropustná komprimační páska venku.',
      stepsCs: [
        'Pod spodní prahy COR 4200 a patky sloupků osadit tepelněizolační podkladový profil Purenit tl. min. 40–60 mm.',
        'Kotvit pozednici COR Roof do nosného zdiva domu chemickými kotvami M10/M12 s nerezovými závitovými tyčemi A4 (rozteč max. 500 mm).',
        'Aplikovat interiérovou parotěsnou pásku po obvodu styku rámů se zdivem před finálním zapravením špalet.',
      ],
    },
    {
      phaseNumber: 3,
      titleCs: '3. Montáž hliníkového skeletu Cortizo (pozice, krokve, utahovací momenty)',
      normRef: 'Katalog Cortizo COR 70 / COR Roof / ČSN EN 1993',
      criticalCheckCs: `Utahovací momenty nerezových šroubů A2/A4: M6 = 8 Nm, M8 = 18 Nm, M10 = 35 Nm. Délka krokve ${rafterLenMm} mm (${params.rafterCount} ks).`,
      stepsCs: [
        'Postavit přední rohové sloupky COR 70 a spojit je předním nosným okapovým žlabem COR Roof 140 mm.',
        'Osadit hřebenové a střešní krokve 50×120 mm do T-spojek na pozednici a okapu; zkontrolovat spád odvodnění.',
        'Všechny nerezové šrouby A2/A4 utáhnout momentovým klíčem a ošetřit řezané plochy Al profilů ochranným nátěrem.',
      ],
    },
    {
      phaseNumber: 4,
      titleCs: '4. Osazení a vypodložkování izolačních skel IZOS dle ČSN EN 12488',
      normRef: 'ČSN EN 12488 & Technické předpisy IZOS',
      criticalCheckCs: `Stěny: ${wallGlass.name} · Střecha: ${roofGlass.name}. Manipulace nad 50 kg výhradně vakuovými přísavkami.`,
      stepsCs: [
        'Před vložením tabule vyčistit zasklívací falc, ověřit průchodnost odvodňovacích drážek 5×30 mm a vložit vnější EPDM těsnění.',
        'Rozmístit plastové nosné a distanční podložky (tvrdost Shore A 70–85, šířka > tloušťka skla) 100 mm od rohů dle schématu výše.',
        'Střešní skla ukládat jeřábem / vakuovým manipulátorem na krokve, zajistit dolní nerezovou pojistkou proti sjíždění skla po spádu.',
      ],
    },
    {
      phaseNumber: 5,
      titleCs: '5. Instalace EPDM těsnění, přítlačných lišt a klempířského napojení',
      normRef: 'ČSN 73 3610 (Klempířské práce)',
      criticalCheckCs: 'Zaklapnutí hliníkových zasklívacích lišt od rohů ke středu, dotažení střešních přítlačných lišt každých 250 mm.',
      stepsCs: [
        'Namontovat hliníkové přítlačné lišty s vloženým EPDM těsněním šrouby A2 5.5×38 mm po 250 mm a naklapnout krycí víčka.',
        'Utěsnit horní napojení pozednice na fasádu domu klempířskou okapnicí s dilatační drážkou a neutrálním silikonem (nikdy acetátovým!).',
        'Naklapnout vnitřní zasklívací lišty obvodových rámů COR 70 a zatlačit klínovou EPDM gumu.',
      ],
    },
    {
      phaseNumber: 6,
      titleCs: '6. Montáž a seřízení posuvných systémů / kování a zkouška odvodnění',
      normRef: 'ČSN EN 14351-1',
      criticalCheckCs: 'Kontrola lehkého chodu křídel COR 4200, přítlaku zámku Cortizo 301052 a plynulého odtoku vody do žlabu.',
      stepsCs: [
        'Zavěsit posuvná křídla do kolejnice COR 4200, výškově vyvážit tandemové pojezdové vozíky a seřídit dorazy labyrintu.',
        'Seřídit excentry a třídílné panty Dr. Hahn u vchodových dveří Millennium Plus, otestovat 3/5bodové zamykání.',
        'Provést vodní test střechy a žlabu konví vody (min. 10 l/min) a zkontrolovat bezchybný odtok ze všech odvodňovacích krytek.',
      ],
    },
    {
      phaseNumber: 7,
      titleCs: '7. Závěrečná kontrola kvality, údržbový manuál a předávací protokol',
      normRef: 'Vyhláška č. 190/2024 Sb. / Záruka Cortizo & IZOS',
      criticalCheckCs: 'Odstranit ochranné fólie z profilů nejpozději do 14 dnů od montáže (ochrana proti zapečení UV zářením).',
      stepsCs: [
        'Společně s investorem prověřit funkčnost posuvů, klik, střešního větrání Hautau FL 190, screenů i 24V LED osvětlení.',
        'Předat investorovi návod na čištění práškově lakovaných profilů (neutrální pH 5–8) a mazání kování 1× ročně.',
        'Podepsat předávací protokol se záznamy kontroly připojovací spáry a štítkem CE dle ČSN EN 14351-1.',
      ],
    },
  ];
}

/**
 * Vygeneruje kompletní tisknutelný HTML posudek ČSN / NSZ + Technologický postup montáže (pro PDF tisk nebo uložení)
 */
export function buildNormsAndInstallationHtmlReport(
  params: WinterGardenParams,
  report: CzechNormsFullReport,
  diagramType: GlazingSystemDiagramType = 'sliding',
): string {
  const protocol = generateSevenPhaseInstallationProtocol(params);
  const { gaskets, drainageSlotsTotal, drainageNoteCs } = computeEpdmAndDrainageSpec(params);
  const diagramSvg = generateGlazingBlockingSvg(diagramType, Math.round(params.widthMm / Math.max(2, params.frontSliderSashes)), params.frontHeightMm);

  const badge = (light: 'pass' | 'warning' | 'fail') =>
    light === 'pass'
      ? '<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:3px;font-weight:bold;">SPLŇUJE ČSN</span>'
      : light === 'warning'
        ? '<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:3px;font-weight:bold;">POZOR / UPŘESNIT</span>'
        : '<span style="background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:3px;font-weight:bold;">NEVYHOVUJE</span>';

  return `<!DOCTYPE html>
<html lang="cs">
<head>
  <meta charset="UTF-8" />
  <title>Posudek ČSN / NSZ & Technologický postup montáže — Cortizo & IZOS</title>
  <style>
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 28px; line-height: 1.45; font-size: 12px; }
    h1 { font-size: 19px; border-bottom: 2px solid #0284c7; padding-bottom: 6px; margin-bottom: 8px; }
    h2 { font-size: 14px; color: #0369a1; margin-top: 20px; border-left: 4px solid #0284c7; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; }
    .box { border: 1px solid #cbd5e1; padding: 10px 12px; margin: 10px 0; background: #f8fafc; }
    .phase { border: 1px solid #cbd5e1; padding: 10px; margin-bottom: 10px; page-break-inside: avoid; }
    .svg-wrap { background: #0f131a; padding: 10px; max-width: 620px; margin: 10px 0; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>Technický posudek ČSN / NSZ &amp; Technologický postup montáže</h1>
  <div><strong>Sestava:</strong> Zimní zahrada Cortizo COR 70 / COR 4200 / COR Roof &amp; IZOS · <strong>Rozměry:</strong> ${params.widthMm} × ${params.depthMm} mm (H1 ${params.frontHeightMm} / H2 ${params.ridgeHeightMm} mm) · <strong>Datum:</strong> ${new Date().toLocaleDateString('cs-CZ')}</div>

  <h2>1. Legislativní a normativní vyhodnocení (NSZ 283/2021 Sb. &amp; ČSN)</h2>
  <table>
    <thead><tr><th>Oblast posouzení</th><th>Stav</th><th>Technický výsledek</th></tr></thead>
    <tbody>
      <tr>
        <td><strong>Nový stavební zákon (283/2021 Sb.)</strong></td>
        <td>${badge(report.buildingAct.trafficLight)}</td>
        <td><strong>${report.buildingAct.statusHeadlineCs}</strong><br/><small>${report.buildingAct.legalBasisCs} — ${report.buildingAct.reasonsCs.join(' ')}</small></td>
      </tr>
      <tr>
        <td><strong>Sníh (ČSN EN 1991-1-3) &amp; Vítr (ČSN EN 1991-1-4)</strong></td>
        <td>${badge(report.structuralLoad.trafficLight)}</td>
        <td>Oblast sněhu ${report.structuralLoad.snowZone} (${report.structuralLoad.skKnM2} kN/m²), větru ${report.structuralLoad.windZone} (${report.structuralLoad.windSpeedMs} m/s). ${report.structuralLoad.summaryCs}</td>
      </tr>
      <tr>
        <td><strong>Bezpečnostní sklo (ČSN 74 3305 &amp; EN 12600)</strong></td>
        <td>${badge(report.safetyGlazing.roofSafetyLight === 'fail' || report.safetyGlazing.wallSafetyLight === 'fail' ? 'fail' : report.safetyGlazing.wallSafetyLight === 'warning' || report.safetyGlazing.roofSafetyLight === 'warning' ? 'warning' : 'pass')}</td>
        <td>${report.safetyGlazing.alertsCs.length === 0 ? 'Stěnové i střešní zasklení splňuje požadavky na bezpečnostní VSG/ESG sklo.' : report.safetyGlazing.alertsCs.join('<br/>')}</td>
      </tr>
      <tr>
        <td><strong>Tepelná ochrana &amp; Spára (ČSN 73 0540-2 / 74 6077)</strong></td>
        <td>${badge(report.thermalAndJoint.trafficLight)}</td>
        <td>${report.thermalAndJoint.summaryCs}</td>
      </tr>
    </tbody>
  </table>

  <h2>2. Zasklívací podložky (ČSN EN 12488) &amp; Odvodnění</h2>
  <div class="svg-wrap">${diagramSvg}</div>
  <div class="box"><strong>Odvodnění (${drainageSlotsTotal} ks drážek):</strong> ${drainageNoteCs}</div>
  <table>
    <thead><tr><th>Kód</th><th>EPDM / Tmel</th><th>Rozsah</th><th>Délka</th><th>Montážní pokyn</th></tr></thead>
    <tbody>
      ${gaskets.map((g) => `<tr><td>${g.profileCode}</td><td>${g.nameCs}</td><td>${g.glassRangeMm}</td><td><strong>${g.totalLengthMeters} bm</strong></td><td>${g.placementNoteCs}</td></tr>`).join('')}
    </tbody>
  </table>

  <h2>3. Technologický postup montáže na stavbě (7 fází)</h2>
  ${protocol
    .map(
      (p) => `<div class="phase">
    <div><strong>${p.titleCs}</strong> <small>(${p.normRef})</small></div>
    <div style="color:#0369a1;margin:4px 0;"><strong>Kritická kontrola:</strong> ${p.criticalCheckCs}</div>
    <ul style="margin:4px 0 0 18px;">${p.stepsCs.map((s) => `<li>${s}</li>`).join('')}</ul>
  </div>`,
    )
    .join('')}
</body>
</html>`;
}
