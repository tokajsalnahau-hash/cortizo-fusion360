import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_CURRENCIES,
  ALLOWED_FINISHES,
  ALLOWED_FOOTPRINT_SHAPES,
  ALLOWED_GLASS_TYPES,
  ALLOWED_PROJECT_STATUSES,
  ALLOWED_SNOW_ZONES,
  SCHEMA_ID_PATTERN,
  SCHEMA_LIMITS,
  isValidEntityId,
} from '../src/app/firebase/schemaConstraints';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprintJson = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, { properties: Record<string, { maxLength?: number; pattern?: string; enum?: string[] }> }>;
  firestore: Record<string, unknown>;
};

describe('Firestore Security Rules & Blueprint Synchronicity (Dirty Dozen Invariants)', () => {
  it('enforces global default-deny safety net and verified-user writes', () => {
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
    expect(rulesText).toContain('request.auth.token.email_verified == true');
  });

  it('rejects ID poisoning and keeps ID pattern identical across blueprint, rules, and TS', () => {
    expect(rulesText).toContain(SCHEMA_ID_PATTERN.replace('\\', '\\\\'));
    expect(blueprintJson.entities.WinterGardenProject?.properties.ownerId?.pattern).toBe(SCHEMA_ID_PATTERN);
    expect(isValidEntityId('proj_01-cortizo')).toBe(true);
    expect(isValidEntityId('x'.repeat(200))).toBe(false);
    expect(isValidEntityId('bad$id/inject')).toBe(false);
  });

  it('synchronizes volumetric string bounds and enum values across TS, blueprint, and rules', () => {
    expect(blueprintJson.entities.WinterGardenProject?.properties.projectName?.maxLength).toBe(
      SCHEMA_LIMITS.PROJECT_NAME_MAX_LEN,
    );
    expect(blueprintJson.entities.CompanyPreset?.properties.presetName?.maxLength).toBe(
      SCHEMA_LIMITS.PRESET_NAME_MAX_LEN,
    );
    for (const shape of ALLOWED_FOOTPRINT_SHAPES) {
      expect(rulesText).toContain(`'${shape}'`);
    }
    for (const finish of ALLOWED_FINISHES) {
      expect(rulesText).toContain(`'${finish}'`);
    }
    for (const glass of ALLOWED_GLASS_TYPES) {
      expect(rulesText).toContain(`'${glass}'`);
    }
    for (const zone of ALLOWED_SNOW_ZONES) {
      expect(rulesText).toContain(`'${zone}'`);
    }
    for (const cur of ALLOWED_CURRENCIES) {
      expect(rulesText).toContain(`'${cur}'`);
    }
    for (const st of ALLOWED_PROJECT_STATUSES) {
      expect(rulesText).toContain(`'${st}'`);
    }
  });

  it('prevents shadow field injection, ownership hijack, terminal bypass, and unscoped list queries', () => {
    // Shadow field gate via hasAll + hasOnly + affectedKeys
    expect(rulesText).toContain('data.keys().hasOnly(');
    expect(rulesText).toContain('affectedKeys().hasOnly(');
    // Ownership & createdAt immutability + server timestamps
    expect(rulesText).toContain('incoming().ownerId == existing().ownerId');
    expect(rulesText).toContain('incoming().createdAt == existing().createdAt');
    expect(rulesText).toContain('incoming().createdAt == request.time');
    expect(rulesText).toContain('incoming().updatedAt == request.time');
    // Terminal state lock
    expect(rulesText).toContain("existing().status != 'approved'");
    // PII / User list isolation + scoped list queries
    expect(rulesText).toMatch(/match \/users\/\{userId\}[\s\S]*?allow list:\s*if false;/);
    expect(rulesText).toMatch(/match \/projects\/\{projectId\}[\s\S]*?allow list:\s*if isSignedIn\(\) && existing\(\)\.ownerId == request\.auth\.uid;/);
    expect(rulesText).toMatch(/match \/presets\/\{presetId\}[\s\S]*?allow list:\s*if isSignedIn\(\) && existing\(\)\.ownerId == request\.auth\.uid;/);
    expect(rulesText).toMatch(/match \/pricing\/\{userId\}[\s\S]*?allow list:\s*if false;/);
  });

  it('synchronizes CompanyPricing blueprint and bounded rate rules', () => {
    expect(blueprintJson.entities.CompanyPricing?.properties.ownerId?.pattern).toBe(SCHEMA_ID_PATTERN);
    expect(rulesText).toContain('function isValidCompanyPricing(data)');
    expect(rulesText).toContain(`data.aluminumRateCzkPerKg >= ${SCHEMA_LIMITS.PRICING_ALU_MIN}`);
    expect(rulesText).toContain(`data.aluminumRateCzkPerKg <= ${SCHEMA_LIMITS.PRICING_ALU_MAX}`);
    expect(rulesText).toContain(`data.installRateCzkPerM2 <= ${SCHEMA_LIMITS.PRICING_INSTALL_M2_MAX}`);
    expect(rulesText).toMatch(/match \/pricing\/\{userId\}[\s\S]*?allow delete:\s*if false;/);
  });
});
