export interface SemanticKnowledgeDoc {
  readonly id: string;
  readonly category: 'profile' | 'glass' | 'norm' | 'cam' | 'system';
  readonly title: string;
  readonly summary: string;
}

export const CORTIZO_SEMANTIC_CORPUS: readonly SemanticKnowledgeDoc[] = [
  {
    id: 'cor-70',
    category: 'profile',
    title: 'Cortizo COR 70 (Obvodový rám a sloupek)',
    summary: 'Hliníkový profilový systém s přerušeným tepelným mostem PA66 GF25, hloubka rámu 70 mm, vysoká statická tuhost pro obvodové stěny zimních zahrad a pevné fixy.',
  },
  {
    id: 'cor-4200',
    category: 'profile',
    title: 'Cortizo COR 4200 (Posuvný systém)',
    summary: 'Dvoukolejnicový nebo tříkolejnicový posuvný systém COR 4200 pro čelní posuvná křídla teras a zimních zahrad, tichý pojezd po nerezové kolejnici, nosnost křídla až 200 kg.',
  },
  {
    id: 'cor-roof',
    category: 'system',
    title: 'Cortizo COR Roof (Střešní krokve a žlab)',
    summary: 'Nosná střešní konstrukce zimních zahrad s momentem setrvačnosti Ix = 125.4 cm4, integrovaným odvodněním v čelním okapu a minimálním doporučeným sklonem 5 stupňů.',
  },
  {
    id: 'cor-vision-plus',
    category: 'profile',
    title: 'Cortizo COR Vision Plus (Minimalistický posuv)',
    summary: 'Velkoformátové posuvné stěny se subtilním středovým sloupkem 25 mm pro panoramatické prosklení s vysokým podílem denního světla.',
  },
  {
    id: 'millennium-plus',
    category: 'profile',
    title: 'Cortizo Millennium Plus (Vstupní dveře)',
    summary: 'Zesílené tepelně izolované vstupní dveře do zimní zahrady s nízkým prahem a vícebodovým bezpečnostním zamykáním.',
  },
  {
    id: 'izos-triple-vsg',
    category: 'glass',
    title: 'IZOS Energy+ / Security+ Trojsklo VSG',
    summary: 'Bezpečnostní izolační trojsklo s lepeným sklem VSG 44.2/55.2 pro střešní a svislé zasklení celoročně vytápěných zimních zahrad, Ug kolem 0.5–0.6 W/m²K.',
  },
  {
    id: 'izos-double-vsg',
    category: 'glass',
    title: 'IZOS Double VSG (Dvojsklo)',
    summary: 'Lehčí izolační dvojsklo s bezpečnostní fólií PVB pro sezónní nebo nevytápěné zimní zahrady, nižší hmotnost na střešních krokvích.',
  },
  {
    id: 'izos-shadow',
    category: 'glass',
    title: 'IZOS Shadow (Protisluneční zasklení)',
    summary: 'Sklo s nízkým solárním faktorem g pro jižní a západní orientaci zimních zahrad proti letnímu přehřívání interiéru.',
  },
  {
    id: 'csn-en-1991-1-3',
    category: 'norm',
    title: 'ČSN EN 1991-1-3 (Sněhové oblasti ČR I–VIII)',
    summary: 'Charakteristické zatížení sněhem na zemi podle nadmořské výšky a sněhové oblasti České republiky. Určuje nutný počet a dimenzi střešních krokví COR Roof.',
  },
  {
    id: 'csn-en-1999-1-1',
    category: 'norm',
    title: 'ČSN EN 1999-1-1 (Průhyb hliníkových konstrukcí L/200)',
    summary: 'Statické posouzení průhybu hliníkových krokví a rámů na mezní hodnotu L/200 a dovolené napětí materiálu EN AW-6060 / 6063 T6.',
  },
  {
    id: 'nsz-283-2021',
    category: 'norm',
    title: 'Nový stavební zákon č. 283/2021 Sb. (Drobná stavba)',
    summary: 'Klasifikace zimní zahrady podle zastavěné plochy do 40 m², výšky do 5 m a odstupu od hranice pozemku minimálně 2 m.',
  },
  {
    id: 'csn-73-0540',
    category: 'norm',
    title: 'ČSN 73 0540-2 (Tepelná technika a kondenzace)',
    summary: 'Kritická vnitřní povrchová teplota Tsi > 12.6 °C proti rosení a plísním na tepelných mostech PA66 GF25 a v napojení na fasádu ETICS.',
  },
  {
    id: 'cam-miter-45',
    category: 'cam',
    title: 'CAM & Pily 45°/90° (Pressta Eisele / Graule ZS)',
    summary: 'Optimalizace řezu ze skladových tyčí 6500 mm s prořezem kotouče 4 mm, rohový odečet EPDM těsnění -168 mm a rezerva 1.5 %.',
  },
];

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}
