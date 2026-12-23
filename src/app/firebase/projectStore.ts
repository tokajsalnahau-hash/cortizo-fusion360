import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type { CzechSnowZoneId, FootprintShape, WinterGardenParams } from '../../render/FusionSceneManager';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import {
  ALLOWED_CURRENCIES,
  ALLOWED_FINISHES,
  ALLOWED_FOOTPRINT_SHAPES,
  ALLOWED_GLASS_TYPES,
  ALLOWED_PROJECT_STATUSES,
  ALLOWED_SNOW_ZONES,
  clampNumber,
  DEFAULT_COMPANY_PRICING,
  isValidEntityId,
  sanitizeString,
  SCHEMA_LIMITS,
  type CompanyPricingConfig,
  type ProjectStatus,
  type QuoteCurrency,
} from './schemaConstraints';

export interface CloudUserProfile {
  readonly uid: string;
  readonly displayName: string;
  readonly companyName: string;
}

export interface CloudWinterGardenProject {
  readonly id: string;
  readonly ownerId: string;
  readonly projectName: string;
  readonly clientName: string;
  readonly params: WinterGardenParams;
  readonly unitMarginPercent: number;
  readonly vatRatePercent: number;
  readonly currency: QuoteCurrency;
  readonly status: ProjectStatus;
  readonly updatedAtMs: number;
}

export interface CloudCompanyPreset {
  readonly id: string;
  readonly ownerId: string;
  readonly presetName: string;
  readonly params: WinterGardenParams;
  readonly updatedAtMs: number;
}

function normalizeCadParams(params: WinterGardenParams) {
  const footprintShape: FootprintShape = ALLOWED_FOOTPRINT_SHAPES.includes(
    params.footprintShape ?? 'rectangle',
  )
    ? (params.footprintShape ?? 'rectangle')
    : 'rectangle';

  const finish = ALLOWED_FINISHES.includes(params.finish) ? params.finish : 'ral-7016';
  const glassType = ALLOWED_GLASS_TYPES.includes(params.glassType) ? params.glassType : 'triple-vsg';
  const snowZone: CzechSnowZoneId = ALLOWED_SNOW_ZONES.includes(params.snowZone ?? 'III')
    ? (params.snowZone ?? 'III')
    : 'III';

  const frontHeightMm = clampNumber(
    params.frontHeightMm,
    SCHEMA_LIMITS.FRONT_HEIGHT_MM_MIN,
    SCHEMA_LIMITS.FRONT_HEIGHT_MM_MAX,
    2400,
  );
  const ridgeHeightMm = clampNumber(
    Math.max(frontHeightMm + 150, params.ridgeHeightMm),
    SCHEMA_LIMITS.RIDGE_HEIGHT_MM_MIN,
    SCHEMA_LIMITS.RIDGE_HEIGHT_MM_MAX,
    Math.max(frontHeightMm + 700, 3100),
  );

  return {
    footprintShape,
    widthMm: clampNumber(params.widthMm, SCHEMA_LIMITS.WIDTH_MM_MIN, SCHEMA_LIMITS.WIDTH_MM_MAX, 4200),
    depthMm: clampNumber(params.depthMm, SCHEMA_LIMITS.DEPTH_MM_MIN, SCHEMA_LIMITS.DEPTH_MM_MAX, 3000),
    wingWidthMm: clampNumber(
      params.wingWidthMm,
      SCHEMA_LIMITS.WING_WIDTH_MM_MIN,
      SCHEMA_LIMITS.WING_WIDTH_MM_MAX,
      2200,
    ),
    wingDepthMm: clampNumber(
      params.wingDepthMm,
      SCHEMA_LIMITS.WING_DEPTH_MM_MIN,
      SCHEMA_LIMITS.WING_DEPTH_MM_MAX,
      1800,
    ),
    chamferWidthMm: clampNumber(
      params.chamferWidthMm,
      SCHEMA_LIMITS.CHAMFER_WIDTH_MM_MIN,
      SCHEMA_LIMITS.CHAMFER_WIDTH_MM_MAX,
      1100,
    ),
    chamferDepthMm: clampNumber(
      params.chamferDepthMm,
      SCHEMA_LIMITS.CHAMFER_DEPTH_MM_MIN,
      SCHEMA_LIMITS.CHAMFER_DEPTH_MM_MAX,
      1100,
    ),
    frontHeightMm,
    ridgeHeightMm,
    rafterCount: clampNumber(
      params.rafterCount,
      SCHEMA_LIMITS.RAFTER_COUNT_MIN,
      SCHEMA_LIMITS.RAFTER_COUNT_MAX,
      8,
    ),
    frontSliderSashes: clampNumber(
      params.frontSliderSashes,
      SCHEMA_LIMITS.SASH_COUNT_MIN,
      SCHEMA_LIMITS.SASH_COUNT_MAX,
      2,
    ),
    finish,
    glassType,
    snowZone,
    showDimensions: Boolean(params.showDimensions),
  };
}

function toMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export async function loadOrInitUserProfile(user: User): Promise<CloudUserProfile> {
  const path = `users/${user.uid}`;
  if (!isValidEntityId(user.uid)) {
    throw new Error('Neplatné UID uživatele.');
  }
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: sanitizeString(data.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX_LEN, user.displayName || 'Konstruktér Cortizo'),
        companyName: sanitizeString(data.companyName, SCHEMA_LIMITS.COMPANY_NAME_MAX_LEN, ''),
      };
    }
    const profilePayload = {
      uid: user.uid,
      displayName: sanitizeString(user.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX_LEN, 'Konstruktér Cortizo'),
      companyName: 'Cortizo Engineering CZ',
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return {
      uid: user.uid,
      displayName: profilePayload.displayName,
      companyName: profilePayload.companyName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserCompanyProfile(
  uid: string,
  displayName: string,
  companyName: string,
): Promise<CloudUserProfile> {
  const path = `users/${uid}`;
  try {
    const safeDisplay = sanitizeString(displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX_LEN, 'Konstruktér Cortizo');
    const safeCompany = typeof companyName === 'string' ? companyName.trim().slice(0, SCHEMA_LIMITS.COMPANY_NAME_MAX_LEN) : '';
    await updateDoc(doc(db, 'users', uid), {
      displayName: safeDisplay,
      companyName: safeCompany,
      updatedAt: serverTimestamp(),
    });
    return { uid, displayName: safeDisplay, companyName: safeCompany };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserProjects(uid: string): Promise<readonly CloudWinterGardenProject[]> {
  const path = 'projects';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items: CloudWinterGardenProject[] = snap.docs.map((d) => {
      const raw = d.data();
      const cad = normalizeCadParams({
        footprintShape: raw.footprintShape,
        widthMm: raw.widthMm,
        depthMm: raw.depthMm,
        wingWidthMm: raw.wingWidthMm,
        wingDepthMm: raw.wingDepthMm,
        chamferWidthMm: raw.chamferWidthMm,
        chamferDepthMm: raw.chamferDepthMm,
        frontHeightMm: raw.frontHeightMm,
        ridgeHeightMm: raw.ridgeHeightMm,
        rafterCount: raw.rafterCount,
        frontSliderSashes: raw.frontSliderSashes,
        finish: raw.finish,
        glassType: raw.glassType,
        snowZone: raw.snowZone,
        showDimensions: raw.showDimensions,
      });
      return {
        id: d.id,
        ownerId: String(raw.ownerId ?? uid),
        projectName: sanitizeString(raw.projectName, SCHEMA_LIMITS.PROJECT_NAME_MAX_LEN, 'Zimní zahrada'),
        clientName: sanitizeString(raw.clientName, SCHEMA_LIMITS.CLIENT_NAME_MAX_LEN, 'Zákazník'),
        params: cad,
        unitMarginPercent: clampNumber(raw.unitMarginPercent, SCHEMA_LIMITS.MARGIN_PERCENT_MIN, SCHEMA_LIMITS.MARGIN_PERCENT_MAX, 22),
        vatRatePercent: clampNumber(raw.vatRatePercent, SCHEMA_LIMITS.VAT_PERCENT_MIN, SCHEMA_LIMITS.VAT_PERCENT_MAX, 21),
        currency: ALLOWED_CURRENCIES.includes(raw.currency) ? raw.currency : 'CZK',
        status: ALLOWED_PROJECT_STATUSES.includes(raw.status) ? raw.status : 'draft',
        updatedAtMs: toMs(raw.updatedAt),
      };
    });
    return items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudProject(
  uid: string,
  input: {
    readonly existingProjectId?: string;
    readonly projectName: string;
    readonly clientName: string;
    readonly params: WinterGardenParams;
    readonly unitMarginPercent: number;
    readonly vatRatePercent: number;
    readonly currency: QuoteCurrency;
  },
): Promise<string> {
  const projectId =
    input.existingProjectId && isValidEntityId(input.existingProjectId)
      ? input.existingProjectId
      : `wg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const path = `projects/${projectId}`;
  const cad = normalizeCadParams(input.params);
  const safeProjectName = sanitizeString(input.projectName, SCHEMA_LIMITS.PROJECT_NAME_MAX_LEN, 'Zimní zahrada Cortizo');
  const safeClientName = sanitizeString(input.clientName, SCHEMA_LIMITS.CLIENT_NAME_MAX_LEN, 'B2B Investor');
  const unitMarginPercent = clampNumber(
    input.unitMarginPercent,
    SCHEMA_LIMITS.MARGIN_PERCENT_MIN,
    SCHEMA_LIMITS.MARGIN_PERCENT_MAX,
    22,
  );
  const vatRatePercent = clampNumber(
    input.vatRatePercent,
    SCHEMA_LIMITS.VAT_PERCENT_MIN,
    SCHEMA_LIMITS.VAT_PERCENT_MAX,
    21,
  );
  const currency: QuoteCurrency = ALLOWED_CURRENCIES.includes(input.currency) ? input.currency : 'CZK';

  try {
    const ref = doc(db, 'projects', projectId);
    const existing = input.existingProjectId ? await getDoc(ref) : null;
    if (existing && existing.exists()) {
      await updateDoc(ref, {
        projectName: safeProjectName,
        clientName: safeClientName,
        ...cad,
        unitMarginPercent,
        vatRatePercent,
        currency,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        projectName: safeProjectName,
        clientName: safeClientName,
        ...cad,
        unitMarginPercent,
        vatRatePercent,
        currency,
        status: 'draft',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return projectId;
  } catch (error) {
    handleFirestoreError(error, existingIsUpdate(input.existingProjectId), path);
  }
}

function existingIsUpdate(id?: string): OperationType {
  return id ? OperationType.UPDATE : OperationType.CREATE;
}

export async function updateCloudProjectStatus(projectId: string, status: ProjectStatus): Promise<void> {
  if (!isValidEntityId(projectId)) return;
  const safeStatus: ProjectStatus = ALLOWED_PROJECT_STATUSES.includes(status) ? status : 'draft';
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      status: safeStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  if (!isValidEntityId(projectId)) return;
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCompanyPresets(uid: string): Promise<readonly CloudCompanyPreset[]> {
  const path = 'presets';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data();
        const cad = normalizeCadParams({
          footprintShape: raw.footprintShape,
          widthMm: raw.widthMm,
          depthMm: raw.depthMm,
          wingWidthMm: raw.wingWidthMm,
          wingDepthMm: raw.wingDepthMm,
          chamferWidthMm: raw.chamferWidthMm,
          chamferDepthMm: raw.chamferDepthMm,
          frontHeightMm: raw.frontHeightMm,
          ridgeHeightMm: raw.ridgeHeightMm,
          rafterCount: raw.rafterCount,
          frontSliderSashes: raw.frontSliderSashes,
          finish: raw.finish,
          glassType: raw.glassType,
          snowZone: raw.snowZone,
          showDimensions: true,
        });
        return {
          id: d.id,
          ownerId: String(raw.ownerId ?? uid),
          presetName: sanitizeString(raw.presetName, SCHEMA_LIMITS.PRESET_NAME_MAX_LEN, 'Firemní preset'),
          params: cad,
          updatedAtMs: toMs(raw.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCompanyPreset(
  uid: string,
  presetName: string,
  params: WinterGardenParams,
): Promise<string> {
  const presetId = `pre_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `presets/${presetId}`;
  const cad = normalizeCadParams(params);
  const { showDimensions: _ignored, ...cadWithoutShowDim } = cad;
  try {
    await setDoc(doc(db, 'presets', presetId), {
      ownerId: uid,
      presetName: sanitizeString(presetName, SCHEMA_LIMITS.PRESET_NAME_MAX_LEN, 'Firemní preset Cortizo'),
      ...cadWithoutShowDim,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return presetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCompanyPreset(presetId: string): Promise<void> {
  if (!isValidEntityId(presetId)) return;
  const path = `presets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'presets', presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function sanitizeCompanyPricingConfig(
  raw: Partial<Record<keyof CompanyPricingConfig, unknown>> | null | undefined,
): CompanyPricingConfig {
  const src = raw ?? {};
  return {
    aluminumRateCzkPerKg: clampNumber(
      src.aluminumRateCzkPerKg,
      SCHEMA_LIMITS.PRICING_ALU_MIN,
      SCHEMA_LIMITS.PRICING_ALU_MAX,
      DEFAULT_COMPANY_PRICING.aluminumRateCzkPerKg,
    ),
    roofGlassTripleRateCzkPerM2: clampNumber(
      src.roofGlassTripleRateCzkPerM2,
      SCHEMA_LIMITS.PRICING_GLASS_MIN,
      SCHEMA_LIMITS.PRICING_GLASS_MAX,
      DEFAULT_COMPANY_PRICING.roofGlassTripleRateCzkPerM2,
    ),
    roofGlassDoubleRateCzkPerM2: clampNumber(
      src.roofGlassDoubleRateCzkPerM2,
      SCHEMA_LIMITS.PRICING_GLASS_MIN,
      SCHEMA_LIMITS.PRICING_GLASS_MAX,
      DEFAULT_COMPANY_PRICING.roofGlassDoubleRateCzkPerM2,
    ),
    wallGlassTripleRateCzkPerM2: clampNumber(
      src.wallGlassTripleRateCzkPerM2,
      SCHEMA_LIMITS.PRICING_GLASS_MIN,
      SCHEMA_LIMITS.PRICING_GLASS_MAX,
      DEFAULT_COMPANY_PRICING.wallGlassTripleRateCzkPerM2,
    ),
    wallGlassDoubleRateCzkPerM2: clampNumber(
      src.wallGlassDoubleRateCzkPerM2,
      SCHEMA_LIMITS.PRICING_GLASS_MIN,
      SCHEMA_LIMITS.PRICING_GLASS_MAX,
      DEFAULT_COMPANY_PRICING.wallGlassDoubleRateCzkPerM2,
    ),
    sliderSashRateCzk: clampNumber(
      src.sliderSashRateCzk,
      SCHEMA_LIMITS.PRICING_SASH_MIN,
      SCHEMA_LIMITS.PRICING_SASH_MAX,
      DEFAULT_COMPANY_PRICING.sliderSashRateCzk,
    ),
    hardwareBaseCzk: clampNumber(
      src.hardwareBaseCzk,
      SCHEMA_LIMITS.PRICING_HW_BASE_MIN,
      SCHEMA_LIMITS.PRICING_HW_BASE_MAX,
      DEFAULT_COMPANY_PRICING.hardwareBaseCzk,
    ),
    fabricationBaseCzk: clampNumber(
      src.fabricationBaseCzk,
      SCHEMA_LIMITS.PRICING_FAB_BASE_MIN,
      SCHEMA_LIMITS.PRICING_FAB_BASE_MAX,
      DEFAULT_COMPANY_PRICING.fabricationBaseCzk,
    ),
    installRateCzkPerM2: clampNumber(
      src.installRateCzkPerM2,
      SCHEMA_LIMITS.PRICING_INSTALL_M2_MIN,
      SCHEMA_LIMITS.PRICING_INSTALL_M2_MAX,
      DEFAULT_COMPANY_PRICING.installRateCzkPerM2,
    ),
  };
}

export async function loadCompanyPricing(uid: string): Promise<CompanyPricingConfig> {
  if (!isValidEntityId(uid)) return DEFAULT_COMPANY_PRICING;
  const path = `pricing/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'pricing', uid));
    if (!snap.exists()) {
      return DEFAULT_COMPANY_PRICING;
    }
    return sanitizeCompanyPricingConfig(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCompanyPricing(
  uid: string,
  pricing: CompanyPricingConfig,
): Promise<CompanyPricingConfig> {
  if (!isValidEntityId(uid)) {
    throw new Error('Neplatné UID uživatele.');
  }
  const path = `pricing/${uid}`;
  const clamped = sanitizeCompanyPricingConfig(pricing);
  try {
    const ref = doc(db, 'pricing', uid);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...clamped,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ...clamped,
        updatedAt: serverTimestamp(),
      });
    }
    return clamped;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
