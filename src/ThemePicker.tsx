import { Check, ChevronDown, Palette } from 'lucide-react'
import { useState } from 'react'
import { choose, themes, type Theme, useTheme } from './theme'
import { Spray } from './Hanami'

export function ThemePicker() {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <div className="themePicker">
      <button
        type="button"
        className="setting"
        aria-label="Theme"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Palette />
        <span className="fill">Theme</span>
        <i aria-hidden="true" />
        <small>{themes[theme]}</small>
        <ChevronDown />
      </button>
      {open && (
        <div className="themeGrid" role="group" aria-label="Choose theme">
          {Object.entries(themes).map(([id, name]) => (
            <button
              type="button"
              key={id}
              data-palette={id}
              aria-pressed={theme === id}
              onClick={() => choose(id as Theme)}
            >
              <span className="themeSample" aria-hidden="true">
                {id === 'hanami' ? (
                  <Spray variant="mark" />
                ) : (
                  <>
                    <i />
                    <i />
                    <i />
                  </>
                )}
                {theme === id && <Check />}
              </span>
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
