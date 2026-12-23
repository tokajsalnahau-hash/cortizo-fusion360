import { describe, expect, it } from 'vitest';
import { mapNavigationPointerEvent } from './viewportEventCoordinator';
import { parseCommandLine } from './commandLine';
import { sanitizePersistedUi } from './stores/uiStore';

describe('viewport/navigation a commandLine', () => {
  it('mapuje Fusion 360 ovládání přesně podle zadání', () => {
    expect(mapNavigationPointerEvent({ button: 1 }, 'fusion360')).toBe('pan');
    expect(mapNavigationPointerEvent({ button: 1, shiftKey: true }, 'fusion360')).toBe('orbit');
    expect(mapNavigationPointerEvent({ button: 1, isDoubleClick: true }, 'fusion360')).toBe(
      'zoom_to_fit',
    );
    expect(mapNavigationPointerEvent({ button: 0 }, 'fusion360')).toBe('select_replace');
    expect(mapNavigationPointerEvent({ button: 0, ctrlKey: true }, 'fusion360')).toBe('select_add');
    expect(mapNavigationPointerEvent({ button: 0, shiftKey: true }, 'fusion360')).toBe(
      'select_remove',
    );
    expect(mapNavigationPointerEvent({ button: 0, isDrag: true }, 'fusion360')).toBe('box_select');
    expect(mapNavigationPointerEvent({ button: 2 }, 'fusion360')).toBe('context_menu');
  });

  it('podporuje rozdílné schéma Inventor (MMB = orbit, Shift+MMB = pan)', () => {
    expect(mapNavigationPointerEvent({ button: 1 }, 'inventor')).toBe('orbit');
    expect(mapNavigationPointerEvent({ button: 1, shiftKey: true }, 'inventor')).toBe('pan');
  });

  it('parsuje příkazy LINE a CIRCLE v příkazovém řádku', () => {
    const l = parseCommandLine('LINE 0,0 100,50');
    expect(l.ok).toBe(true);
    if (l.ok) {
      expect(l.command.name).toBe('LINE');
      expect(l.args).toEqual(['0,0', '100,50']);
    }
    const c = parseCommandLine('C 10,10 50');
    expect(c.ok).toBe(true);
    if (c.ok) {
      expect(c.command.name).toBe('CIRCLE');
    }
  });

  it('sanitizuje perzistovaný uiStore vč. navigationScheme, displayStyle a cameraProjection', () => {
    const sanitized = sanitizePersistedUi({
      version: 1,
      state: {
        navigationScheme: 'inventor',
        cameraProjection: 'orthographic',
        displayStyle: 'wireframe',
        selectedProductTypeId: 'window_shaped',
      },
    });
    expect(sanitized.navigationScheme).toBe('inventor');
    expect(sanitized.cameraProjection).toBe('orthographic');
    expect(sanitized.displayStyle).toBe('wireframe');
    expect(sanitized.selectedProductTypeId).toBe('window_shaped');
  });
});
