export interface Chapter {
  id: string
  numeral: string
  name: string
  /** Each entry is one whole line of the headline: never split further. */
  lines: string[]
  hint?: string
  hintTouch?: string
  place: 'origin' | 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right' | 'center'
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
    hint: 'Move the cursor. It follows, reluctantly.',
    hintTouch: 'Touch and drag. It follows, reluctantly.',
    place: 'bottom-left',
  },
  {
    id: 'gravity',
    numeral: 'II',
    name: 'Gravity',
    lines: ['Whatever falls', 'learns the ground.'],
    hint: 'Each bounce a little more certain than the last.',
    place: 'top-right',
  },
  {
    id: 'trajectory',
    numeral: 'III',
    name: 'Trajectory',
    lines: ['A movement is', 'a line that remembers.'],
    hint: 'Keep scrolling to draw it. Run the cursor through it, or hold to pluck it.',
    hintTouch: 'Keep scrolling to draw it. Touch and hold to pluck it.',
    place: 'bottom-right',
  },
  {
    id: 'frames',
    numeral: 'IV',
    name: 'Frames',
    lines: ['Look closer: the line', 'is a sequence of stills.'],
    hint: 'Scroll to expose the plate.',
    place: 'bottom-left',
  },
  {
    id: 'rhythm',
    numeral: 'V',
    name: 'Rhythm',
    lines: ['Repeat a movement', 'and it becomes rhythm.'],
    hint: 'Sweep the cursor across the wave.',
    hintTouch: 'Touch the wave.',
    place: 'top-left',
  },
  {
    id: 'deformation',
    numeral: 'VI',
    name: 'Deformation',
    lines: ['Form is what remains', 'when force lets go.'],
    place: 'top-right',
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
export const REST_J = [0, 1.45, 2.92, 3.8, 4.78, 5.55, 6.45, 8]
