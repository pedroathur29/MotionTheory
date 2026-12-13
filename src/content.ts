export interface Chapter {
  id: string
  numeral: string
  name: string
  /** Each entry is one whole line of the headline: never split further. */
  lines: string[]
  /** What each gesture does: "gesture, then result". */
  hint?: string
  hintTouch?: string
  /** A press-and-hold control. */
  hold?: boolean
  /** A button that performs the gesture for the visitor. */
  demo?: 'sweep' | 'pull'
  place: 'origin' | 'left' | 'right' | 'top' | 'bottom' | 'band' | 'sides' | 'center'
  /** On a narrow screen the words sit above or below the object. */
  narrow?: 'top' | 'bottom'
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'origin',
    numeral: '0',
    name: 'Origin',
    lines: [],
    place: 'origin',
  },
  {
    id: 'inertia',
    numeral: 'I',
    name: 'Inertia',
    lines: ['Everything at rest', 'wants to stay at rest.'],
    hint: 'Move the cursor, or press the left and right arrow keys: the body follows, late.',
    hintTouch: 'Drag a finger sideways: the body follows, late.',
    demo: 'sweep',
    place: 'left',
    narrow: 'bottom',
  },
  {
    id: 'gravity',
    numeral: 'II',
    name: 'Gravity',
    lines: ['Whatever falls', 'learns the ground.'],
    hint: 'Watch the body fall: each bounce is lower than the last, then it rises again.',
    place: 'top',
    narrow: 'top',
  },
  {
    id: 'trajectory',
    numeral: 'III',
    name: 'Trajectory',
    lines: ['A movement is', 'a line that remembers.'],
    hint: 'Scroll to draw the line. Move across it, or use the arrow keys, to part it. Press and hold to pluck it.',
    hintTouch: 'Scroll to draw the line. Drag a finger across it to part it. Press and hold to pluck it.',
    hold: true,
    demo: 'sweep',
    place: 'right',
    narrow: 'top',
  },
  {
    id: 'frames',
    numeral: 'IV',
    name: 'Frames',
    lines: ['Look closer: the line', 'is a sequence of stills.'],
    hint: 'Scroll to expose the line, one still frame at a time.',
    place: 'bottom',
    narrow: 'bottom',
  },
  {
    id: 'rhythm',
    numeral: 'V',
    name: 'Rhythm',
    lines: ['Repeat a movement', 'and it becomes rhythm.'],
    hint: 'Move the cursor or press the arrow keys across the wave: it rises gently to meet you.',
    hintTouch: 'Drag a finger across the wave: it rises gently to meet you.',
    demo: 'sweep',
    place: 'band',
    narrow: 'top',
  },
  {
    id: 'deformation',
    numeral: 'VI',
    name: 'Deformation',
    lines: ['Form is what remains', 'when force lets go.'],
    place: 'sides',
    narrow: 'bottom',
    hint: 'Grab the shape and pull it, with the mouse or the arrow keys. Let go: it sways, then settles.',
    hintTouch: 'Grab the shape and pull it. Let go: it sways, then settles.',
    demo: 'pull',
  },
  {
    id: 'rest',
    numeral: 'VII',
    name: 'Rest',
    lines: ['Every motion begins', 'and ends in a point'],
    place: 'center',
  },
]

/** The J value each chapter is shown at when jumped to (and in reduced motion). */
export const REST_J = [0, 1.45, 2.76, 3.8, 4.78, 5.55, 6.45, 8]
