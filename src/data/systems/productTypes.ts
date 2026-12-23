import { z } from 'zod';

/**
 * Definice typů výrobků (SSOT pro panel „Nový výrobek“).
 *
 * Pravidlo č. 2: Žádné katalogové údaje Cortizo (kódy profilů, viditelné šířky,
 * vůle, poloměry ohybu, odsazení) nejsou předvyplněné — mají výchozí hodnotu `null`
 * a příznak `isCatalogField: true`, aby je UI označilo štítkem „doplnit z katalogu“.
 */

export type ProductCategoryId =
  | 'okna'
  | 'dvere'
  | 'posuvne'
  | 'strechy'
  | 'atypicke'
  | 'rohovniky_spojovniky';

export interface ProductCategoryMeta {
  readonly id: ProductCategoryId;
  readonly labelCs: string;
  readonly descriptionCs: string;
}

export const PRODUCT_CATEGORIES: readonly ProductCategoryMeta[] = [
  {
    id: 'okna',
    labelCs: 'Okna',
    descriptionCs: 'Pevné zasklení, otevíravá/sklopná okna a balkónové dveře.',
  },
  {
    id: 'dvere',
    labelCs: 'Dveře',
    descriptionCs: 'Vchodové a otočné dveře s prahem.',
  },
  {
    id: 'posuvne',
    labelCs: 'Posuvné',
    descriptionCs: 'Posuvné, zdvižně-posuvné (HS) a skládací sestavy.',
  },
  {
    id: 'strechy',
    labelCs: 'Střechy',
    descriptionCs: 'Pultové a sedlové prosklené střechy a světlíky.',
  },
  {
    id: 'atypicke',
    labelCs: 'Atypické',
    descriptionCs: 'Lichoběžníkové, štítové, polygonální a obloukové rámy.',
  },
  {
    id: 'rohovniky_spojovniky',
    labelCs: 'Rohovníky / spojovníky',
    descriptionCs: 'Rohová napojení rámů a řadové spojovníky více jednotek.',
  },
] as const;

export type ProductInputKind = 'number' | 'select' | 'text';

export interface ProductInputOption {
  readonly value: string;
  readonly labelCs: string;
}

export interface ProductRequiredInput {
  readonly key: string;
  readonly labelCs: string;
  readonly kind: ProductInputKind;
  readonly unit: 'mm' | 'deg' | 'count' | 'text' | 'none';
  readonly required: boolean;
  /** Výchozí hodnota; u katalogových polí vždy `null` (nikdy odhad). */
  readonly defaultValue: number | string | null;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** Označuje údaj závislý na katalogu Cortizo — v UI zobrazit „doplnit z katalogu“. */
  readonly isCatalogField: boolean;
  readonly catalogNoteCs?: string;
  readonly options?: readonly ProductInputOption[];
}

export interface ProductTypeDefinition {
  readonly id: string;
  readonly category: ProductCategoryId;
  readonly familyId: string;
  readonly nameCs: string;
  readonly descriptionCs: string;
  readonly requiredInputs: readonly ProductRequiredInput[];
  readonly requiredRoles: readonly string[];
}

const CATALOG_PROFILE_CODE_INPUT: ProductRequiredInput = {
  key: 'profileCode',
  labelCs: 'Kód profilu (rám / hlavní člen)',
  kind: 'text',
  unit: 'text',
  required: false,
  defaultValue: null,
  isCatalogField: true,
  catalogNoteCs: 'Doplňte přesný kód z katalogu Cortizo; bez něj bude export do pily blokován.',
};

const CATALOG_VISIBLE_WIDTH_INPUT: ProductRequiredInput = {
  key: 'profileVisibleWidthMm',
  labelCs: 'Viditelná šířka profilu',
  kind: 'number',
  unit: 'mm',
  required: false,
  defaultValue: null,
  min: 1,
  max: 300,
  step: 0.5,
  isCatalogField: true,
  catalogNoteCs: 'Vyžadováno pro výpočet vnitřního obrysu a délky prutů.',
};

export const PRODUCT_TYPES: readonly ProductTypeDefinition[] = [
  {
    id: 'window_fixed',
    category: 'okna',
    familyId: 'window_fixed',
    nameCs: 'Pevné zasklení (Fix)',
    descriptionCs: 'Neotevíravé okno tvořené rámem a zasklívací lištou.',
    requiredRoles: ['frame', 'glazing_bead'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Celková šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 1200, min: 200, max: 6000, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Celková výška', kind: 'number', unit: 'mm', required: true, defaultValue: 1400, min: 200, max: 4000, step: 1, isCatalogField: false },
      CATALOG_PROFILE_CODE_INPUT,
      CATALOG_VISIBLE_WIDTH_INPUT,
    ],
  },
  {
    id: 'window_turn_tilt',
    category: 'okna',
    familyId: 'window_turn_tilt',
    nameCs: 'Otevíravé / sklopné okno (O/S)',
    descriptionCs: 'Standardní okenní prvek s otevíravě-sklopným křídlem.',
    requiredRoles: ['frame', 'sash', 'glazing_bead'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Celková šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 1200, min: 350, max: 3500, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Celková výška', kind: 'number', unit: 'mm', required: true, defaultValue: 1400, min: 400, max: 2800, step: 1, isCatalogField: false },
      CATALOG_PROFILE_CODE_INPUT,
      CATALOG_VISIBLE_WIDTH_INPUT,
      { key: 'sashClearanceMm', labelCs: 'Vůle křídla v rámu', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 0.5, max: 50, step: 0.5, isCatalogField: true, catalogNoteCs: 'Doplnit z tabulky vůlí katalogu Cortizo.' },
    ],
  },
  {
    id: 'balcony_door',
    category: 'okna',
    familyId: 'balcony_door',
    nameCs: 'Balkónové dveře',
    descriptionCs: 'Otevíravě-sklopné balkónové křídlo v okenním rámu.',
    requiredRoles: ['frame', 'sash', 'glazing_bead'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Celková šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 900, min: 500, max: 2800, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Celková výška', kind: 'number', unit: 'mm', required: true, defaultValue: 2200, min: 1500, max: 3000, step: 1, isCatalogField: false },
      CATALOG_PROFILE_CODE_INPUT,
      CATALOG_VISIBLE_WIDTH_INPUT,
    ],
  },
  {
    id: 'door_hinged',
    category: 'dvere',
    familyId: 'door_hinged',
    nameCs: 'Vchodové otočné dveře',
    descriptionCs: 'Hliníkové vchodové dveře s prahem a vícebodovým zámkem.',
    requiredRoles: ['frame', 'sash', 'glazing_bead', 'threshold'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Celková šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 1000, min: 650, max: 2600, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Celková výška', kind: 'number', unit: 'mm', required: true, defaultValue: 2150, min: 1700, max: 3000, step: 1, isCatalogField: false },
      { key: 'thresholdHeightMm', labelCs: 'Výška prahu', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 5, max: 80, step: 0.5, isCatalogField: true, catalogNoteCs: 'Doplnit dle zvoleného prahového profilu.' },
      CATALOG_PROFILE_CODE_INPUT,
      CATALOG_VISIBLE_WIDTH_INPUT,
    ],
  },
  {
    id: 'sliding_standard',
    category: 'posuvne',
    familyId: 'sliding',
    nameCs: 'Posuvný systém',
    descriptionCs: 'Posuvné okno/dveře na vodicí kolejnici se středovým zámkem.',
    requiredRoles: ['frame', 'sash', 'glazing_bead', 'guide_rail', 'interlock', 'stop', 'brush_seal'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Celková šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 2400, min: 800, max: 6000, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Celková výška', kind: 'number', unit: 'mm', required: true, defaultValue: 2100, min: 600, max: 3200, step: 1, isCatalogField: false },
      { key: 'interlockOverlapMm', labelCs: 'Přesah středového labyrintu', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 5, max: 120, step: 0.5, isCatalogField: true },
      CATALOG_PROFILE_CODE_INPUT,
    ],
  },
  {
    id: 'lift_slide_hs',
    category: 'posuvne',
    familyId: 'lift_slide',
    nameCs: 'Zdvižně-posuvný portál (HS)',
    descriptionCs: 'Velkoformátový zdvižně-posuvný portál s pojezdovými vozíky.',
    requiredRoles: ['frame', 'sash', 'glazing_bead', 'guide_rail', 'interlock', 'stop', 'brush_seal'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Celková šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 3200, min: 1400, max: 8000, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Celková výška', kind: 'number', unit: 'mm', required: true, defaultValue: 2300, min: 1600, max: 3500, step: 1, isCatalogField: false },
      { key: 'carriageHeightMm', labelCs: 'Výška pojezdového vozíku', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 10, max: 120, step: 0.5, isCatalogField: true },
      CATALOG_PROFILE_CODE_INPUT,
    ],
  },
  {
    id: 'roof_glazed',
    category: 'strechy',
    familyId: 'roof_glazed',
    nameCs: 'Prosklená střecha (pultová / sedlová)',
    descriptionCs: 'Geometrie krokví, hřebene a okapu. Statika, sníh a vítr vyžadují katalog a normy.',
    requiredRoles: ['rafter', 'ridge', 'eave', 'glazing_bead'],
    requiredInputs: [
      {
        key: 'roofType',
        labelCs: 'Typ střechy',
        kind: 'select',
        unit: 'none',
        required: true,
        defaultValue: 'mono_pitch',
        isCatalogField: false,
        options: [
          { value: 'mono_pitch', labelCs: 'Pultová střecha' },
          { value: 'gable_roof', labelCs: 'Sedlová střecha' },
        ],
      },
      { key: 'spanMm', labelCs: 'Půdorysné rozpětí', kind: 'number', unit: 'mm', required: true, defaultValue: 3000, min: 500, max: 12000, step: 10, isCatalogField: false },
      { key: 'eaveLengthMm', labelCs: 'Délka okapu (šířka střechy)', kind: 'number', unit: 'mm', required: true, defaultValue: 4000, min: 500, max: 20000, step: 10, isCatalogField: false },
      { key: 'pitchDeg', labelCs: 'Sklon střechy', kind: 'number', unit: 'deg', required: true, defaultValue: 15, min: 2, max: 60, step: 0.5, isCatalogField: false },
      { key: 'rafterCount', labelCs: 'Počet krokví', kind: 'number', unit: 'count', required: true, defaultValue: 5, min: 2, max: 30, step: 1, isCatalogField: false },
      { key: 'ridgeWidthMm', labelCs: 'Šířka hřebenového profilu', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 10, max: 300, step: 0.5, isCatalogField: true, catalogNoteCs: 'Doplnit šířku hřebene z katalogu střechy.' },
      { key: 'rafterWidthMm', labelCs: 'Šířka krokve', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 10, max: 250, step: 0.5, isCatalogField: true, catalogNoteCs: 'Nutné pro výpočet světlých rozměrů polí.' },
      CATALOG_PROFILE_CODE_INPUT,
    ],
  },
  {
    id: 'window_shaped',
    category: 'atypicke',
    familyId: 'window_shaped',
    nameCs: 'Atypické okno (tvarované / obloukové)',
    descriptionCs: 'Lichoběžník, štít, pravidelný n-úhelník, segmentový oblouk, půlkruh nebo kruh.',
    requiredRoles: ['frame', 'glazing_bead'],
    requiredInputs: [
      {
        key: 'shape',
        labelCs: 'Tvar rámu',
        kind: 'select',
        unit: 'none',
        required: true,
        defaultValue: 'trapezoid',
        isCatalogField: false,
        options: [
          { value: 'trapezoid', labelCs: 'Lichoběžník' },
          { value: 'gable', labelCs: 'Štít' },
          { value: 'regular_polygon', labelCs: 'Pravidelný n-úhelník' },
          { value: 'segment_arch', labelCs: 'Segmentový oblouk' },
          { value: 'semicircle', labelCs: 'Půlkruh' },
          { value: 'circle', labelCs: 'Kruh' },
        ],
      },
      { key: 'widthMm', labelCs: 'Základní šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 1400, min: 250, max: 6000, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Výška', kind: 'number', unit: 'mm', required: true, defaultValue: 1200, min: 250, max: 4500, step: 1, isCatalogField: false },
      CATALOG_VISIBLE_WIDTH_INPUT,
      { key: 'minBendRadiusMm', labelCs: 'Minimální poloměr ohybu', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 50, max: 5000, step: 1, isCatalogField: true, catalogNoteCs: 'Bez katalogového údaje se zobrazí W_BEND_RADIUS_UNKNOWN.' },
      CATALOG_PROFILE_CODE_INPUT,
    ],
  },
  {
    id: 'door_shaped',
    category: 'atypicke',
    familyId: 'door_shaped',
    nameCs: 'Atypické dveře (šikmé / obloukové)',
    descriptionCs: 'Atypický dveřní rám s prahem a nadsvětlíkem (štít, oblouk, lichoběžník).',
    requiredRoles: ['frame', 'sash', 'glazing_bead', 'threshold'],
    requiredInputs: [
      { key: 'widthMm', labelCs: 'Základní šířka', kind: 'number', unit: 'mm', required: true, defaultValue: 1100, min: 650, max: 3500, step: 1, isCatalogField: false },
      { key: 'heightMm', labelCs: 'Výška k vrcholu', kind: 'number', unit: 'mm', required: true, defaultValue: 2350, min: 1750, max: 4000, step: 1, isCatalogField: false },
      CATALOG_VISIBLE_WIDTH_INPUT,
      { key: 'minBendRadiusMm', labelCs: 'Minimální poloměr ohybu', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 50, max: 5000, step: 1, isCatalogField: true },
      CATALOG_PROFILE_CODE_INPUT,
    ],
  },
  {
    id: 'corner_coupling',
    category: 'rohovniky_spojovniky',
    familyId: 'corner_coupling',
    nameCs: 'Rohové napojení a řada spojovníků',
    descriptionCs: 'Přímý úkos (direct_mitre) nebo rohový sloupek (corner_post) + spojovníky jednotek.',
    requiredRoles: ['frame', 'coupling'],
    requiredInputs: [
      {
        key: 'mode',
        labelCs: 'Režim napojení',
        kind: 'select',
        unit: 'none',
        required: true,
        defaultValue: 'corner_post',
        isCatalogField: false,
        options: [
          { value: 'direct_mitre', labelCs: 'Přímý úkos (direct_mitre)' },
          { value: 'corner_post', labelCs: 'Rohový sloupek (corner_post)' },
        ],
      },
      { key: 'wallAngleDeg', labelCs: 'Úhel stěn', kind: 'number', unit: 'deg', required: true, defaultValue: 90, min: 30, max: 175, step: 0.5, isCatalogField: false },
      { key: 'frameALengthMm', labelCs: 'Délka rámu A', kind: 'number', unit: 'mm', required: true, defaultValue: 1500, min: 200, max: 6000, step: 1, isCatalogField: false },
      { key: 'frameBLengthMm', labelCs: 'Délka rámu B', kind: 'number', unit: 'mm', required: true, defaultValue: 1500, min: 200, max: 6000, step: 1, isCatalogField: false },
      { key: 'cornerPostOffsetMm', labelCs: 'Odsazení rohového sloupku', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 0, max: 250, step: 0.5, isCatalogField: true, catalogNoteCs: 'null = stav missing_catalog_data.' },
      { key: 'couplerGapMm', labelCs: 'Šířka spáry spojovníku', kind: 'number', unit: 'mm', required: false, defaultValue: null, min: 0, max: 120, step: 0.5, isCatalogField: true, catalogNoteCs: 'null = stav missing_catalog_data.' },
      CATALOG_PROFILE_CODE_INPUT,
    ],
  },
] as const;

export function getProductTypeById(id: string | null | undefined): ProductTypeDefinition | null {
  if (!id) return null;
  return PRODUCT_TYPES.find((t) => t.id === id) ?? null;
}

export function groupProductTypesByCategory(): readonly {
  readonly category: ProductCategoryMeta;
  readonly items: readonly ProductTypeDefinition[];
}[] {
  return PRODUCT_CATEGORIES.map((category) => ({
    category,
    items: PRODUCT_TYPES.filter((item) => item.category === category.id),
  })).filter((g) => g.items.length > 0);
}

/**
 * Sestaví Zod schéma pro konkrétní typ výrobku podle `requiredInputs`.
 * Katalogová pole akceptují `null` bez chyby, aby uživatel mohl pokračovat s varováním.
 */
export function buildProductInputSchema(
  productType: ProductTypeDefinition,
): z.ZodObject<Record<string, z.ZodTypeAny>> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of productType.requiredInputs) {
    if (field.kind === 'number') {
      let numSchema = z
        .number({ error: `Pole „${field.labelCs}“ musí být číslo.` })
        .finite(`Pole „${field.labelCs}“ musí být konečné číslo.`);
      if (field.min != null) {
        numSchema = numSchema.min(
          field.min,
          `Pole „${field.labelCs}“ musí být alespoň ${field.min}${field.unit === 'mm' ? ' mm' : ''}.`,
        );
      }
      if (field.max != null) {
        numSchema = numSchema.max(
          field.max,
          `Pole „${field.labelCs}“ může být nejvýše ${field.max}${field.unit === 'mm' ? ' mm' : ''}.`,
        );
      }
      shape[field.key] = field.required ? numSchema : numSchema.nullable();
    } else if (field.kind === 'select') {
      const allowed = (field.options ?? []).map((o) => o.value);
      const base = z.string().refine(
        (v) => allowed.length === 0 || allowed.includes(v),
        `Neplatná volba v poli „${field.labelCs}“.`,
      );
      shape[field.key] = field.required ? base : base.nullable();
    } else {
      const base = z.string().trim();
      shape[field.key] = field.required
        ? base.min(1, `Pole „${field.labelCs}“ je povinné.`)
        : base.nullable();
    }
  }

  return z.object(shape);
}

export function getInitialProductFormValues(
  productType: ProductTypeDefinition,
): Record<string, number | string | null> {
  const values: Record<string, number | string | null> = {};
  for (const field of productType.requiredInputs) {
    values[field.key] = field.defaultValue;
  }
  return values;
}
