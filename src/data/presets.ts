import type { ExpressionItem, SceneConfig, StoryboardBeat, VisualStyle } from '../types';

export const BEAT_ARTWORK: Record<VisualStyle, Record<StoryboardBeat['id'], string>> = {
  '2D animation': {
    hook: '/src/assets/images/beat1_2d_wakeup_1795802483103.jpg',
    problem: '/src/assets/images/beat2_2d_backpack_1795802482792.jpg',
    turn: '/src/assets/images/beat3_2d_hallway_1795802484093.jpg',
    close: '/src/assets/images/beat4_2d_collapse_1795802483728.jpg',
  },
  'live-action style': {
    hook: '/src/assets/images/beat1_live_wakeup_1795802484984.jpg',
    problem: '/src/assets/images/beat2_live_backpack_1795802485624.jpg',
    turn: '/src/assets/images/beat3_live_hallway_1795802486834.jpg',
    close: '/src/assets/images/beat4_live_collapse_1795802487152.jpg',
  },
};

export const DEFAULT_EXPRESSIONS: ExpressionItem[] = [
  {
    id: 'exp-1',
    expression: 'Get it together',
    koreanMeaning: '정신을 차리다',
    movie: 'inside out 2',
  },
  {
    id: 'exp-2',
    expression: 'root around',
    koreanMeaning: '이리저리 뒤지다',
    movie: '노팅힐',
  },
  {
    id: 'exp-3',
    expression: 'Millions down the drain',
    koreanMeaning: '수포가 되다',
    movie: '노팅힐',
  },
  {
    id: 'exp-4',
    expression: 'What came over me',
    koreanMeaning: '내가 왜 그랬지',
    movie: '노팅힐',
  },
  {
    id: 'exp-5',
    expression: 'make a big deal out of it',
    koreanMeaning: '호들갑을 떨다, 크게 문제삼다',
    movie: '인사이드아웃2',
  },
];

export const DEFAULT_SCENE: SceneConfig = {
  place: 'Cozy college dorm bedroom & sunlit university classroom hallway',
  characters: 'Joon (panicked college student in a cream hoodie) & Minji (calm classmate in a sage cardigan)',
  situation:
    'Joon oversleeps and thinks he missed an important exam, sprints to class in a panic, and discovers from Minji that the exam is actually tomorrow.',
  style: '2D animation',
};

export const DEFAULT_STORYBOARD: StoryboardBeat[] = [
  {
    id: 'hook',
    label: 'Hook',
    timeRange: '0–7s',
    startSec: 0,
    endSec: 7,
    sceneDescription:
      'A college student wakes up, checks the alarm clock, and suddenly realizes he is late for an important exam. He jumps out of bed in panic.',
    lines: [
      {
        speaker: 'Student',
        text: "Oh no! I'm late for the exam! Get it together! Let's go, now!",
      },
    ],
    usedExpressions: ['Get it together'],
  },
  {
    id: 'problem',
    label: 'Problem',
    timeRange: '7–15s',
    startSec: 7,
    endSec: 15,
    sceneDescription:
      'The student frantically roots around in a messy backpack, throwing notebooks and pens everywhere while searching for exam notes. Unable to find them, he grabs the bag and runs out.',
    lines: [
      {
        speaker: 'Student',
        text: 'I need to root around in my bag!',
      },
      {
        speaker: 'Student',
        text: "I can't find them! Forget it! Let's go!",
      },
    ],
    usedExpressions: ['root around'],
  },
  {
    id: 'turn',
    label: 'Turn',
    timeRange: '15–23s',
    startSec: 15,
    endSec: 23,
    sceneDescription:
      'The student finally reaches the classroom and sees a relaxed friend walking out. Out of breath and confused, he desperately asks if the exam is already over.',
    lines: [
      {
        speaker: 'Student',
        text: 'Minji! Is the exam already over? Millions down the drain!',
      },
      {
        speaker: 'Friend',
        text: "What exam? It's actually tomorrow!",
      },
    ],
    usedExpressions: ['Millions down the drain'],
  },
  {
    id: 'close',
    label: 'Close',
    timeRange: '23–30s',
    startSec: 23,
    endSec: 30,
    sceneDescription:
      'The student freezes in shock, then looks at the camera with an embarrassed smile as his friend bursts into laughter. He dramatically collapses onto a hallway chair.',
    lines: [
      {
        speaker: 'Student',
        text: 'Wait, tomorrow?! What came over me?!',
      },
      {
        speaker: 'Friend',
        text: 'Haha, why did you make a big deal out of it?!',
      },
    ],
    usedExpressions: ['What came over me', 'make a big deal out of it'],
  },
];

export const FILM_CREDIT = 'Made with Google AI Studio · Script by [Yun Hwa Choi]';
