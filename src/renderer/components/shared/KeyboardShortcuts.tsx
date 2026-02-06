export interface KeyboardShortcut {
  keys: string;
  description: string;
}

interface KeyboardShortcutsProps {
  shortcuts: KeyboardShortcut[];
}

export function KeyboardShortcuts({ shortcuts }: KeyboardShortcutsProps) {
  return (
    <div className="keyboard-shortcuts" aria-label="Keyboard shortcuts">
      {shortcuts.map((shortcut) => (
        <div key={`${shortcut.keys}:${shortcut.description}`} className="keyboard-shortcut">
          <kbd>{shortcut.keys}</kbd>
          <span>{shortcut.description}</span>
        </div>
      ))}
    </div>
  );
}
