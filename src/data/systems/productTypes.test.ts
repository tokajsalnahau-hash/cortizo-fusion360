import { describe, expect, it } from 'vitest';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_TYPES,
  buildProductInputSchema,
  getInitialProductFormValues,
  groupProductTypesByCategory,
} from './productTypes';
import { loadFamilyCatalogFromDir } from './systemsFsLoader';

describe('systems/productTypes a nové rodiny YAML', () => {
  it('načte všech 11 rodin včetně window_shaped, door_shaped, roof_glazed a corner_coupling', () => {
    const res = loadFamilyCatalogFromDir();
    expect(res.ok).toBe(true);
    expect(res.issues).toEqual([]);
    for (const id of [
      'window_shaped',
      'door_shaped',
      'roof_glazed',
      'corner_coupling',
    ]) {
      expect(res.catalog.familiesById[id]).toBeDefined();
    }
    expect(res.catalog.familiesById['roof_glazed']?.requiredProfileRoles).toEqual(
      expect.arrayContaining(['rafter', 'ridge', 'eave']),
    );
    expect(res.catalog.familiesById['corner_coupling']?.optionalProfileRoles).toContain(
      'corner_post',
    );
  });

  it('seskupí PRODUCT_TYPES do všech 6 kategorií a drží katalogové údaje na null', () => {
    const grouped = groupProductTypesByCategory();
    expect(grouped.length).toBe(PRODUCT_CATEGORIES.length);

    for (const pt of PRODUCT_TYPES) {
      for (const field of pt.requiredInputs) {
        if (field.isCatalogField) {
          expect(field.defaultValue).toBeNull();
        }
      }
    }
  });

  it('validuje dynamické formuláře přes Zod a odmítne neplatná čísla v mm', () => {
    const shaped = PRODUCT_TYPES.find((p) => p.id === 'window_shaped');
    expect(shaped).toBeDefined();
    if (!shaped) return;

    const schema = buildProductInputSchema(shaped);
    const defaults = getInitialProductFormValues(shaped);
    expect(schema.safeParse(defaults).success).toBe(true);

    const invalid = { ...defaults, widthMm: -100 };
    expect(schema.safeParse(invalid).success).toBe(false);
  });
});
