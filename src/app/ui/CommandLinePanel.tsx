import { useMemo, useState } from 'react';
import { CornerDownLeft, Terminal } from 'lucide-react';
import { parseCommandLine, suggestCommands } from '../commandLine';

export interface CommandLinePanelProps {
  readonly isDark: boolean;
  readonly onExecuteCommand: (commandName: string, args: readonly string[]) => string | void;
}

/**
 * Příkazový řádek ve stylu AutoCADu nad `src/app/commandLine.ts`.
 * Podporuje LINE, CIRCLE, MOVE, EXTRUDE, ZOOM, UNDO aj. a prázdný Enter opakuje poslední příkaz.
 */
export function CommandLinePanel({ isDark, onExecuteCommand }: CommandLinePanelProps) {
  const [input, setInput] = useState('');
  const [lastCommand, setLastCommand] = useState<string>('');
  const [history, setHistory] = useState<string[]>([
    'Příkazový řádek připraven. Zadejte HELP pro seznam příkazů (Enter opakuje poslední).',
  ]);

  const suggestions = useMemo(
    () => (input.trim() ? suggestCommands(input.split(/\s+/)[0] ?? '').slice(0, 6) : []),
    [input],
  );

  const runText = (raw: string) => {
    const trimmed = raw.trim();
    const effective = trimmed === '' ? lastCommand : trimmed;
    if (!effective) return;

    const parsed = parseCommandLine(effective);
    if (!parsed.ok) {
      setHistory((h) => [...h.slice(-24), `> ${effective}`, `Chyba: ${parsed.message}`]);
      return;
    }

    setLastCommand(effective);
    if (parsed.command.name === 'HELP') {
      setHistory((h) => [
        ...h.slice(-20),
        '> HELP',
        'Příkazy: LINE, CIRCLE, MOVE, ROTATE, EXTRUDE, FILLET, ZOOM, UNDO, REDO, DIST, BOX, CYLINDER',
      ]);
      return;
    }

    const reply = onExecuteCommand(parsed.command.name, parsed.args);
    setHistory((h) => [
      ...h.slice(-24),
      `> ${parsed.command.name} ${parsed.args.join(' ')}`.trim(),
      reply || `Spuštěno: ${parsed.command.name}`,
    ]);
  };

  const borderCls = isDark ? 'border-[#2c3442]' : 'border-slate-300';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div data-testid="command-line-panel" className="flex h-full min-h-0 flex-col text-xs">
      <div className={`flex items-center justify-between border-b px-3 py-2 ${borderCls}`}>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Terminal className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          Příkazový řádek (AutoCAD)
        </span>
        {lastCommand && (
          <span className={`font-mono text-[10px] ${mutedCls}`}>
            Poslední: {lastCommand}
          </span>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2 font-mono text-[11px]">
        {history.map((line, idx) => (
          <div
            key={idx}
            className={
              line.startsWith('>')
                ? 'text-blue-400'
                : line.startsWith('Chyba:')
                  ? 'text-rose-400'
                  : mutedCls
            }
          >
            {line}
          </div>
        ))}
      </div>

      {suggestions.length > 0 && (
        <div className={`flex flex-wrap gap-1 border-t px-3 py-1.5 ${borderCls}`}>
          {suggestions.map((cmd) => (
            <button
              key={cmd.name}
              type="button"
              onClick={() => setInput(`${cmd.name} `)}
              className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                isDark ? 'border-[#334054] bg-[#161c26] hover:bg-slate-800' : 'border-slate-300 bg-slate-100'
              }`}
              title={cmd.syntax}
            >
              {cmd.name}
            </button>
          ))}
        </div>
      )}

      <form
        className={`flex items-center gap-1.5 border-t px-3 py-2 ${borderCls}`}
        onSubmit={(e) => {
          e.preventDefault();
          runText(input);
          setInput('');
        }}
      >
        <input
          type="text"
          aria-label="Příkazový řádek"
          placeholder={lastCommand ? `Enter opakuje: ${lastCommand}` : 'Např. LINE 0,0 100,0 nebo ZOOM top'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className={`flex-1 rounded border px-2 py-1 font-mono text-xs ${
            isDark ? 'border-[#334054] bg-[#141922] text-slate-100' : 'border-slate-300 bg-white'
          }`}
        />
        <button
          type="submit"
          className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
        >
          <CornerDownLeft className="h-3 w-3" aria-hidden="true" />
          OK
        </button>
      </form>
    </div>
  );
}
