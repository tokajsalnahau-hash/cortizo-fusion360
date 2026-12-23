import { describe, expect, it, vi } from 'vitest';
import { AppUiCommandDispatcher } from './cortizoCommandDispatcher';
import { solveCortizoTrigonometry } from '../extensions/manufacturing/cortizoTrigonometricCore';
import { buildCortizoAutoBom } from '../extensions/manufacturing/cortizoAutoBomEngine';

describe('AppUiCommandDispatcher & reaktivní propagace parametrů', () => {
  it('loguje příkazy, okamžitě notifikuje odběratele a podporuje reaktivní fallback i mazání logu', () => {
    const dispatcher = new AppUiCommandDispatcher();
    const snapshots: number[] = [];
    const unsubscribe = dispatcher.subscribe((log) => {
      snapshots.push(log.length);
    });

    expect(snapshots).toEqual([0]);

    const executed = dispatcher.dispatch({
      commandId: 'sash-slide',
      labelCs: 'Posuvné křídlo',
      category: 'kinematika',
      targets: ['3D geometrie', '2D náhled', 'Kusovník BOM'],
      execute: () => 'Posuv aktivován na 320 mm.',
      revision: 1,
      fusionApiCall: 'adsk.fusion.MoveFeatures.add',
    });

    expect(executed.status).toBe('executed');
    expect(executed.messageCs).toBe('Posuv aktivován na 320 mm.');
    expect(executed.fusionApiCall).toBe('adsk.fusion.MoveFeatures.add');
    expect(executed.targets).toContain('Kusovník BOM');
    expect(dispatcher.getLog()).toHaveLength(1);

    const pending = dispatcher.dispatch({
      commandId: 'cad-loft-stub',
      labelCs: 'Loft tělesa',
      category: 'cad',
      targets: ['3D geometrie', 'DAG graf'],
      reactiveFallback: true,
      execute: () => 'Reaktivní operace zařazena do historie.',
    });

    expect(pending.status).toBe('reactive_pending');
    expect(dispatcher.getLog()[0]?.id).toBe(pending.id);

    const errored = dispatcher.dispatch({
      commandId: 'export-csv-fail',
      labelCs: 'Export CSV',
      category: 'export',
      targets: ['Soubor / Export'],
      execute: () => {
        throw new Error('Testovací chyba exportu');
      },
    });

    expect(errored.status).toBe('error');
    expect(errored.messageCs).toContain('Testovací chyba exportu');

    dispatcher.clearLog();
    expect(dispatcher.getLog()).toHaveLength(0);
    unsubscribe();

    const afterUnsub = vi.fn();
    const unsub2 = dispatcher.subscribe(afterUnsub);
    unsub2();
    dispatcher.dispatch({
      commandId: 'zoom-fit',
      labelCs: 'Přiblížit vše',
      category: 'zobrazeni',
      targets: ['3D geometrie'],
      execute: () => {},
    });
    expect(afterUnsub).toHaveBeenCalledTimes(1);
  });

  it('udržuje maximálně 50 posledních záznamů v reaktivním logu', () => {
    const dispatcher = new AppUiCommandDispatcher();
    for (let i = 0; i < 65; i += 1) {
      dispatcher.dispatch({
        commandId: `cmd-${i}`,
        labelCs: `Příkaz ${i}`,
        category: 'sestava',
        targets: ['3D geometrie'],
        execute: () => `OK ${i}`,
      });
    }
    const log = dispatcher.getLog();
    expect(log).toHaveLength(50);
    expect(log[0]?.commandId).toBe('cmd-64');
  });

  it('správně propaguje změny rozměrů, délky tyče (6000/6500 mm) a prořezu zvolené pily do BOM', () => {
    const calcBase = solveCortizoTrigonometry({
      systemId: 'COR-70-IND',
      shapeKind: 'rectangle',
      openingKind: 'turn_tilt',
      widthMm: 1450,
      heightMm: 1550,
      glassThicknessMm: 44,
    });

    const bomNarrowKerf = buildCortizoAutoBom(calcBase, {
      stockBarLengthMm: 6000,
      sawKerfMm: 4.2,
    });
    const bomWideKerf = buildCortizoAutoBom(calcBase, {
      stockBarLengthMm: 6000,
      sawKerfMm: 4.8,
    });
    const bom6500 = buildCortizoAutoBom(calcBase, {
      stockBarLengthMm: 6500,
      sawKerfMm: 4.2,
    });

    expect(bomNarrowKerf.barPlan6000.params.kerfMm).toBe(4.2);
    expect(bomWideKerf.barPlan6000.params.kerfMm).toBe(4.8);
    expect(bomWideKerf.barPlan6000.utilizationPct).toBeLessThanOrEqual(
      bomNarrowKerf.barPlan6000.utilizationPct,
    );
    expect(bom6500.barPlan6000.params.barLengthMm).toBe(6500);
    expect(bom6500.barPlan6000.bars[0]?.barLengthMm).toBe(6500);
  });
});
