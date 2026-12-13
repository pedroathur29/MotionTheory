import { useEffect } from 'react'
import { CHAPTERS } from './content'
import { boot } from './engine/boot'

export function App() {
  useEffect(() => boot(), [])

  return (
    <>
      <header className="header">
        <span className="header__mark" translate="no">
          Motion Theory
        </span>
        <span className="header__meta">A study in seven movements</span>
      </header>

      <nav className="nav" aria-label="Chapters">
        <span className="nav__rail" aria-hidden="true">
          <span className="nav__fill" />
        </span>
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button className="nav__item" data-goto={i}>
                <span className="nav__num" translate="no" aria-hidden="true">
                  {c.numeral}
                </span>
                <span className="nav__name">{c.name}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main>
        <h1 className="title" translate="no">
          <span className="word word--back">Motion</span> <span className="word word--front">Theory</span>
        </h1>

        <div className="overlay">
          {CHAPTERS.map((c, i) => (
            <section key={c.id} className={`chapter chapter--${c.place}`} data-chapter={c.id} aria-labelledby={`${c.id}-title`}>
              {c.place === 'origin' ? (
                <>
                  <p className="origin__lede" data-in="0" id={`${c.id}-title`}>
                    An interactive study of movement, composition and transformation.
                  </p>
                  <p className="origin__cue" data-in="1">
                    <span className="origin__cue-line" aria-hidden="true" />
                    Scroll to begin
                  </p>
                </>
              ) : (
                <>
                  <p className="chapter__label" data-in="0">
                    <span className="chapter__num" translate="no">
                      {c.numeral}
                    </span>
                    <span>{c.name}</span>
                  </p>
                  <h2 className="chapter__title" id={`${c.id}-title`}>
                    {c.lines.map((line, n) => (
                      <span key={line}>
                        <span className="line" data-in={n + 1}>
                          {line}
                          {i === CHAPTERS.length - 1 && n === c.lines.length - 1 && (
                            <span className="dot" aria-hidden="true" />
                          )}
                        </span>{' '}
                      </span>
                    ))}
                  </h2>
                  {c.hint && (
                    <p className="chapter__hint" data-in={c.lines.length + 1}>
                      <span className="hint--fine">{c.hint}</span>
                      <span className="hint--touch">{c.hintTouch ?? c.hint}</span>
                    </p>
                  )}
                  {c.id === 'frames' && (
                    <p className="plate" data-in={c.lines.length + 2} aria-hidden="true">
                      <span className="plate__label">Plate</span>
                      <span className="plate__count" data-frames="26" translate="no">
                        00 / 26
                      </span>
                    </p>
                  )}
                  {c.id === 'deformation' && (
                    <p className="chapter__hint" data-in={c.lines.length + 1}>
                      <button className="hold" data-hold>
                        <span className="hold__ring" aria-hidden="true" />
                        Press and hold
                      </button>
                    </p>
                  )}
                  {i === CHAPTERS.length - 1 && (
                    <footer className="end" data-in={c.lines.length + 2}>
                      <p>
                        <span translate="no">MOTION THEORY</span> is an independent study. Nothing here is for sale.
                      </p>
                      <button className="end__again" data-goto="0">
                        Begin again
                      </button>
                    </footer>
                  )}
                </>
              )}
            </section>
          ))}
        </div>

        <div className="track" aria-hidden="true">
          {CHAPTERS.map((c) => (
            <div key={c.id} id={c.id} className={`track__${c.id}`} data-marker />
          ))}
        </div>
      </main>

      <canvas className="stage" aria-hidden="true" />
      <div className="form-fallback" aria-hidden="true" hidden />
      <div className="cursor" aria-hidden="true" />
      <div className="loader" aria-hidden="true">
        <span className="loader__dot" />
      </div>
    </>
  )
}
