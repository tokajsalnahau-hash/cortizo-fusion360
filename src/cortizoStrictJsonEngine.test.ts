import { describe, expect, it, vi } from 'vitest';
import {
  CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION,
  CORTIZO_SYSTEM_INSTRUCTION,
  CORTIZO_SYSTEM_INSTRUCTION_JSON,
  CORTIZO_SYSTEM_INSTRUCTION_JSON_STRING,
  CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION,
  FUSION_360_NATIVE_ACTION_MAP,
  parseAndExtractCortizoParams,
  parseAndValidateCortizoFlatJsonResponse,
  parseAndValidateCortizoJsonResponse,
  queryCortizoCatalogStrictJson,
  queryCortizoExtractorStrictJson,
  queryCortizoFlatStrictJson,
  resolveCortizoFunctionalSpecification,
  resolveFusion360NativeAction,
  runCortizoPreCommitValidation,
  validateAndMapUiSignalToFusionCore,
} from './app/cortizoStrictJsonEngine';

describe('Cortizo Strict JSON Engine & System Instruction', () => {
  it('definuje přísnou systémovou instrukci zakazující volný text a halucinace', () => {
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('Cortizo');
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('JSON');
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('ERR_MISSING_CATALOG_DATA');
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('id_profilu');
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('kovani');
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('tesneni');
    expect(CORTIZO_SYSTEM_INSTRUCTION).toContain('postup');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('specializovaný technický poradce pro hliníkové systémy Cortizo');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('otevírání, zavírání či změna měřítka');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('technickým listům Cortizo');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('řídící signály');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('adsk.fusion.ExtrudeFeatures.addSimple');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('rozteče kování');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('AUTOMATICKÁ GENERACE VÝROBNÍ DOKUMENTACE');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('STANDARDY GUI FUSION 360 / AUTOCAD');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('KOMPLETNÍ POKRYTÍ NATIVNÍCH PRACOVNÍCH PROSTORŮ FUSION 360');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Render, Animace, Simulace, Výroba');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('okamžitě zamítnut a odůvodněn');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Nosnost kování vs. hmotnost zasklení');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Tepelná roztažnost');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Výrobní odpočty a frézování');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('EN AW-6063 T5 / T6');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Statické posouzení na zatížení větrem');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Tepelná izolace (EN ISO 10077-1)');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('EXPORT DAT PRO CNC OBRÁBĚCÍ STROJE');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('KRITICKÝ POŽADAVEK NA UI/UX');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Nabídka, Výroba, Tisk / PDF, Posunout, Plocha, Těleso, Skica, Origin, Katalog, Kusovník');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('PRAVIDLO PRO VALIDACI PARAMETRŮ PŘED ZÁPISEM DO MODELU');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('neprovede zápis do modelu a do konzole vypíše chybové hlášení v češtině');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('KRITICKÁ KONTROLA PRACOVNÍHO PROSTORU A 1:1 MĚŘÍTKO');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Měřítko pracovního prostoru a všech exportů je fixováno na striktní poměr 1:1');
    expect(CORTIZO_TECHNICAL_ADVISOR_SYSTEM_INSTRUCTION).toContain('Zaveď striktní reset výřezu');

    const funcSpec = resolveCortizoFunctionalSpecification({
      systemId: 'COR-70-IND',
      widthMm: 1000,
      heightMm: 1400,
      manipulationState: 'open',
      scaleFactor: 1.2,
    });
    expect(funcSpec.skalovaneRozmeryMm).toEqual({ widthMm: 1200, heightMm: 1680 });
    expect(funcSpec.stavebniHloubkaRamuMm).toBe(70);
    expect(funcSpec.kovani.length).toBeGreaterThanOrEqual(4);
    expect(funcSpec.tesneni).toHaveLength(3);
    expect(funcSpec.vLimitechKatalogu).toBe(true);
  });

  it('mapuje nativní zkratky Fusion 360, simuluje materiál, vítr, izolaci Uw a generuje 5-osý CNC G-kód', () => {
    expect(FUSION_360_NATIVE_ACTION_MAP.length).toBeGreaterThanOrEqual(22);
    expect(resolveFusion360NativeAction('e')?.fusionApiMethod).toBe(
      'adsk.fusion.ExtrudeFeatures.addSimple',
    );
    expect(resolveFusion360NativeAction('F6')?.fusionApiMethod).toBe('adsk.core.Viewport.fit');
    expect(resolveFusion360NativeAction('p')?.fusionApiMethod).toBe(
      'adsk.fusion.DrawingDocument.exportPDF',
    );
    expect(resolveFusion360NativeAction('Origin')?.fusionApiMethod).toBe(
      'adsk.fusion.Component.originConstructionPoints',
    );
    expect(resolveFusion360NativeAction('Skica')?.fusionApiMethod).toBe(
      'adsk.fusion.Sketches.itemByName',
    );
    expect(resolveFusion360NativeAction('Těleso')?.fusionApiMethod).toBe(
      'adsk.fusion.BRepBodies.item',
    );
    expect(resolveFusion360NativeAction('Plocha')?.fusionApiMethod).toBe(
      'adsk.fusion.BRepFaces.item',
    );
    expect(resolveFusion360NativeAction('Kusovník')?.fusionApiMethod).toBe(
      'adsk.fusion.DrawingTables.bomPartsList',
    );
    expect(resolveFusion360NativeAction('Výroba')?.fusionApiMethod).toBe(
      'adsk.fusion.CAMManager.activeDocument',
    );
    expect(resolveFusion360NativeAction('Orbit')?.fusionApiMethod).toBe(
      'adsk.core.Viewport.camera',
    );
    expect(resolveFusion360NativeAction('Tisk/PDF')?.fusionApiMethod).toBe(
      'adsk.fusion.DrawingDocument.exportPDF',
    );
    expect(resolveFusion360NativeAction('Nabídka')?.fusionApiMethod).toBe(
      'adsk.fusion.DrawingDocument.exportPDF',
    );

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const okGuard = runCortizoPreCommitValidation({
      signalType: 'scale_change',
      systemId: 'COR-70-IND',
      widthMm: 2600,
      heightMm: 1550,
      glazingMm: 28,
      wallThicknessMm: 2.2,
      sashCount: 3,
      windPressurePa: 800,
    });
    expect(okGuard.allowed).toBe(true);
    expect(okGuard.consoleErrorMessage).toBeNull();

    const blockedGuard = runCortizoPreCommitValidation({
      signalType: 'scale_change',
      systemId: 'COR-70-IND',
      widthMm: 2200,
      heightMm: 2700,
      glazingMm: 64,
      wallThicknessMm: 1.4,
      sashCount: 1,
      windPressurePa: 800,
    });
    expect(blockedGuard.allowed).toBe(false);
    expect(blockedGuard.consoleErrorMessage).toContain('Operace zastavena — zápis do modelu neproveden');
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy).toHaveBeenCalledWith(expect.stringContaining('Operace zastavena — zápis do modelu neproveden'));
    errSpy.mockRestore();

    const validSignal = validateAndMapUiSignalToFusionCore({
      signalType: 'scale_change',
      systemId: 'COR-70-IND',
      widthMm: 1200,
      heightMm: 1500,
      glazingMm: 44,
      wallThicknessMm: 2.2,
      windPressurePa: 1200,
      surfaceFinishKind: 'ral_powder_70um',
    });
    expect(validSignal.valid).toBe(true);
    expect(validSignal.rejected).toBe(false);
    expect(validSignal.fusionAlertLevel).toBe('ok');
    expect(validSignal.fusionStatusBanner).toContain('Výpočet v pořádku');
    expect(validSignal.materialProperties.alloy).toBe('EN AW-6063 T5 / T6');
    expect(validSignal.materialProperties.coatingThicknessUm).toBe(70);
    expect(validSignal.materialProperties.totalAluminumMassKg).toBeGreaterThan(10);
    expect(validSignal.windStatics.windLoadExceeded).toBe(false);
    expect(validSignal.windStatics.calculatedDeflectionMm).toBeLessThan(
      validSignal.windStatics.maxAllowedDeflectionMm,
    );
    expect(validSignal.thermalInsulation.uwWPerM2K).toBeLessThan(1.0);
    expect(['A+', 'A', 'B']).toContain(validSignal.thermalInsulation.energyClass);
    expect(validSignal.cncProduction.gCodeLines[0]).toContain('% O7001');
    expect(validSignal.cncProduction.gCodeLines.some((l) => l.includes('M30'))).toBe(true);
    expect(validSignal.parametricPropagation.clearOpeningMm.widthMm).toBeGreaterThan(1000);
    expect(validSignal.parametricPropagation.glassCutMm.widthMm).toBeLessThan(
      validSignal.parametricPropagation.sashOuterMm.widthMm,
    );
    expect(validSignal.physicsSimulation.totalSashWeightKg).toBeGreaterThan(40);
    expect(validSignal.physicsSimulation.hardwareLoadExceeded).toBe(false);
    expect(validSignal.physicsSimulation.thermalExpansionMm).toBeGreaterThan(1);
    expect(validSignal.physicsSimulation.thermalExpansionExceeded).toBe(false);
    expect(validSignal.manufacturingDeductions.gasketDeductionPerSideMm).toBeGreaterThan(0);
    expect(validSignal.manufacturingDeductions.hardwareMillingOpsCs.length).toBe(3);
    expect(validSignal.parametricPropagation.lockingPointsCount).toBeGreaterThanOrEqual(6);
    expect(validSignal.manufacturingDocsReady).toBe(true);
    expect(validSignal.requiresSceneRedraw).toBe(true);
    expect(validSignal.requiresBomRecalc).toBe(true);

    const invalidSignal = validateAndMapUiSignalToFusionCore({
      signalType: 'extrude',
      systemId: 'COR-60',
      widthMm: 2200,
      heightMm: 2600,
      glazingMm: 62,
      wallThicknessMm: 1.4,
      scaleFactor: 1.2,
      deltaTK: 65,
      windPressurePa: 2000,
    });
    expect(invalidSignal.valid).toBe(false);
    expect(invalidSignal.rejected).toBe(true);
    expect(invalidSignal.fusionAlertLevel).toBe('compute_failed');
    expect(invalidSignal.fusionStatusBanner).toContain('Chyba výpočtu (Časová osa)');
    expect(invalidSignal.fusionStatusBanner).toContain('Změna zastavena');
    expect(invalidSignal.windStatics.windLoadExceeded).toBe(true);
    expect(invalidSignal.physicsSimulation.hardwareLoadExceeded).toBe(true);
    expect(invalidSignal.physicsSimulation.thermalExpansionExceeded).toBe(true);
    expect(invalidSignal.issuesCs.length).toBeGreaterThanOrEqual(6);
    expect(invalidSignal.manufacturingDocsReady).toBe(false);
    expect(invalidSignal.requiresSceneRedraw).toBe(false);
  });

  it('definuje finální extraktor instrukci a extrahuje reálné parametry COR 70 pro CAD/výrobu', () => {
    expect(CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION).toContain('profil_id');
    expect(CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION).toContain('nazev');
    expect(CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION).toContain('technicka_specifikace');
    expect(CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION).toContain('postup_montaze');
    expect(CORTIZO_EXTRACTOR_SYSTEM_INSTRUCTION).toContain('0');

    const rawJson = queryCortizoExtractorStrictJson('COR 70');
    const extracted = parseAndExtractCortizoParams(rawJson);

    expect(extracted.ok).toBe(true);
    if (extracted.ok) {
      expect(extracted.cadParams.profileId).toBe('COR-70');
      expect(extracted.cadParams.frameDepthMm).toBe(70);
      expect(extracted.cadParams.sashDepthMm).toBe(78);
      expect(extracted.cadParams.ufWPerM2K).toBe(1.2);
      expect(extracted.cadParams.glazingMaxThicknessMm).toBe(55);
      expect(Array.isArray(extracted.cadParams.assemblySteps)).toBe(true);
    }

    // Neznámý profil vrátí 0 u všech polí
    const missingExtracted = parseAndExtractCortizoParams(
      queryCortizoExtractorStrictJson('COR-UNKNOWN-999'),
    );
    expect(missingExtracted.ok).toBe(true);
    if (missingExtracted.ok) {
      expect(missingExtracted.raw).toEqual({
        profil_id: 0,
        nazev: 0,
        technicka_specifikace: 0,
        postup_montaze: 0,
      });
      expect(missingExtracted.cadParams.frameDepthMm).toBe(0);
    }

    // Halucinované profil_id mimo katalogy musí validační vrstva odmítnout
    const fakeRes = parseAndExtractCortizoParams(
      JSON.stringify({
        profil_id: 'COR-HALLUCINATED-555',
        nazev: 'Vymyšlený profil',
        technicka_specifikace: { hloubka_ramu_mm: 99 },
        postup_montaze: ['Krok 1'],
      }),
    );
    expect(fakeRes.ok).toBe(false);
    if (!fakeRes.ok) {
      expect(fakeRes.error_code).toBe('ERR_UNKNOWN_PROFILE_ID');
    }
  });

  it('definuje JSON systémovou instrukci pro 3 přesná pole a fallback 0', () => {
    expect(CORTIZO_SYSTEM_INSTRUCTION_JSON.role).toBe(
      'Technický expert na hliníkové systémy Cortizo',
    );
    expect(CORTIZO_SYSTEM_INSTRUCTION_JSON.instruction).toContain('profil_nazev');
    expect(CORTIZO_SYSTEM_INSTRUCTION_JSON.instruction).toContain('technicka_specifikace');
    expect(CORTIZO_SYSTEM_INSTRUCTION_JSON.instruction).toContain('postup_montaze');
    expect(CORTIZO_SYSTEM_INSTRUCTION_JSON.instruction).toContain('0');
    expect(JSON.parse(CORTIZO_SYSTEM_INSTRUCTION_JSON_STRING)).toEqual(
      CORTIZO_SYSTEM_INSTRUCTION_JSON,
    );
  });

  it('vrací validní 3-klíčový JSON z katalogu nebo 0 pro chybějící data', () => {
    const okRaw = queryCortizoFlatStrictJson('cor-4200');
    const okParsed = parseAndValidateCortizoFlatJsonResponse(okRaw);
    expect(okParsed.ok).toBe(true);
    if (okParsed.ok) {
      expect(okParsed.data.profil_nazev).toBe('COR 4200 (4201)');
      expect(okParsed.data.technicka_specifikace).not.toBe(0);
      expect(Array.isArray(okParsed.data.postup_montaze)).toBe(true);
    }

    const missingRaw = queryCortizoFlatStrictJson('NEEXISTUJICI-PROFIL');
    const missingParsed = parseAndValidateCortizoFlatJsonResponse(missingRaw);
    expect(missingParsed).toEqual({
      ok: true,
      data: {
        profil_nazev: 0,
        technicka_specifikace: 0,
        postup_montaze: 0,
      },
    });

    expect(
      parseAndValidateCortizoFlatJsonResponse('Volný text {"profil_nazev":0,"technicka_specifikace":0,"postup_montaze":0}'),
    ).toEqual({ ok: false, error_code: 'ERR_FREE_TEXT_FORBIDDEN' });
  });

  it('vrací validní JSON z katalogu Cortizo pro existující systém bez volného textu', () => {
    const raw = queryCortizoCatalogStrictJson('cor-vision');
    const parsed = parseAndValidateCortizoJsonResponse(raw);

    expect(parsed.status).toBe('ok');
    if (parsed.status === 'ok') {
      expect(parsed.id_profilu).toBe('7401');
      expect(parsed.rada_profilu).toBe('COR Vision');
      expect(parsed.technicke_parametry.hloubka_mm).toBe(116);
      expect(parsed.kovani.length).toBeGreaterThan(0);
      expect(parsed.tesneni.length).toBeGreaterThan(0);
      expect(parsed.postup.length).toBeGreaterThan(0);
    }
  });

  it('vrací chybový kód ERR_MISSING_CATALOG_DATA pro neznámý profil', () => {
    const raw = queryCortizoCatalogStrictJson('COR-99999-UNKNOWN');
    const parsed = parseAndValidateCortizoJsonResponse(raw);

    expect(parsed).toEqual({
      status: 'error',
      error_code: 'ERR_MISSING_CATALOG_DATA',
      missing_fields: ['COR-99999-UNKNOWN'],
    });
  });

  it('odmítne jakýkoliv volný text mimo JSON objekt a smyšlené ID profilu', () => {
    const withProse = 'Zde je odpověď:\n{"status":"ok"}';
    expect(parseAndValidateCortizoJsonResponse(withProse)).toEqual({
      status: 'error',
      error_code: 'ERR_FREE_TEXT_FORBIDDEN',
      missing_fields: ['json_object'],
    });

    const hallucinated = JSON.stringify({
      status: 'ok',
      id_profilu: 'FAKE-999',
      rada_profilu: 'COR Fake',
      technicke_parametry: {
        hloubka_mm: 50,
        hmotnost_g_na_m: 1000,
        plocha_prurezu_mm2: 350,
        moment_setrvacnosti_ix_mm4: 100000,
        uf_w_m2k: 2.0,
      },
      kovani: ['šroub'],
      tesneni: ['EPDM'],
      postup: ['montáž'],
    });

    expect(parseAndValidateCortizoJsonResponse(hallucinated)).toEqual({
      status: 'error',
      error_code: 'ERR_UNKNOWN_PROFILE_ID',
      missing_fields: ['FAKE-999'],
    });
  });
});
