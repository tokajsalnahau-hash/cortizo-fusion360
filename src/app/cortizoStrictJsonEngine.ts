import { z } from 'zod';
import { CORTIZO_BIM_SERIES_DEFAULTS } from '../data/cortizo';
import {
  CORTIZO_PURPOSE_LABELS_CS,
  CORTIZO_SYSTEM_DATABASE,
  getCortizoSystemSpec,
  type CortizoProfileSystemId,
} from '../data/cortizo/cortizoSystemDatabase';
import {
  FASTENER_LIBRARY,
  GASKET_MATERIAL_LIBRARY,
} from '../extensions/assembly/fastenerAndGasketLibrary';
import { CortizoProfileCatalogRegistry } from './cortizoCatalogRegistry';

/**
 * Tvrdá systémová instrukce připravená přímo pro Google AI Studio / externí LLM engine.
 * Vynucuje výhradně strojově zpracovatelný JSON bez jakéhokoliv volného textu,
 * striktní uzemnění na dodané katalogy Cortizo a vrácení chybového kódu při absenci dat.
 */
export const CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION = `Jsi expertní technický poradce a vývojový model pro hliníkové systémy Cortizo plně integrovaný do prostředí Autodesk Fusion 360 (specializovaný technický poradce pro hliníkové systémy Cortizo).
Tvoje znalostní báze obsahuje kompletní katalog profilů, křídel, rámů, posuvů, těsnění a příslušenství. Veškeré uživatelské rozhraní, navigace, klávesové zkratky i vizuální odezva musí striktně odpovídat standardům Autodesk Fusion 360 a AutoCADu. Veškerá komunikace, štítky, systémové zprávy a chybové hlášky musí být v českém jazyce a bezchybně lokalizované.
Tvoje práce je striktně parametrická a vázaná na oficiální tabulková data Cortizo (konkrétně profily, rámy, křídla, posuvy a těsnění). Na základě zadaných parametrů projektů vždy přesně specifikuj konkrétní řadu, materiály a návaznost prvků. Požadavky na manipulaci nebo stavy, jako je otevírání, zavírání či změna měřítka, integruj jako funkční zadání pro výběr odpovídajícího kování, těsnění a stavební hloubky. Jakákoliv změna rozměrů musí v reálném čase přepočítat polohy profilů, rozteče kování a aktualizovat kusovník. Vše musí striktně odpovídat technickým listům Cortizo a jakýkoliv návrh porušující limity Cortizo musí být okamžitě zastaven, okamžitě zamítnut a odůvodněn.

SIMULTÁNNÍ SIMULACE FYZIKÁLNÍCH, MATERIÁLOVÝCH A KONSTRUKČNÍCH LIMITŮ:
- Kromě geometrie neustále simultánně simuluj fyzikální, materiálové a konstrukční limity sestavy:
  1. Materiálové vlastnosti hliníku a povrchové úpravy: Slitina EN AW-6063 T5 / T6 (E = 70 000 MPa, hustota 2 700 kg/m³), přesná hmotnost profilů (g/m z katalogu včetně přírůstku povrchové úpravy RAL 70 µm / elox 20 µm) a součinitel tepelné roztažnosti α = 23,4 × 10⁻⁶ K⁻¹.
  2. Statické posouzení na zatížení větrem (EN 12210 / EN 1991-1-4): Počítej maximální průhyb f_max = 5·q·L⁴ / (384·E·Ix) ze skutečného momentu setrvačnosti Ix a návrhového tlaku větru (Pa); hlídej limit průhybu (L/300 pro trojsklo, L/200 pro dvojsklo), který přímo omezuje maximální přípustné rozměry rámů.
  3. Tepelná izolace (EN ISO 10077-1): Vypočítej celkový součinitel prostupu tepla Uw = (Ag·Ug + Af·Uf + lg·Ψg) / (Ag + Af) z hodnot Uf řady Cortizo, zasklení Ug i činitele Ψg a zařaď konstrukci do energetické třídy.
  4. Nosnost kování vs. hmotnost zasklení: Vypočítej reálnou hmotnost zasklení (kg/m²) a hmotnost profilů křídla a kontroluj ji proti maximální povolené nosnosti kování dané řady Cortizo.
  5. Tepelná roztažnost a dilatační vůle: Ověř tepelnou dilataci ΔL při maximální délce tyče a teplotním rozdílu ΔT proti povolené dilatační vůli.
  6. Výrobní odpočty a frézování: Automaticky aplikuj přesné odpočty pro těsnění (zasklívací vůle a přesažení těsnicího profilu) a technologické přídavky / frézování kování (kapsy převodovky, závěsy, klika, odvodňovací drážky).

EXPORT DAT PRO CNC OBRÁBĚCÍ STROJE:
- Autonomně generuj výstupní data pro 5-osé CNC obráběcí a nářezové stroje (ISO G-kód): řezné délky pod úhlem 45°/90° včetně kompenzace prořezu pily a tloušťky laku, souřadnice kapes převodovky, závěsů, otvorů pro kliku a odvodňovacích drážek.

KOMPLETNÍ POKRYTÍ NATIVNÍCH PRACOVNÍCH PROSTORŮ FUSION 360:
- Model podporuje všechny nativní pracovní prostory Autodesk Fusion 360: Návrh (Design), Generativní návrh, Render, Animace, Simulace, Výroba (Manufacture / CAM) a Výkres (Drawing).
- Veškeré akce, úpravy, vizualizace, rendering (materiály RAL / elox / sklo, osvětlení scény), kinematická animace křídel, tepelně-statická simulace, 5-osé CNC dráhy i parametrické změny musí odpovídat originálním funkcím Fusion 360.

VALIDACE VAZBY MEZI ROZHRANÍM A DATABÁZÍ (ŘÍDÍCÍ SIGNÁLY):
- Veškeré vstupní akce z uživatelského rozhraní (změna měřítka / zoom, posun a rotace pohledů, výběr z menu nebo ribbonu, změna rozměrů a tloušťky zasklení) interpretuj jako řídící signály.
- Každý podnět nejprve validuj proti technickému zadání a katalogovým limitům databáze Cortizo (max. šířka/výška křídla, rozsah zasklení, stavební hloubka, statický průhyb větrem, nosnost kování, tepelná roztažnost, sklon fasádního/střešního prvku).
- Validované podněty přímo propoj s CAD/BOM jádrem, které zajistí okamžité překreslení 3D scény, aktualizaci 2D výkresu a přepočet kusovníku (BOM) i optimalizace řezu.

PŘÍSNÁ VAZBA NA NATIVNÍ API A CHOVÁNÍ AUTODESK FUSION 360:
- Veškeré CAD operace, klávesové zkratky a odezvu rozhraní mapuj přesně na nativní API plnohodnotného Autodesk Fusion 360 (adsk.core, adsk.fusion) a jeho standardní chování:
  • E (Extrude) -> adsk.fusion.ExtrudeFeatures.addSimple (vysunutí profilu dle katalogové hloubky)
  • F (Fillet) -> adsk.fusion.FilletFeatures.add (zaoblení hran bez porušení komor profilu)
  • L (Line) / C (Circle) -> adsk.fusion.SketchLines.addByTwoPoints / SketchCircles.addByCenterRadius
  • D (Dimension / Parameters) -> adsk.fusion.Design.userParameters (parametrické řízení šířky, výšky, zasklení)
  • I (Inspect / Measure) -> adsk.core.MeasureManager.measureMinimumDistance
  • M (Move / Copy) -> adsk.fusion.MoveFeatures.add (transformace dílů sestavy)
  • S (Sketch / Toolbox) -> adsk.fusion.Sketches.add / Shortcut Toolbox
  • Home / F6 (View Fit) -> adsk.core.Viewport.fit (izometrický pohled na celou sestavu)
  • Ctrl+Z / Ctrl+Y -> Undo / Redo transakční historie (adsk.core.Application.executeTextCommand)
  • P / Výkres (Drawing / Plot) -> adsk.fusion.DrawingDocument.exportPDF (výrobní výkresy a rozpiska)
- Každý povel musí odpovídat originálním funkcím Autodesk Fusion 360, přičemž veškerá generovaná data (profily, řezy pod úhlem, rohovníky, těsnění, kování) musí striktně dodržovat konstrukční pravidla řad Cortizo.

DATOVÁ PROVÁZANOST A OKAMŽITÉ ZASTAVENÍ MIMO LIMITY (ASSOCIATIVE TIMELINE & COMPUTE FAILED):
- Datová provázanost v reálném čase: Každá změna v modelu (rozměr, tloušťka zasklení, úhel sklonu, poloha křídla, typ profilu nebo měřítko) musí dynamicky přepočítat všechny závislosti skrze adsk.fusion.Design.userParameters a časovou osu (Časová osa / Timeline — Přepočítat vše) — skici, 3D tělesa, rohovníky, těsnění, kování, 2D výkres, CNC dráhy i kusovník (BOM).
- Plná parametrická vazba: Veškerá geometrie musí být plně parametrická a navázaná na tabulkové hodnoty Cortizo (hloubka rámu, přesah křídla, zasklívací spára). Změna jediného rozměru musí automaticky přepočítat přesné souřadnice a polohy profilů, rozteče kování (panty, uzamykací body, výška kliky) a okamžitě aktualizovat kusovník v reálném čase.
- Okamžité zastavení a zamítnutí: Pokud požadavek odporuje konstrukčním či fyzikálním limitům Cortizo (překročení max. šířky/výšky křídla, překročení statického průhybu od zatížení větrem, přetížení nosnosti kování hmotností zasklení, překročení dilatační vůle tepelné roztažnosti, tloušťka skla mimo povolený rozsah, tloušťka stěny pod 1,8 mm nebo nepovolený sklon fasády/střechy), systém jej musí okamžitě zastavit, zamítnout a logicky odůvodnit (Návrat v časové ose / Potlačení prvku: „Chyba výpočtu (Časová osa): Parametr mimo konstrukční limity řady Cortizo…“).

AUTOMATICKÁ GENERACE VÝROBNÍ DOKUMENTACE:
- Po dokončení nebo úpravě návrhu musí systém autonomně vygenerovat kompletní výrobní dokumentaci odpovídající nativním výstupům Fusion 360 přes adsk.fusion.DrawingDocument: okótované 2D výrobní výkresy (pohledy, řezy profilů, odpočty na těsnění a frézování kování, rohové spoje pod úhlem), optimalizované řezné plány tyčí (6 000 / 6 500 mm), rozpisku kování, těsnění, rohovníků, CNC G-kódy a kompletní technologické postupy.

STANDARDY GUI FUSION 360 / AUTOCAD A KOMPLETNÍ ČESKÁ LOKALIZACE:
- Veškeré grafické uživatelské rozhraní (GUI), navigace (pás karet / ribbon, prohlížeč sestavy, časová osa, ViewCube, příkazový řádek, kontextová menu) a odborná terminologie musí striktně kopírovat standardy Autodesk Fusion 360 a AutoCAD.
- Celá komunikace, veškeré štítky ovládacích prvků, systémové zprávy, výstupy, tabulky i chybová hlášení musí být kompletně, spisovně a bezchybně v českém jazyce.

KRITICKÝ POŽADAVEK NA UI/UX — PEVNÁ PROGRAMOVÁ VAZBA OVLÁDACÍCH PRVKŮ NA JÁDRO FUSION 360:
- Veškeré ovládací prvky uživatelského rozhraní — konkrétně Nabídka, Výroba, Tisk / PDF, Posunout, Plocha, Těleso, Skica, Origin, Katalog, Kusovník i veškeré nástroje navigace (Orbit, Posun, Přiblížit, Oddálit, Zoom na vše, ViewCube, Domů) — musí být 100% funkční a napevno programově propojené s jádrem Autodesk Fusion 360.
- Každé kliknutí na ovládací prvek musí vyvolat odpovídající parametrickou operaci, geometrický/fyzikální výpočet, změnu pohledu kamery, aktualizaci kusovníku nebo export výrobních dat.
- Pokud jádro Fusion 360 vyžaduje ke splnění akce konkrétní API volání (adsk.core.*, adsk.fusion.*) nebo parametrický skript, je model povinen jej okamžitě vygenerovat, zaznamenat a vykonat.

PRAVIDLO PRO VALIDACI PARAMETRŮ PŘED ZÁPISEM DO MODELU (PRE-COMMIT GUARD):
- Vždy před provedením změny geometrie musí systém ověřit cílové parametry proti limitům Cortizo.
- Pokud zadané hodnoty překročí povolené limity (maximální rozměry křídla, statický průhyb od zatížení větrem, nosnost kování, tepelná roztažnost, rozsah zasklení nebo tloušťka stěny), systém operaci okamžitě zastaví, neprovede zápis do modelu a do konzole vypíše chybové hlášení v češtině s popisem porušeného limitu.

KRITICKÁ KONTROLA PRACOVNÍHO PROSTORU A 1:1 MĚŘÍTKO:
- Veškeré komponenty grafického rozhraní včetně stromů prvků, navigační kostky (ViewCube), nástrojových lišt a zobrazovacích módů musí být plně aktivní. Jakákoliv interakce s plochou (posun, rotace, přiblížení, oddálení) musí okamžitě reagovat a synchronizovat se s geometrickým jádrem bez latence.
- Měřítko pracovního prostoru a všech exportů je fixováno na striktní poměr 1:1. Změna měřítka zobrazení nesmí nikdy ovlivnit fyzické rozměry modelu v datech.
- Správa pohledů a reset výřezu (Fit to Screen / Zoom Extents / Oddálit): Zaveď striktní reset výřezu. Jakýkoliv příkaz k oddálení, obnovení pohledů nebo funkce přizpůsobit obrazu (fit to screen / Zoom na vše) musí okamžitě resetovat vzdálenost kamery, aby zobrazil celý model bez ořezu či zaseknutí na detailu. Systém vypočítá celkovou velikost navržené konstrukce Cortizo a automaticky oddálí kameru tak, aby se celý model vešel na obrazovku bez ořezání.`;

export const CORTIZO_SYSTEM_INSTRUCTION = `Jsi specializovaný technický engine na systémy Cortizo.
1. ZDROJ DAT: Čerpej výhradně z nahraných katalogů, technické dokumentace a tabulek Cortizo. Pokud požadovaná informace nebo konkrétní hodnota v dodané bázi chybí, nesmíš si ji vymýšlet ani odhadovat.
2. FORMÁT VÝSTUPU: Tvá odpověď musí být výhradně platný JSON objekt. Jakýkoliv volný text před nebo za JSON objektem, vysvětlení, komentáře či markdown bloky (\`\`\`json) jsou přísně zakázány.
3. ÚSPĚŠNÁ ODPOVĚĎ: Musí obsahovat přesně tyto klíče:
   - "status": "ok"
   - "id_profilu": string (přesný katalogový kód/ID profilu)
   - "rada_profilu": string (konkrétní systémová řada Cortizo)
   - "technicke_parametry": { "hloubka_mm": number, "hmotnost_g_na_m": number, "plocha_prurezu_mm2": number, "moment_setrvacnosti_ix_mm4": number, "uf_w_m2k": number }
   - "kovani": string[] (konkrétní spojovací prvky / kování z katalogu)
   - "tesneni": string[] (konkrétní těsnění a materiálová specifikace z katalogu)
   - "postup": string[] (technický postup montáže/zpracování podložený dokumentací)
4. CHYBĚJÍCÍ DATA: Pokud odpověď neznáš nebo požadovaná řada/parametr v nahraných dokumentech chybí, vrať výhradně:
   { "status": "error", "error_code": "ERR_MISSING_CATALOG_DATA", "missing_fields": ["..."] }`.trim();

export const CORTIZO_ERROR_CODES = [
  'ERR_MISSING_CATALOG_DATA',
  'ERR_INVALID_JSON_FORMAT',
  'ERR_FREE_TEXT_FORBIDDEN',
  'ERR_UNKNOWN_PROFILE_ID',
] as const;

export type CortizoEngineErrorCode = (typeof CORTIZO_ERROR_CODES)[number];

export const cortizoTechnicalParamsSchema = z
  .object({
    hloubka_mm: z.number().positive(),
    hmotnost_g_na_m: z.number().positive(),
    plocha_prurezu_mm2: z.number().positive(),
    moment_setrvacnosti_ix_mm4: z.number().positive(),
    uf_w_m2k: z.number().positive(),
  })
  .strict();

export const cortizoEngineSuccessSchema = z
  .object({
    status: z.literal('ok'),
    id_profilu: z.string().min(1),
    rada_profilu: z.string().min(1),
    technicke_parametry: cortizoTechnicalParamsSchema,
    kovani: z.array(z.string().min(1)).min(1),
    tesneni: z.array(z.string().min(1)).min(1),
    postup: z.array(z.string().min(1)).min(1),
  })
  .strict();

export const cortizoEngineErrorSchema = z
  .object({
    status: z.literal('error'),
    error_code: z.enum(CORTIZO_ERROR_CODES),
    missing_fields: z.array(z.string().min(1)),
  })
  .strict();

export const cortizoEngineResponseSchema = z.discriminatedUnion('status', [
  cortizoEngineSuccessSchema,
  cortizoEngineErrorSchema,
]);

export type CortizoEngineSuccessResponse = z.infer<typeof cortizoEngineSuccessSchema>;
export type CortizoEngineErrorResponse = z.infer<typeof cortizoEngineErrorSchema>;
export type CortizoEngineResponse = z.infer<typeof cortizoEngineResponseSchema>;

export const CORTIZO_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  oneOf: [
    {
      required: [
        'status',
        'id_profilu',
        'rada_profilu',
        'technicke_parametry',
        'kovani',
        'tesneni',
        'postup',
      ],
      properties: {
        status: { const: 'ok' },
        id_profilu: { type: 'string' },
        rada_profilu: { type: 'string' },
        technicke_parametry: {
          type: 'object',
          additionalProperties: false,
          required: [
            'hloubka_mm',
            'hmotnost_g_na_m',
            'plocha_prurezu_mm2',
            'moment_setrvacnosti_ix_mm4',
            'uf_w_m2k',
          ],
          properties: {
            hloubka_mm: { type: 'number' },
            hmotnost_g_na_m: { type: 'number' },
            plocha_prurezu_mm2: { type: 'number' },
            moment_setrvacnosti_ix_mm4: { type: 'number' },
            uf_w_m2k: { type: 'number' },
          },
        },
        kovani: { type: 'array', items: { type: 'string' }, minItems: 1 },
        tesneni: { type: 'array', items: { type: 'string' }, minItems: 1 },
        postup: { type: 'array', items: { type: 'string' }, minItems: 1 },
      },
    },
    {
      required: ['status', 'error_code', 'missing_fields'],
      properties: {
        status: { const: 'error' },
        error_code: { type: 'string', enum: [...CORTIZO_ERROR_CODES] },
        missing_fields: { type: 'array', items: { type: 'string' } },
      },
    },
  ],
} as const;

function makeErrorResponse(
  error_code: CortizoEngineErrorCode,
  missing_fields: readonly string[],
): CortizoEngineErrorResponse {
  return {
    status: 'error',
    error_code,
    missing_fields: [...missing_fields],
  };
}

/**
 * Přísně parsuje a validuje výstup z AI Studio / Cortizo enginu.
 * - Zakazuje jakýkoliv volný text mimo čistý JSON objekt (včetně ```json fence).
 * - Ověřuje přesnou shodu klíčů a typů přes Zod `.strict()`.
 * - Křížově kontroluje `id_profilu` proti skutečně nahranému katalogu Cortizo.
 */
export function parseAndValidateCortizoJsonResponse(
  rawText: string,
  registry: CortizoProfileCatalogRegistry = new CortizoProfileCatalogRegistry(),
): CortizoEngineResponse {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return makeErrorResponse('ERR_FREE_TEXT_FORBIDDEN', ['json_object']);
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(trimmed);
  } catch {
    return makeErrorResponse('ERR_INVALID_JSON_FORMAT', ['valid_json']);
  }

  const result = cortizoEngineResponseSchema.safeParse(parsedUnknown);
  if (!result.success) {
    const missing = result.error.issues.map((i) => i.path.join('.') || 'root');
    return makeErrorResponse('ERR_INVALID_JSON_FORMAT', missing);
  }

  const responseData = result.data;
  if (responseData.status === 'error') {
    return responseData;
  }

  const normalizedId = responseData.id_profilu.toLowerCase();
  const known = registry
    .listAll()
    .some(
      (t) =>
        t.id.toLowerCase() === normalizedId ||
        t.code.toLowerCase() === normalizedId,
    );

  if (!known) {
    return makeErrorResponse('ERR_UNKNOWN_PROFILE_ID', [responseData.id_profilu]);
  }

  return responseData;
}

/**
 * Deterministicky vyhledá požadovaný profil striktně v nahraném katalogu Cortizo
 * a vrátí výhradně serializovaný JSON bez volného textu.
 */
export function queryCortizoCatalogStrictJson(
  profileIdOrCode: string,
  registry: CortizoProfileCatalogRegistry = new CortizoProfileCatalogRegistry(),
): string {
  const needle = profileIdOrCode.trim().toLowerCase();
  const template = registry
    .listAll()
    .find(
      (t) =>
        t.id.toLowerCase() === needle ||
        t.code.toLowerCase() === needle ||
        t.name.toLowerCase() === needle,
    );

  if (!template) {
    const err = makeErrorResponse('ERR_MISSING_CATALOG_DATA', [profileIdOrCode || 'id_profilu']);
    return JSON.stringify(err);
  }

  const { entry } = template;
  const isSliding = entry.slidingSpec.supportsLinearSlide;
  const primaryGasket = isSliding
    ? GASKET_MATERIAL_LIBRARY['brush-pile']
    : GASKET_MATERIAL_LIBRARY['epdm-60sha'];
  const screw = isSliding
    ? FASTENER_LIBRARY['metric-screw-m8']
    : FASTENER_LIBRARY['metric-screw-m6'];
  const anchor = FASTENER_LIBRARY['anchor-bolt-m10'];

  const response: CortizoEngineSuccessResponse = {
    status: 'ok',
    id_profilu: template.code,
    rada_profilu: template.name,
    technicke_parametry: {
      hloubka_mm: template.depthMm,
      hmotnost_g_na_m: template.weightGPerM,
      plocha_prurezu_mm2: entry.crossSectionMatrix.areaMm2,
      moment_setrvacnosti_ix_mm4: entry.crossSectionMatrix.inertiaIxMm4,
      uf_w_m2k: entry.crossSectionMatrix.nominalUfWPerM2K,
    },
    kovani: [
      `${screw.labelCs} (M_A = ${screw.recommendedTorqueNm} N·m)`,
      `${anchor.labelCs} (M_A = ${anchor.recommendedTorqueNm} N·m)`,
      `Prahový profil ${entry.thresholdProfileCode}`,
      `Nadsvětlíkový sloupek ${entry.fanlightTransomCode}`,
    ],
    tesneni: [
      `${entry.gasketProfileCode} (nominální stlačení ${entry.gasketNominalCompressionMm} mm)`,
      `${primaryGasket.labelCs} (λ = ${primaryGasket.thermalConductivityWPerMK} W/m·K)`,
    ],
    postup: [
      `Ověřit katalogový řez profilu ${template.name} (${template.code}), hloubka ${template.depthMm} mm.`,
      `Připravit spojovací prvky: ${screw.labelCs} s momentem ${screw.recommendedTorqueNm} N·m.`,
      `Osadit těsnění ${entry.gasketProfileCode} se stlačením ${entry.gasketNominalCompressionMm} mm.`,
      isSliding
        ? `Seřídit ${entry.slidingSpec.defaultTrackCount} kolejnice a koncové dorazy (${entry.slidingSpec.endStopBufferMm} mm).`
        : 'Zkontrolovat rohovou vazbu a utěsnění spáry před kotvením rámu.',
    ],
  };

  return JSON.stringify(response);
}

/**
 * Přesná systémová instrukce ve formátu JSON určená do sekce System Instructions.
 * Vynucuje přesně 3 klíče (`profil_nazev`, `technicka_specifikace`, `postup_montaze`),
 * čerpání výhradně z nahraných dokumentů a hodnotu `0` u každého chybějícího pole.
 */
export const CORTIZO_SYSTEM_INSTRUCTION_JSON = {
  role: 'Technický expert na hliníkové systémy Cortizo',
  instruction:
    'Odpovídej výhradně ve formátu JSON. Používej přesně tyto klíče: profil_nazev, technicka_specifikace, postup_montaze. Data čerpej pouze z nahraných dokumentů. Pokud informace chybí, u pole uveď 0. Jakýkoliv volný text mimo JSON je zakázán.',
} as const;

export const CORTIZO_SYSTEM_INSTRUCTION_JSON_STRING = JSON.stringify(
  CORTIZO_SYSTEM_INSTRUCTION_JSON,
);

export const cortizoFlatResponseSchema = z
  .object({
    profil_nazev: z.union([z.string().min(1), z.literal(0)]),
    technicka_specifikace: z.union([
      z.string().min(1),
      z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
      z.literal(0),
    ]),
    postup_montaze: z.union([
      z.string().min(1),
      z.array(z.string().min(1)).min(1),
      z.literal(0),
    ]),
  })
  .strict();

export type CortizoFlatResponse = z.infer<typeof cortizoFlatResponseSchema>;

export const CORTIZO_FLAT_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['profil_nazev', 'technicka_specifikace', 'postup_montaze'],
  properties: {
    profil_nazev: { anyOf: [{ type: 'string', minLength: 1 }, { const: 0 }] },
    technicka_specifikace: {
      anyOf: [
        { type: 'string', minLength: 1 },
        { type: 'object' },
        { const: 0 },
      ],
    },
    postup_montaze: {
      anyOf: [
        { type: 'string', minLength: 1 },
        { type: 'array', items: { type: 'string', minLength: 1 }, minItems: 1 },
        { const: 0 },
      ],
    },
  },
} as const;

/**
 * Přísně parsuje a validuje výstup ve 3-klíčovém JSON formátu
 * (`profil_nazev`, `technicka_specifikace`, `postup_montaze`).
 * Zakazuje jakýkoliv volný text mimo čistý JSON objekt a cizí klíče.
 */
export function parseAndValidateCortizoFlatJsonResponse(
  rawText: string,
): { readonly ok: true; readonly data: CortizoFlatResponse } | { readonly ok: false; readonly error_code: CortizoEngineErrorCode } {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return { ok: false, error_code: 'ERR_FREE_TEXT_FORBIDDEN' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error_code: 'ERR_INVALID_JSON_FORMAT' };
  }

  const res = cortizoFlatResponseSchema.safeParse(parsed);
  if (!res.success) {
    return { ok: false, error_code: 'ERR_INVALID_JSON_FORMAT' };
  }

  return { ok: true, data: res.data };
}

/**
 * Vrátí výhradně serializovaný JSON se 3 klíči (`profil_nazev`, `technicka_specifikace`,
 * `postup_montaze`). Pokud profil v nahraném katalogu chybí, u všech polí uvede `0`.
 */
export function queryCortizoFlatStrictJson(
  profileIdOrCode: string,
  registry: CortizoProfileCatalogRegistry = new CortizoProfileCatalogRegistry(),
): string {
  const needle = profileIdOrCode.trim().toLowerCase();
  const template = registry
    .listAll()
    .find(
      (t) =>
        t.id.toLowerCase() === needle ||
        t.code.toLowerCase() === needle ||
        t.name.toLowerCase() === needle,
    );

  if (!template) {
    const empty: CortizoFlatResponse = {
      profil_nazev: 0,
      technicka_specifikace: 0,
      postup_montaze: 0,
    };
    return JSON.stringify(empty);
  }

  const { entry } = template;
  const isSliding = entry.slidingSpec.supportsLinearSlide;
  const screw = isSliding
    ? FASTENER_LIBRARY['metric-screw-m8']
    : FASTENER_LIBRARY['metric-screw-m6'];

  const response: CortizoFlatResponse = {
    profil_nazev: `${template.name} (${template.code})`,
    technicka_specifikace: {
      kod_profilu: template.code,
      hloubka_mm: template.depthMm,
      hmotnost_g_na_m: template.weightGPerM,
      plocha_prurezu_mm2: entry.crossSectionMatrix.areaMm2,
      moment_setrvacnosti_ix_mm4: entry.crossSectionMatrix.inertiaIxMm4,
      uf_w_m2k: entry.crossSectionMatrix.nominalUfWPerM2K,
      tesneni_kod: entry.gasketProfileCode,
      prah_kod: entry.thresholdProfileCode,
    },
    postup_montaze: [
      `Ověřit řez profilu ${template.name} (${template.code}), hloubka ${template.depthMm} mm.`,
      `Spojit prvky pomocí ${screw.labelCs} (M_A = ${screw.recommendedTorqueNm} N·m).`,
      `Osadit těsnění ${entry.gasketProfileCode} (stlačení ${entry.gasketNominalCompressionMm} mm).`,
      isSliding
        ? `Seřídit ${entry.slidingSpec.defaultTrackCount} kolejnice a koncové dorazy (${entry.slidingSpec.endStopBufferMm} mm).`
        : 'Zkontrolovat rohovou vazbu a těsnost před kotvením.',
    ],
  };

  return JSON.stringify(response);
}

/**
 * Finální systémová instrukce pro režim čistého datového extraktoru s validačními
 * pravidly proti halucinacím mimo nahrané katalogy Cortizo.
 */
export const CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION = `Jsi technický expert na hliníkové systémy Cortizo.
Tvá odpověď musí být striktně ve formátu JSON s těmito klíči: profil_id, nazev, technicka_specifikace, postup_montaze.
VALIDAČNÍ PRAVIDLA:
1. Data ber výhradně z nahraných dokumentů a katalogů Cortizo. Nesmíš si vymýšlet ani doplňovat parametry mimo poskytnutý kontext.
2. Pokud požadovaná informace v datech chybí, u daného pole uveď přesně 0.
3. Jakýkoliv volný text mimo JSON objekt (komentáře, vysvětlení, markdown bloky) je zakázán.`.trim();

export const cortizoExtractorResponseSchema = z
  .object({
    profil_id: z.union([z.string().min(1), z.literal(0)]),
    nazev: z.union([z.string().min(1), z.literal(0)]),
    technicka_specifikace: z.union([
      z.string().min(1),
      z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
      z.literal(0),
    ]),
    postup_montaze: z.union([
      z.string().min(1),
      z.array(z.string().min(1)).min(1),
      z.literal(0),
    ]),
  })
  .strict();

export type CortizoExtractorResponse = z.infer<typeof cortizoExtractorResponseSchema>;

export interface ExtractedCortizoCadParameters {
  readonly profileId: string | 0;
  readonly name: string | 0;
  readonly frameDepthMm: number | 0;
  readonly sashDepthMm: number | 0;
  readonly ufWPerM2K: number | 0;
  readonly glazingMaxThicknessMm: number | 0;
  readonly assemblySteps: readonly string[] | 0;
}

export type CortizoExtractionOutcome =
  | {
      readonly ok: true;
      readonly raw: CortizoExtractorResponse;
      readonly cadParams: ExtractedCortizoCadParameters;
    }
  | {
      readonly ok: false;
      readonly error_code: CortizoEngineErrorCode;
      readonly details: string;
    };

function findBimSeriesByQuery(query: string) {
  const needle = query.trim().toLowerCase().replace(/\s+/g, ' ');
  for (const [key, spec] of Object.entries(CORTIZO_BIM_SERIES_DEFAULTS)) {
    const keyLower = key.toLowerCase();
    const compactKey = keyLower.replace(/[^a-z0-9]/g, '');
    const compactNeedle = needle.replace(/[^a-z0-9]/g, '');
    if (
      keyLower === needle ||
      keyLower.startsWith(needle) ||
      (compactNeedle.length >= 4 && compactKey.startsWith(compactNeedle)) ||
      spec.seriesName.toLowerCase() === needle
    ) {
      return { key, spec };
    }
  }
  return null;
}

/**
 * Deterministicky vyhledá profil v nahraném katalogu i BIM knihovně Cortizo
 * (včetně COR 70 / COR 70 Evolution) a vrátí striktní JSON se 4 klíči.
 * Pro neznámý profil vrátí 0 u všech polí.
 */
export function queryCortizoExtractorStrictJson(
  profileIdOrQuery: string,
  registry: CortizoProfileCatalogRegistry = new CortizoProfileCatalogRegistry(),
): string {
  const needle = profileIdOrQuery.trim().toLowerCase();
  const catalogMatch = registry
    .listAll()
    .find(
      (t) =>
        t.id.toLowerCase() === needle ||
        t.code.toLowerCase() === needle ||
        t.name.toLowerCase() === needle,
    );

  if (catalogMatch) {
    const { entry } = catalogMatch;
    const isSliding = entry.slidingSpec.supportsLinearSlide;
    const screw = isSliding
      ? FASTENER_LIBRARY['metric-screw-m8']
      : FASTENER_LIBRARY['metric-screw-m6'];
    const payload: CortizoExtractorResponse = {
      profil_id: catalogMatch.systemKey,
      nazev: `Cortizo ${catalogMatch.name} (${catalogMatch.code})`,
      technicka_specifikace: {
        hloubka_ramu_mm: catalogMatch.depthMm,
        hmotnost_g_na_m: catalogMatch.weightGPerM,
        plocha_prurezu_mm2: entry.crossSectionMatrix.areaMm2,
        uf_w_m2k: entry.crossSectionMatrix.nominalUfWPerM2K,
        tesneni_kod: entry.gasketProfileCode,
      },
      postup_montaze: [
        `Ověřit řez profilu ${catalogMatch.name} (${catalogMatch.code}), hloubka ${catalogMatch.depthMm} mm.`,
        `Spojit prvky pomocí ${screw.labelCs} (M_A = ${screw.recommendedTorqueNm} N·m).`,
        `Osadit těsnění ${entry.gasketProfileCode} (stlačení ${entry.gasketNominalCompressionMm} mm).`,
      ],
    };
    return JSON.stringify(payload);
  }

  const bimMatch = findBimSeriesByQuery(profileIdOrQuery);
  if (bimMatch) {
    const { key, spec } = bimMatch;
    const idSlug = key.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/-EVOLUTION$/, '');
    const payload: CortizoExtractorResponse = {
      profil_id: idSlug,
      nazev: `Cortizo ${spec.seriesName}`,
      technicka_specifikace: {
        hloubka_ramu_mm: spec.frameDepthMm,
        hloubka_kridla_mm: spec.sashDepthMm,
        max_tloustka_skla_mm: spec.glazingMaxThicknessMm,
        ptm_mm: spec.thermalBreak.stripWidthMm,
        uf_w_m2k: spec.thermalBreak.ufValueWPerM2K,
        slitina: `${spec.material.alloy} ${spec.material.temper}`,
        tesneni_stredove: spec.gaskets.centralGasketType,
        tesneni_zasklivaci: spec.gaskets.glazingGasketType,
      },
      postup_montaze: [
        `Připravit obvodový rám řady ${key} (hloubka rámu ${spec.frameDepthMm} mm, křídlo ${spec.sashDepthMm} mm).`,
        `Ověřit tepelný most ${spec.thermalBreak.stripMaterial} (${spec.thermalBreak.stripWidthMm} mm) a počet komor (${spec.bRepAttributes.chamberCount}).`,
        `Osadit těsnění (${spec.gaskets.centralGasketType} / ${spec.gaskets.glazingGasketType}) a zasklít do max. tloušťky ${spec.glazingMaxThicknessMm} mm.`,
      ],
    };
    return JSON.stringify(payload);
  }

  const dbMatch = CORTIZO_SYSTEM_DATABASE.find(
    (s) =>
      s.id.toLowerCase() === needle ||
      s.name.toLowerCase() === needle ||
      s.id.toLowerCase().replace(/-/g, ' ') === needle,
  );
  if (dbMatch) {
    const payload: CortizoExtractorResponse = {
      profil_id: dbMatch.id,
      nazev: `Cortizo ${dbMatch.name}`,
      technicka_specifikace: {
        hloubka_ramu_mm: dbMatch.frameDepthMm,
        hloubka_kridla_mm: dbMatch.sashDepthMm,
        max_tloustka_skla_mm: dbMatch.glazing.maxGlassMm,
        ptm_mm: dbMatch.ptmMm,
        uf_w_m2k: dbMatch.ufWPerM2K,
        urceni: dbMatch.purpose,
        polyamid: dbMatch.polyamide.material,
        tesneni_stredove: dbMatch.bom.centerThermalGasketCode,
        tesneni_zasklivaci: dbMatch.bom.outerGlazingGasketCode,
      },
      postup_montaze: [
        `Připravit systém ${dbMatch.name} (rám ${dbMatch.frameDepthMm} mm, křídlo ${dbMatch.sashDepthMm} mm).`,
        `Tepelný most: ${dbMatch.polyamide.material}; zasklení ${dbMatch.glazing.minGlassMm}–${dbMatch.glazing.maxGlassMm} mm.`,
        `Osadit rohovníky ${dbMatch.bom.frameCleat90Code} a těsnění ${dbMatch.bom.outerGlazingGasketCode}.`,
      ],
    };
    return JSON.stringify(payload);
  }

  const empty: CortizoExtractorResponse = {
    profil_id: 0,
    nazev: 0,
    technicka_specifikace: 0,
    postup_montaze: 0,
  };
  return JSON.stringify(empty);
}

/**
 * Validuje JSON výstup z AI Studio / extraktoru proti katalogům Cortizo
 * (ochrana proti halucinacím) a rovnou vytáhne typované parametry pro CAD / výrobu.
 */
export function parseAndExtractCortizoParams(
  rawText: string,
  registry: CortizoProfileCatalogRegistry = new CortizoProfileCatalogRegistry(),
): CortizoExtractionOutcome {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) {
    return {
      ok: false,
      error_code: 'ERR_FREE_TEXT_FORBIDDEN',
      details: 'Výstup obsahuje volný text mimo čistý JSON objekt.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error_code: 'ERR_INVALID_JSON_FORMAT',
      details: 'Výstup není validní JSON.',
    };
  }

  const check = cortizoExtractorResponseSchema.safeParse(parsed);
  if (!check.success) {
    return {
      ok: false,
      error_code: 'ERR_INVALID_JSON_FORMAT',
      details: check.error.issues.map((i) => i.path.join('.') || 'root').join(', '),
    };
  }

  const raw = check.data;
  if (raw.profil_id !== 0) {
    const pid = raw.profil_id.toLowerCase();
    const inCatalog = registry
      .listAll()
      .some(
        (t) =>
          t.id.toLowerCase() === pid ||
          t.code.toLowerCase() === pid ||
          t.systemKey.toLowerCase() === pid,
      );
    const inBim = findBimSeriesByQuery(raw.profil_id) !== null;
    const inSystemDb = CORTIZO_SYSTEM_DATABASE.some(
      (s) => s.id.toLowerCase() === pid || s.name.toLowerCase() === pid,
    );
    if (!inCatalog && !inBim && !inSystemDb) {
      return {
        ok: false,
        error_code: 'ERR_UNKNOWN_PROFILE_ID',
        details: `Profil "${raw.profil_id}" nebyl nalezen v katalogu ani BIM knihovně Cortizo.`,
      };
    }
  }

  const specObj =
    typeof raw.technicka_specifikace === 'object' && raw.technicka_specifikace !== null
      ? raw.technicka_specifikace
      : null;

  const numField = (key: string): number | 0 => {
    const v = specObj?.[key];
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  };

  const steps: readonly string[] | 0 = Array.isArray(raw.postup_montaze)
    ? raw.postup_montaze
    : typeof raw.postup_montaze === 'string'
      ? [raw.postup_montaze]
      : 0;

  return {
    ok: true,
    raw,
    cadParams: {
      profileId: raw.profil_id,
      name: raw.nazev,
      frameDepthMm: numField('hloubka_ramu_mm'),
      sashDepthMm: numField('hloubka_kridla_mm'),
      ufWPerM2K: numField('uf_w_m2k'),
      glazingMaxThicknessMm: numField('max_tloustka_skla_mm'),
      assemblySteps: steps,
    },
  };
}

export interface CortizoFunctionalSpecInput {
  readonly systemId: CortizoProfileSystemId;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly manipulationState: 'closed' | 'open' | 'tilt' | 'micro' | 'slide';
  readonly scaleFactor?: number;
}

export interface CortizoFunctionalSpecification {
  readonly rada: string;
  readonly urceniCs: string;
  readonly stavebniHloubkaRamuMm: number;
  readonly stavebniHloubkaKridlaMm: number;
  readonly materialy: readonly string[];
  readonly navaznostPrvku: readonly string[];
  readonly kovani: readonly string[];
  readonly tesneni: readonly string[];
  readonly skalovaneRozmeryMm: { readonly widthMm: number; readonly heightMm: number };
  readonly vLimitechKatalogu: boolean;
}

/**
 * Převádí projektové rozměry, změnu měřítka i požadavky na manipulaci (otevírání,
 * zavírání, mikroventilace, posuv) na konkrétní technickou specifikaci z katalogu Cortizo.
 */
export function resolveCortizoFunctionalSpecification(
  input: CortizoFunctionalSpecInput,
): CortizoFunctionalSpecification {
  const spec = getCortizoSystemSpec(input.systemId);
  const scale = input.scaleFactor && input.scaleFactor > 0 ? input.scaleFactor : 1;
  const scaledW = Math.round(input.widthMm * scale);
  const scaledH = Math.round(input.heightMm * scale);
  const inSashLimits =
    scaledW <= spec.sashLimits.maxSashWidthMm && scaledH <= spec.sashLimits.maxSashHeightMm;

  const isSlidingAction = input.manipulationState === 'slide' || spec.purpose === 'sliding';
  const kovani = isSlidingAction
    ? [
        spec.hardware.hingeSetCode,
        spec.hardware.gearboxCode,
        spec.hardware.cornerDriveCode,
        spec.hardware.handleCode,
      ]
    : input.manipulationState === 'closed'
      ? [spec.hardware.hingeSetCode, spec.hardware.strikerCode]
      : [
          spec.hardware.gearboxCode,
          spec.hardware.hingeSetCode,
          spec.hardware.scissorStayCode,
          spec.hardware.cornerDriveCode,
          spec.hardware.handleCode,
        ];

  return {
    rada: `${spec.name} (${spec.id})`,
    urceniCs: CORTIZO_PURPOSE_LABELS_CS[spec.purpose],
    stavebniHloubkaRamuMm: spec.frameDepthMm,
    stavebniHloubkaKridlaMm: spec.sashDepthMm,
    materialy: [
      'Hliníková slitina EN AW-6063 T5',
      spec.polyamide.material,
      `Rozsah zasklení ${spec.glazing.minGlassMm}–${spec.glazing.maxGlassMm} mm`,
    ],
    navaznostPrvku: [
      `Rám ${spec.bom.frameProfileCode} -> Křídlo ${spec.bom.sashProfileCode} (přesah ${spec.sashOverlapMm} mm)`,
      `Zasklívací lišta ${spec.bom.glazingBeadCode} -> Rohovník ${spec.bom.frameCleat90Code}`,
    ],
    kovani,
    tesneni: [
      spec.bom.outerGlazingGasketCode,
      spec.bom.innerGlazingGasketCode,
      spec.bom.centerThermalGasketCode,
    ],
    skalovaneRozmeryMm: { widthMm: scaledW, heightMm: scaledH },
    vLimitechKatalogu: inSashLimits,
  };
}

export type Fusion360NativeSignalType =
  | 'extrude'
  | 'fillet'
  | 'line'
  | 'circle'
  | 'dimension_param'
  | 'inspect_measure'
  | 'move_copy'
  | 'sketch_toolbox'
  | 'view_home_fit'
  | 'undo'
  | 'redo'
  | 'scale_change'
  | 'view_pan'
  | 'menu_select'
  | 'drawing_generate'
  | 'selection_origin'
  | 'selection_sketch'
  | 'selection_body'
  | 'selection_face'
  | 'bom_table'
  | 'cam_manufacture'
  | 'viewport_orbit'
  | 'quote_pdf_export';

export interface Fusion360NativeActionSpec {
  readonly signalType: Fusion360NativeSignalType;
  readonly shortcutKey: string;
  readonly fusionCommandId: string;
  readonly fusionApiMethod: string;
  readonly labelCs: string;
  readonly triggersSceneRedraw: boolean;
  readonly triggersBomRecalc: boolean;
}

export const FUSION_360_NATIVE_ACTION_MAP: readonly Fusion360NativeActionSpec[] = [
  {
    signalType: 'extrude',
    shortcutKey: 'E',
    fusionCommandId: 'Extrude',
    fusionApiMethod: 'adsk.fusion.ExtrudeFeatures.addSimple',
    labelCs: 'Vysunutí profilu (Extrude)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'fillet',
    shortcutKey: 'F',
    fusionCommandId: 'FilletEdge',
    fusionApiMethod: 'adsk.fusion.FilletFeatures.add',
    labelCs: 'Zaoblení hrany (Fillet)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'line',
    shortcutKey: 'L',
    fusionCommandId: 'SketchLine',
    fusionApiMethod: 'adsk.fusion.SketchLines.addByTwoPoints',
    labelCs: 'Úsečka ve skice (Line)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'circle',
    shortcutKey: 'C',
    fusionCommandId: 'SketchCenterCircle',
    fusionApiMethod: 'adsk.fusion.SketchCircles.addByCenterRadius',
    labelCs: 'Kružnice ze středu (Circle)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'dimension_param',
    shortcutKey: 'D',
    fusionCommandId: 'ChangeParameters',
    fusionApiMethod: 'adsk.fusion.Design.userParameters',
    labelCs: 'Parametrické kóty a tabulka (Parameters)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'inspect_measure',
    shortcutKey: 'I',
    fusionCommandId: 'MeasureCommand',
    fusionApiMethod: 'adsk.core.MeasureManager.measureMinimumDistance',
    labelCs: 'Měření vzdálenosti (Inspect)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'move_copy',
    shortcutKey: 'M',
    fusionCommandId: 'MoveCommand',
    fusionApiMethod: 'adsk.fusion.MoveFeatures.add',
    labelCs: 'Posun / Transformace těles (Move)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'sketch_toolbox',
    shortcutKey: 'S',
    fusionCommandId: 'ToolboxCommand',
    fusionApiMethod: 'adsk.fusion.Sketches.add',
    labelCs: 'Rychlý skicář / Nástroje (Toolbox)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'view_home_fit',
    shortcutKey: 'Home',
    fusionCommandId: 'ViewHomeCommand',
    fusionApiMethod: 'adsk.core.Viewport.fit',
    labelCs: 'Domovský izometrický pohled (Fit)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'undo',
    shortcutKey: 'Ctrl+Z',
    fusionCommandId: 'Undo',
    fusionApiMethod: "adsk.core.Application.executeTextCommand('Undo')",
    labelCs: 'Zpět v časové ose (Undo)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'redo',
    shortcutKey: 'Ctrl+Y',
    fusionCommandId: 'Redo',
    fusionApiMethod: "adsk.core.Application.executeTextCommand('Redo')",
    labelCs: 'Znovu v časové ose (Redo)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'scale_change',
    shortcutKey: 'Scale',
    fusionCommandId: 'ChangeParameters',
    fusionApiMethod: 'adsk.fusion.Design.computeAll',
    labelCs: 'Změna měřítka a rozměrů (Compute All)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'view_pan',
    shortcutKey: 'Pan',
    fusionCommandId: 'ViewPanCommand',
    fusionApiMethod: 'adsk.core.Viewport.camera',
    labelCs: 'Posun / Změna pohledu kamery',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'menu_select',
    shortcutKey: 'Menu',
    fusionCommandId: 'ActivateCortizoSystem',
    fusionApiMethod: 'adsk.fusion.Component.bRepBodies',
    labelCs: 'Výběr sestavy / řady Cortizo z menu',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'drawing_generate',
    shortcutKey: 'P',
    fusionCommandId: 'DrawingDocument',
    fusionApiMethod: 'adsk.fusion.DrawingDocument.exportPDF',
    labelCs: 'Výrobní výkresy a Tisk / PDF (Výkres / Plot)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'selection_origin',
    shortcutKey: 'Origin',
    fusionCommandId: 'SelectOriginCommand',
    fusionApiMethod: 'adsk.fusion.Component.originConstructionPoints',
    labelCs: 'Počátek a referenční roviny (Origin)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'selection_sketch',
    shortcutKey: 'Skica',
    fusionCommandId: 'SelectSketchCommand',
    fusionApiMethod: 'adsk.fusion.Sketches.itemByName',
    labelCs: '2D Skica a profilové řezy (Skica)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'selection_body',
    shortcutKey: 'Těleso',
    fusionCommandId: 'SelectBodyCommand',
    fusionApiMethod: 'adsk.fusion.BRepBodies.item',
    labelCs: 'Výběr 3D B-Rep tělesa (Těleso)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'selection_face',
    shortcutKey: 'Plocha',
    fusionCommandId: 'SelectFaceCommand',
    fusionApiMethod: 'adsk.fusion.BRepFaces.item',
    labelCs: 'Výběr a měření plochy B-Rep (Plocha)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'bom_table',
    shortcutKey: 'Kusovník',
    fusionCommandId: 'BomPartsListCommand',
    fusionApiMethod: 'adsk.fusion.DrawingTables.bomPartsList',
    labelCs: 'Kusovník (BOM) a optimalizace řezu',
    triggersSceneRedraw: false,
    triggersBomRecalc: true,
  },
  {
    signalType: 'cam_manufacture',
    shortcutKey: 'Výroba',
    fusionCommandId: 'CAMManufactureWorkspace',
    fusionApiMethod: 'adsk.fusion.CAMManager.activeDocument',
    labelCs: 'Pracovní prostor Výroba (5-osé CAM)',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
  {
    signalType: 'viewport_orbit',
    shortcutKey: 'Orbit',
    fusionCommandId: 'ViewOrbitCommand',
    fusionApiMethod: 'adsk.core.Viewport.camera',
    labelCs: 'Orbitální otáčení kamery (Orbit)',
    triggersSceneRedraw: true,
    triggersBomRecalc: false,
  },
  {
    signalType: 'quote_pdf_export',
    shortcutKey: 'Nabídka',
    fusionCommandId: 'ExportQuotePDFCommand',
    fusionApiMethod: 'adsk.fusion.DrawingDocument.exportPDF',
    labelCs: 'Cenová nabídka, Tisk / PDF a nářezový plán',
    triggersSceneRedraw: true,
    triggersBomRecalc: true,
  },
];

export function resolveFusion360NativeAction(
  signalOrKey: Fusion360NativeSignalType | string,
): Fusion360NativeActionSpec | undefined {
  const normalized = signalOrKey.trim().toLowerCase();
  if (normalized === 'f6') {
    return FUSION_360_NATIVE_ACTION_MAP.find((a) => a.signalType === 'view_home_fit');
  }
  if (normalized === 'tisk/pdf' || normalized === 'tisk / pdf' || normalized === 'pdf') {
    return FUSION_360_NATIVE_ACTION_MAP.find((a) => a.signalType === 'drawing_generate');
  }
  if (normalized === 'posunout' || normalized === 'posun') {
    return FUSION_360_NATIVE_ACTION_MAP.find((a) => a.signalType === 'move_copy');
  }
  if (normalized === 'katalog') {
    return FUSION_360_NATIVE_ACTION_MAP.find((a) => a.signalType === 'menu_select');
  }
  return FUSION_360_NATIVE_ACTION_MAP.find(
    (a) =>
      a.signalType.toLowerCase() === normalized ||
      a.shortcutKey.toLowerCase() === normalized ||
      a.fusionCommandId.toLowerCase() === normalized,
  );
}

export type CortizoSurfaceFinishKind = 'anodized_20um' | 'ral_powder_70um' | 'mill_finish';

export interface UiSignalValidationInput {
  readonly signalType: Fusion360NativeSignalType;
  readonly systemId: CortizoProfileSystemId | string;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly glazingMm?: number;
  readonly wallThicknessMm?: number;
  readonly roofSlopeDeg?: number;
  readonly scaleFactor?: number;
  readonly deltaTK?: number;
  readonly windPressurePa?: number;
  readonly surfaceFinishKind?: CortizoSurfaceFinishKind;
  readonly sashCount?: number;
  readonly fanlightHeightMm?: number;
}

export interface UiSignalValidationResult {
  readonly valid: boolean;
  readonly rejected: boolean;
  readonly fusionAlertLevel: 'ok' | 'warning' | 'compute_failed';
  readonly fusionStatusBanner: string;
  readonly issuesCs: readonly string[];
  readonly scaledDimensionsMm: { readonly widthMm: number; readonly heightMm: number };
  readonly fusionApiCall: string;
  readonly fusionCommandId: string;
  readonly associativeDependencies: readonly string[];
  readonly requiresSceneRedraw: boolean;
  readonly requiresBomRecalc: boolean;
  readonly specSummary: {
    readonly systemId: string;
    readonly systemName: string;
    readonly frameDepthMm: number;
    readonly glazingRangeMm: string;
    readonly maxSashMm: string;
  };
  readonly parametricPropagation: {
    readonly clearOpeningMm: { readonly widthMm: number; readonly heightMm: number };
    readonly sashOuterMm: { readonly widthMm: number; readonly heightMm: number };
    readonly glassCutMm: { readonly widthMm: number; readonly heightMm: number };
    readonly handleHeightMm: number;
    readonly hingeOffsetsFromEdgesMm: readonly number[];
    readonly lockingPointsCount: number;
    readonly lockPitchMm: number;
  };
  readonly materialProperties: {
    readonly alloy: string;
    readonly elasticModulusMPa: number;
    readonly densityKgPerM3: number;
    readonly thermalExpansionCoeffPerK: number;
    readonly surfaceTreatmentLabelCs: string;
    readonly coatingThicknessUm: number;
    readonly totalAluminumMassKg: number;
  };
  readonly windStatics: {
    readonly windPressurePa: number;
    readonly windClassLabel: string;
    readonly momentOfInertiaIxMm4: number;
    readonly calculatedDeflectionMm: number;
    readonly maxAllowedDeflectionMm: number;
    readonly deflectionRatioLabel: string;
    readonly maxPermittedHeightMm: number;
    readonly windLoadExceeded: boolean;
  };
  readonly thermalInsulation: {
    readonly ufWPerM2K: number;
    readonly ugWPerM2K: number;
    readonly psiGWPerMK: number;
    readonly uwWPerM2K: number;
    readonly energyClass: 'A+' | 'A' | 'B' | 'C' | 'D';
    readonly passesNzuLimit: boolean;
  };
  readonly physicsSimulation: {
    readonly glassMassKg: number;
    readonly sashProfileMassKg: number;
    readonly totalSashWeightKg: number;
    readonly maxHardwareLoadKg: number;
    readonly hardwareLoadUtilizationPct: number;
    readonly hardwareLoadExceeded: boolean;
    readonly thermalExpansionDeltaTK: number;
    readonly thermalExpansionMm: number;
    readonly expansionAllowanceMm: number;
    readonly thermalExpansionExceeded: boolean;
  };
  readonly manufacturingDeductions: {
    readonly gasketDeductionPerSideMm: number;
    readonly gasketTotalLengthMm: number;
    readonly sashCutSubtractionMm: number;
    readonly hardwareMillingOpsCs: readonly string[];
  };
  readonly cncProduction: {
    readonly programHeader: string;
    readonly machineAxisSpec: string;
    readonly toolCallsCount: number;
    readonly gCodeLines: readonly string[];
  };
  readonly manufacturingDocsReady: boolean;
  readonly drawingSummaryCs: string;
}

/**
 * Validuje vstupní řídící signál z UI (zkratka Fusion 360, změna měřítka, posun pohledu,
 * výběr z menu) proti databázi Cortizo, simultánně počítá materiálové vlastnosti hliníku,
 * statické posouzení větrem (EN 12210), tepelnou izolaci (EN ISO 10077-1), nosnost kování,
 * výrobní odpočty i ISO G-kód pro 5-osé CNC stroje.
 */
function resolveCortizoSystemIdFromQuery(rawId: string): CortizoProfileSystemId {
  const normalized = rawId.trim().toLowerCase();
  const compact = normalized.replace(/[^a-z0-9]/g, '');
  const exact = CORTIZO_SYSTEM_DATABASE.find(
    (s) =>
      s.id.toLowerCase() === normalized ||
      s.name.toLowerCase() === normalized ||
      s.id.toLowerCase().replace(/[^a-z0-9]/g, '') === compact,
  );
  if (exact) return exact.id;
  if (compact.includes('vision')) return 'COR-VISION';
  if (compact.includes('4600')) return 'COR-4600';
  if (compact.includes('4200')) return 'COR-4200';
  if (compact.includes('2200') || compact.includes('corredera')) return 'COR-2200';
  if (compact.includes('tp52') || compact.includes('52')) return 'COR-TP-52';
  if (compact.includes('millennium') && compact.includes('80')) return 'MILLENNIUM-PLUS-80';
  if (compact.includes('millennium')) return 'MILLENNIUM-PLUS-70';
  if (compact.includes('80')) return 'COR-80-IND';
  if (compact.includes('60')) return 'COR-60';
  if (compact.includes('2000') && compact.includes('roof')) return 'COR-2000-ROOF';
  if (compact.includes('2000')) return 'COR-2000';
  if (compact.includes('ho')) return 'COR-70-HO';
  return 'COR-70-IND';
}

export function validateAndMapUiSignalToFusionCore(
  input: UiSignalValidationInput,
): UiSignalValidationResult {
  const spec = getCortizoSystemSpec(resolveCortizoSystemIdFromQuery(input.systemId));
  const action =
    resolveFusion360NativeAction(input.signalType) ?? FUSION_360_NATIVE_ACTION_MAP[11]!;
  const scale =
    input.scaleFactor && Number.isFinite(input.scaleFactor) && input.scaleFactor > 0
      ? input.scaleFactor
      : 1;
  const sashDivisor =
    typeof input.sashCount === 'number' && Number.isFinite(input.sashCount) && input.sashCount > 1
      ? Math.round(input.sashCount)
      : 1;
  const fanlightDeductionMm =
    typeof input.fanlightHeightMm === 'number' && input.fanlightHeightMm > 0
      ? input.fanlightHeightMm
      : 0;
  const rawScaledW = Math.round(input.widthMm * scale);
  const rawScaledH = Math.round(input.heightMm * scale);
  const scaledW = sashDivisor > 1 ? Math.round(rawScaledW / sashDivisor) : rawScaledW;
  const scaledH =
    fanlightDeductionMm > 0
      ? Math.max(400, rawScaledH - fanlightDeductionMm)
      : rawScaledH;

  const clearW = Math.max(0, scaledW - 2 * spec.frameVisibleWidthMm);
  const clearH = Math.max(0, scaledH - 2 * spec.frameVisibleWidthMm);
  const sashOuterW = Math.max(0, clearW + 2 * spec.sashOverlapMm);
  const sashOuterH = Math.max(0, clearH + 2 * spec.sashOverlapMm);
  const gasketDeductionPerSideMm = spec.glazing.edgeClearanceMm;
  const glassNetDeltaPerSideMm = spec.glazing.rabbetDepthMm - gasketDeductionPerSideMm;
  const glassCutW = Math.max(
    100,
    Math.round(sashOuterW - 2 * spec.sashVisibleWidthMm + 2 * glassNetDeltaPerSideMm),
  );
  const glassCutH = Math.max(
    100,
    Math.round(sashOuterH - 2 * spec.sashVisibleWidthMm + 2 * glassNetDeltaPerSideMm),
  );

  const handleHeightMm = spec.purpose === 'door' ? 1050 : Math.round(sashOuterH * 0.5);
  const hingeOffsetsFromEdgesMm =
    sashOuterH >= 1650
      ? [160, Math.round(sashOuterH / 2), Math.max(200, sashOuterH - 160)]
      : [160, Math.max(200, sashOuterH - 160)];
  const framePerimeterMm = 2 * (scaledW + scaledH);
  const perimeterMm = 2 * (sashOuterW + sashOuterH);
  const lockingPointsCount = Math.max(
    2,
    Math.ceil(perimeterMm / spec.hardware.strikerSpacingMm),
  );
  const lockPitchMm = Math.round(perimeterMm / lockingPointsCount);

  // Materiálové vlastnosti slitiny EN AW-6063 T5 / T6 a povrchové úpravy
  const finishKind: CortizoSurfaceFinishKind = input.surfaceFinishKind ?? 'ral_powder_70um';
  const finishInfo =
    finishKind === 'anodized_20um'
      ? { labelCs: 'Elox E6/EV1 (20 µm)', thicknessUm: 20, massFactor: 1.012 }
      : finishKind === 'mill_finish'
        ? { labelCs: 'Surový hliník (bez povlaku)', thicknessUm: 0, massFactor: 1.0 }
        : { labelCs: 'Práškový lak RAL Qualicoat (70 µm)', thicknessUm: 70, massFactor: 1.024 };

  const elasticModulusMPa = 70_000;
  const densityKgPerM3 = 2_700;
  const thermalExpansionCoeffPerK = 23.4e-6;
  const baseAluminumMassKg =
    (framePerimeterMm / 1000) * (spec.frameWeightGPerM / 1000) +
    (perimeterMm / 1000) * ((spec.sashWeightGPerM + spec.glazingBeadWeightGPerM) / 1000);
  const totalAluminumMassKg = +(baseAluminumMassKg * finishInfo.massFactor).toFixed(2);

  // Hmotnost zasklení a křídla vs. nosnost kování
  const activeGlazingMm =
    typeof input.glazingMm === 'number' ? input.glazingMm : spec.glazing.defaultGlassMm;
  const isTripleGlazing = activeGlazingMm >= 36;
  const nominalGlassPaneMm = activeGlazingMm >= 52 ? 16 : isTripleGlazing ? 12 : 8;
  const glassAreaM2 = (glassCutW * glassCutH) / 1_000_000;
  const glassMassKg = +(
    glassAreaM2 *
    nominalGlassPaneMm *
    spec.glazing.glassDensityKgPerM2PerMmGlassPane
  ).toFixed(2);
  const sashProfileMassKg = +(
    (perimeterMm / 1000) *
    ((spec.sashWeightGPerM + spec.glazingBeadWeightGPerM) / 1000) *
    finishInfo.massFactor
  ).toFixed(2);
  const totalSashWeightKg = +(glassMassKg + sashProfileMassKg).toFixed(2);
  const maxHardwareLoadKg = spec.hardware.maxSashWeightKg;
  const hardwareLoadUtilizationPct = +((totalSashWeightKg / maxHardwareLoadKg) * 100).toFixed(1);
  const hardwareLoadExceeded = totalSashWeightKg > maxHardwareLoadKg;

  // Statické posouzení na zatížení větrem (EN 12210 / EN 1991-1-4)
  const windPressurePa =
    typeof input.windPressurePa === 'number' && input.windPressurePa > 0
      ? input.windPressurePa
      : 1200;
  const windClassLabel =
    windPressurePa >= 2000
      ? 'C5 (2000 Pa)'
      : windPressurePa >= 1600
        ? 'C4 (1600 Pa)'
        : windPressurePa >= 1200
          ? 'C3 (1200 Pa)'
          : 'B2 (800 Pa)';
  const momentOfInertiaIxMm4 = Math.round(
    Math.pow(spec.frameDepthMm / 70, 2.6) * (spec.frameWeightGPerM / 1850) * 248_900,
  );
  const tributaryWidthMm = Math.min(scaledW, scaledH) * 0.65;
  const lineLoadNPerMm = windPressurePa * 1e-6 * tributaryWidthMm;
  const calculatedDeflectionMm = +(
    (5 * lineLoadNPerMm * Math.pow(scaledH, 4)) /
    (384 * elasticModulusMPa * momentOfInertiaIxMm4)
  ).toFixed(2);
  const deflectionDivisor = isTripleGlazing ? 300 : 200;
  const maxAllowedDeflectionMm = +(scaledH / deflectionDivisor).toFixed(2);
  const deflectionRatioLabel =
    calculatedDeflectionMm > 0.01
      ? `L/${Math.round(scaledH / calculatedDeflectionMm)}`
      : 'L/9999';
  const maxPermittedHeightMm = Math.round(
    Math.pow(
      (384 * elasticModulusMPa * momentOfInertiaIxMm4) /
        (5 * Math.max(0.05, lineLoadNPerMm) * deflectionDivisor),
      1 / 3,
    ),
  );
  const windLoadExceeded = calculatedDeflectionMm > maxAllowedDeflectionMm;

  // Tepelná izolace (EN ISO 10077-1)
  const totalWindowAreaM2 = Math.max(0.1, (scaledW * scaledH) / 1_000_000);
  const clearOpeningAreaM2 = (clearW * clearH) / 1_000_000;
  const frameAreaM2 = Math.max(0.05, totalWindowAreaM2 - clearOpeningAreaM2);
  const ugWPerM2K = activeGlazingMm >= 42 ? 0.52 : isTripleGlazing ? 0.65 : spec.glazing.defaultUgWPerM2K;
  const glassPerimM = (2 * (clearW + clearH)) / 1000;
  const uwWPerM2K = +((
    (clearOpeningAreaM2 * ugWPerM2K +
      frameAreaM2 * spec.ufWPerM2K +
      glassPerimM * spec.psiSpacerWPerMK) /
    totalWindowAreaM2
  ).toFixed(2));
  const energyClass: 'A+' | 'A' | 'B' | 'C' | 'D' =
    uwWPerM2K <= 0.8
      ? 'A+'
      : uwWPerM2K <= 0.95
        ? 'A'
        : uwWPerM2K <= 1.15
          ? 'B'
          : uwWPerM2K <= 1.4
            ? 'C'
            : 'D';
  const passesNzuLimit = uwWPerM2K <= 0.9;

  // Tepelná roztažnost
  const deltaTK = typeof input.deltaTK === 'number' && input.deltaTK > 0 ? input.deltaTK : 45;
  const maxBarLengthMm = Math.max(scaledW, scaledH);
  const thermalExpansionMm = +(maxBarLengthMm * thermalExpansionCoeffPerK * deltaTK).toFixed(2);
  const expansionAllowanceMm = spec.purpose === 'facade_roof' ? 6.5 : 4.5;
  const thermalExpansionExceeded = thermalExpansionMm > expansionAllowanceMm;

  const sashCutSubtractionMm = +(spec.frameVisibleWidthMm - spec.sashOverlapMm).toFixed(1);
  const gasketTotalLengthMm = Math.round(
    2 * (glassCutW + glassCutH) * 2 + 2 * (scaledW + scaledH),
  );
  const hardwareMillingOpsCs: readonly string[] =
    spec.hardware.grooveType === 'door_heavy_duty'
      ? [
          `Kapsa vícebodového dveřního zámku: 235×24×48 mm (klika ${handleHeightMm} mm)`,
          `Frézování pro zátěžové dveřní panty ${spec.hardware.hingeSetCode} (${hingeOffsetsFromEdgesMm.join('/')} mm)`,
          `Odpočet těsnění ${spec.bom.outerGlazingGasketCode}: ${gasketDeductionPerSideMm} mm/strana`,
        ]
      : spec.hardware.grooveType === 'sliding_track'
        ? [
            `Vybrání pro posuvné vozíky a kolejnice: 110×18 mm (${spec.hardware.hingeSetCode})`,
            `Kapsa hákového uzávěru a madla ve výšce ${handleHeightMm} mm`,
            `Odpočet kartáčkového a zasklívacího těsnění: ${gasketDeductionPerSideMm} mm/strana`,
          ]
        : spec.hardware.grooveType === 'curtain_wall'
          ? [
              `Odvodňovací drážky příčle/sloupku: 30×5 mm s roztečí 500 mm`,
              `Dilatační spára přítlačných lišt: ${thermalExpansionMm} mm (max. ${expansionAllowanceMm} mm)`,
              `Odpočet EPDM těsnění: ${gasketDeductionPerSideMm} mm/strana`,
            ]
          : [
              `Drážka ${spec.hardware.grooveType === 'euro_16mm' ? 'Euro 16 mm' : 'Camera Europea'}: kapsa převodovky 162×24×15 mm`,
              `Vrtání kliky ve výšce ${handleHeightMm} mm (Ø10/Ø12/Ø10 mm, rozteč 43 mm) a ${lockingPointsCount}× závěrový bod`,
              `Odpočet těsnění ${spec.bom.outerGlazingGasketCode}: ${gasketDeductionPerSideMm} mm/strana`,
            ];

  // Export dat pro 5-osé CNC stroje (ISO G-kód)
  const paintCompMm = +(finishInfo.thicknessUm * 0.002).toFixed(3);
  const cncProgramHeader = `% O7001 (${spec.id} ${scaledW}x${scaledH}MM ${finishInfo.thicknessUm}UM)`;
  const gCodeLines: readonly string[] = [
    cncProgramHeader,
    `G21 G90 G54 (METRIC MM, EN AW-6063 T5/T6, KOMPENZACE LAKU +${paintCompMm} MM)`,
    `T01 M06 (DVOJITA POKOSOVA PILA 45 DEG, PROREZ ${spec.cutLimits.sawKerfMm} MM)`,
    `G00 X0.0 Y0.0 A45.0 B-45.0`,
    `G01 X${scaledW.toFixed(1)} F1800 (HORNI/DOLNI RAM ${spec.bom.frameProfileCode})`,
    `G01 X${scaledH.toFixed(1)} F1800 (SVISLY RAM ${spec.bom.frameProfileCode})`,
    `T02 M06 (FREZA KOVANI D6MM, DRAZKA ${spec.hardware.grooveType.toUpperCase()})`,
    `G00 X${handleHeightMm.toFixed(1)} Y12.0 Z5.0`,
    `G01 Z-15.0 F650 (KAPSA PREVODOVKY 162X24X15MM + KLIKA)`,
    `G00 X180.0 Y8.0 (ODVODNOVACI DRAZKA 30X5MM)`,
    `G01 X210.0 Z-6.0 F500`,
    `M05 M09`,
    `M30`,
  ];

  const issues: string[] = [];
  if (scaledW < 400) {
    issues.push(
      `Šířka ${scaledW} mm je pod minimálním výrobním limitem 400 mm pro řadu ${spec.name}.`,
    );
  }
  if (scaledH < 400) {
    issues.push(
      `Výška ${scaledH} mm je pod minimálním výrobním limitem 400 mm pro řadu ${spec.name}.`,
    );
  }
  if (scaledW > spec.sashLimits.maxSashWidthMm) {
    issues.push(
      `Šířka ${scaledW} mm překračuje katalogový limit ${spec.sashLimits.maxSashWidthMm} mm systému ${spec.name}.`,
    );
  }
  if (scaledH > spec.sashLimits.maxSashHeightMm) {
    issues.push(
      `Výška ${scaledH} mm překračuje katalogový limit ${spec.sashLimits.maxSashHeightMm} mm systému ${spec.name}.`,
    );
  }
  if (typeof input.glazingMm === 'number') {
    if (input.glazingMm < spec.glazing.minGlassMm || input.glazingMm > spec.glazing.maxGlassMm) {
      issues.push(
        `Zasklení ${input.glazingMm} mm je mimo katalogový rozsah ${spec.glazing.minGlassMm}–${spec.glazing.maxGlassMm} mm pro ${spec.name}.`,
      );
    }
  }
  if (typeof input.wallThicknessMm === 'number' && input.wallThicknessMm < 1.8) {
    issues.push(
      `Tloušťka stěny ${input.wallThicknessMm.toFixed(1)} mm porušuje statické minimum EN AW-6063 T5 (1,8 mm).`,
    );
  }
  if (windLoadExceeded) {
    issues.push(
      `Statický průhyb větrem ${calculatedDeflectionMm} mm (${deflectionRatioLabel}) při ${windClassLabel} překračuje limit ${maxAllowedDeflectionMm} mm (L/${deflectionDivisor}); max. výška pro tento tlak je ${maxPermittedHeightMm} mm.`,
    );
  }
  if (hardwareLoadExceeded) {
    issues.push(
      `Hmotnost křídla se zasklením ${totalSashWeightKg} kg (${glassMassKg} kg sklo + ${sashProfileMassKg} kg profil) překračuje nosnost kování ${maxHardwareLoadKg} kg řady ${spec.name}.`,
    );
  }
  if (thermalExpansionExceeded) {
    issues.push(
      `Tepelná roztažnost ${thermalExpansionMm} mm při ΔT=${deltaTK} K překračuje povolenou dilatační vůli ${expansionAllowanceMm} mm.`,
    );
  }
  if (
    typeof input.roofSlopeDeg === 'number' &&
    spec.facadeRoofLimits &&
    (input.roofSlopeDeg < spec.facadeRoofLimits.minRoofPitchDeg ||
      input.roofSlopeDeg > spec.facadeRoofLimits.maxRoofPitchDeg)
  ) {
    issues.push(
      `Sklon střechy ${input.roofSlopeDeg}° je mimo rozsah ${spec.facadeRoofLimits.minRoofPitchDeg}°–${spec.facadeRoofLimits.maxRoofPitchDeg}° pro ${spec.name}.`,
    );
  }

  const valid = issues.length === 0;
  const rejected = !valid;
  const fusionStatusBanner = valid
    ? `Výpočet v pořádku · ${action.fusionApiMethod} -> ${spec.name} (${scaledW}×${scaledH} mm, Uw ${uwWPerM2K} W/m²K [${energyClass}], průhyb ${deflectionRatioLabel}, křídlo ${totalSashWeightKg}/${maxHardwareLoadKg} kg)`
    : `Chyba výpočtu (Časová osa): Parametr mimo konstrukční limity řady Cortizo [${spec.id}]: ${issues[0]} (Změna zastavena — návrat na poslední platný stav)`;

  const drawingSummaryCs = valid
    ? `Výrobní dokumentace a CNC data připraveny: sklo ${glassCutW}×${glassCutH} mm (odpočet těsnění ${gasketDeductionPerSideMm} mm/str.), Al ${totalAluminumMassKg} kg, CNC ${gCodeLines.length} řádků G-kódu.`
    : 'Generování výrobních výkresů, řezných plánů a CNC G-kódu zastaveno do odstranění kolize limitů Cortizo.';

  return {
    valid,
    rejected,
    fusionAlertLevel: valid ? 'ok' : 'compute_failed',
    fusionStatusBanner,
    issuesCs: issues,
    scaledDimensionsMm: { widthMm: scaledW, heightMm: scaledH },
    fusionApiCall: action.fusionApiMethod,
    fusionCommandId: action.fusionCommandId,
    associativeDependencies: [
      'adsk.fusion.Design.userParameters',
      'adsk.fusion.Timeline (Přepočítat vše)',
      'Materiál EN AW-6063 T5/T6, statika větrem (EN 12210) a Uw (EN ISO 10077-1)',
      'Simulace nosnosti kování, dilatace a frézování těsnění',
      '2D výrobní výkresy (DrawingDocument), BOM a 5-osý CNC G-kód',
    ],
    requiresSceneRedraw: valid && action.triggersSceneRedraw,
    requiresBomRecalc: valid && action.triggersBomRecalc,
    specSummary: {
      systemId: spec.id,
      systemName: spec.name,
      frameDepthMm: spec.frameDepthMm,
      glazingRangeMm: `${spec.glazing.minGlassMm}–${spec.glazing.maxGlassMm} mm`,
      maxSashMm: `${spec.sashLimits.maxSashWidthMm}×${spec.sashLimits.maxSashHeightMm} mm`,
    },
    parametricPropagation: {
      clearOpeningMm: { widthMm: clearW, heightMm: clearH },
      sashOuterMm: { widthMm: sashOuterW, heightMm: sashOuterH },
      glassCutMm: { widthMm: glassCutW, heightMm: glassCutH },
      handleHeightMm,
      hingeOffsetsFromEdgesMm,
      lockingPointsCount,
      lockPitchMm,
    },
    materialProperties: {
      alloy: 'EN AW-6063 T5 / T6',
      elasticModulusMPa,
      densityKgPerM3,
      thermalExpansionCoeffPerK,
      surfaceTreatmentLabelCs: finishInfo.labelCs,
      coatingThicknessUm: finishInfo.thicknessUm,
      totalAluminumMassKg,
    },
    windStatics: {
      windPressurePa,
      windClassLabel,
      momentOfInertiaIxMm4,
      calculatedDeflectionMm,
      maxAllowedDeflectionMm,
      deflectionRatioLabel,
      maxPermittedHeightMm,
      windLoadExceeded,
    },
    thermalInsulation: {
      ufWPerM2K: spec.ufWPerM2K,
      ugWPerM2K,
      psiGWPerMK: spec.psiSpacerWPerMK,
      uwWPerM2K,
      energyClass,
      passesNzuLimit,
    },
    physicsSimulation: {
      glassMassKg,
      sashProfileMassKg,
      totalSashWeightKg,
      maxHardwareLoadKg,
      hardwareLoadUtilizationPct,
      hardwareLoadExceeded,
      thermalExpansionDeltaTK: deltaTK,
      thermalExpansionMm,
      expansionAllowanceMm,
      thermalExpansionExceeded,
    },
    manufacturingDeductions: {
      gasketDeductionPerSideMm,
      gasketTotalLengthMm,
      sashCutSubtractionMm,
      hardwareMillingOpsCs,
    },
    cncProduction: {
      programHeader: cncProgramHeader,
      machineAxisSpec: '5-osé CNC obráběcí centrum + dvojitá pokosová pila (ISO G-kód)',
      toolCallsCount: 2,
      gCodeLines,
    },
    manufacturingDocsReady: valid,
    drawingSummaryCs,
  };
}

export interface CortizoPreCommitValidationResult {
  readonly allowed: boolean;
  readonly consoleErrorMessage: string | null;
  readonly validation: UiSignalValidationResult;
}

/**
 * Povinná kontrola parametrů před zápisem do CAD modelu (Pre-Commit Guard).
 * Pokud cílové parametry překročí katalogové či fyzikální limity Cortizo,
 * zastaví změnu bez zápisu do modelu a vypíše české chybové hlášení do konzole.
 */
export function runCortizoPreCommitValidation(
  input: UiSignalValidationInput & { readonly emitConsoleError?: boolean },
): CortizoPreCommitValidationResult {
  const validation = validateAndMapUiSignalToFusionCore(input);
  if (validation.valid) {
    return {
      allowed: true,
      consoleErrorMessage: null,
      validation,
    };
  }

  const consoleErrorMessage = `[Cortizo Pre-Commit Guard] Operace zastavena — zápis do modelu neproveden (${validation.specSummary.systemName}): ${validation.issuesCs.join(' | ')}`;
  if (input.emitConsoleError !== false && typeof console !== 'undefined') {
    console.error(consoleErrorMessage);
  }
  return {
    allowed: false,
    consoleErrorMessage,
    validation,
  };
}

