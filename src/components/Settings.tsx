export interface Setting {
  id: 'music' | 'motion' | 'jump' | 'notes';
  name: string;
  /** What it does, in a few words. */
  does: string;
  on: boolean;
  /** Set when something else has to be on first. */
  disabled?: boolean;
  onSwitch: () => void;
}

/** Everything a visitor can switch on and off. The browser opens and closes it, and minds the focus. */
export function Settings({ settings }: { settings: Setting[] }) {
  return (
    <>
      <button type="button" className="opens" popoverTarget="settings">
        Settings
      </button>
      <div id="settings" className="sheet" popover="auto" role="group" aria-label="Settings">
        {settings.map(({ id, name, does, on, disabled, onSwitch }) => (
          <button
            key={id}
            type="button"
            role="switch"
            className="switch"
            aria-checked={on}
            aria-labelledby={`setting-${id}`}
            aria-describedby={`setting-${id}-does`}
            disabled={disabled}
            data-setting={id}
            onClick={onSwitch}
          >
            <span id={`setting-${id}`}>{name}</span>
            <small id={`setting-${id}-does`}>{does}</small>
          </button>
        ))}
      </div>
    </>
  );
}
