/**
 * Sjednocený reaktivní Command Dispatcher a stavový log pro UI příkazy (Sestava, Křídla,
 * Kinematika, Parametry, Skica/CAD operace, Měření a Export BOM/CSV).
 * Zajišťuje, že každé tlačítko v rozhraní má explicitní handler, okamžitě aktualizuje stav,
 * přepočítá geometrii, 2D náhled i kusovník a zaznamená odezvu v reaktivním logu.
 */

export type DispatchedCommandCategory =
  | 'sestava'
  | 'kridla'
  | 'kinematika'
  | 'parametry'
  | 'zobrazeni'
  | 'mereni'
  | 'cad'
  | 'export';

export type DispatchedCommandStatus = 'executed' | 'reactive_pending' | 'error';

export type SyncedModuleTarget =
  | '3D geometrie'
  | '2D náhled'
  | 'Kusovník BOM'
  | 'DAG graf'
  | 'CAM / Výroba'
  | 'Soubor / Export';

export interface DispatchedCommandLogEntry {
  readonly id: string;
  readonly commandId: string;
  readonly labelCs: string;
  readonly category: DispatchedCommandCategory;
  readonly status: DispatchedCommandStatus;
  readonly messageCs: string;
  readonly targets: readonly SyncedModuleTarget[];
  readonly timestampIso: string;
  readonly revision?: string | number;
  readonly fusionApiCall?: string;
}

export interface DispatchCommandInput {
  readonly commandId: string;
  readonly labelCs: string;
  readonly category: DispatchedCommandCategory;
  readonly targets: readonly SyncedModuleTarget[];
  readonly execute: () => string | void;
  readonly revision?: string | number;
  readonly reactiveFallback?: boolean;
  readonly fusionApiCall?: string;
}

export class AppUiCommandDispatcher {
  private entries: DispatchedCommandLogEntry[] = [];
  private listeners = new Set<(log: readonly DispatchedCommandLogEntry[]) => void>();
  private seq = 0;

  subscribe(listener: (log: readonly DispatchedCommandLogEntry[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.entries);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getLog(): readonly DispatchedCommandLogEntry[] {
    return this.entries;
  }

  clearLog(): void {
    this.entries = [];
    this.emit();
  }

  dispatch(input: DispatchCommandInput): DispatchedCommandLogEntry {
    this.seq += 1;
    const timestampIso = new Date().toISOString();
    try {
      const reply = input.execute();
      const entry: DispatchedCommandLogEntry = {
        id: `cmdlog-${this.seq}`,
        commandId: input.commandId,
        labelCs: input.labelCs,
        category: input.category,
        status: input.reactiveFallback ? 'reactive_pending' : 'executed',
        messageCs:
          reply && reply.trim().length > 0
            ? reply
            : `${input.labelCs} — aktualizováno (${input.targets.join(', ')})`,
        targets: input.targets,
        timestampIso,
        revision: input.revision,
        fusionApiCall: input.fusionApiCall,
      };
      this.entries = [entry, ...this.entries.slice(0, 49)];
      this.emit();
      return entry;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const entry: DispatchedCommandLogEntry = {
        id: `cmdlog-${this.seq}`,
        commandId: input.commandId,
        labelCs: input.labelCs,
        category: input.category,
        status: 'error',
        messageCs: `Chyba příkazu ${input.labelCs}: ${msg}`,
        targets: input.targets,
        timestampIso,
        revision: input.revision,
        fusionApiCall: input.fusionApiCall,
      };
      this.entries = [entry, ...this.entries.slice(0, 49)];
      this.emit();
      return entry;
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.entries);
    }
  }
}
