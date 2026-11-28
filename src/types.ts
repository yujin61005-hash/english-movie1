export type VisualStyle = '2D animation' | 'live-action style';

export interface ExpressionItem {
  id: string;
  expression: string;
  koreanMeaning: string;
  movie: string;
}

export interface SceneConfig {
  place: string;
  characters: string;
  situation: string;
  style: VisualStyle;
}

export interface DialogueLine {
  speaker: 'Student' | 'Friend';
  text: string;
}

export interface StoryboardBeat {
  id: 'hook' | 'problem' | 'turn' | 'close';
  label: string;
  timeRange: string;
  startSec: number;
  endSec: number;
  sceneDescription: string;
  lines: DialogueLine[];
  usedExpressions: string[];
}

export interface BeatAudioData {
  beatId: StoryboardBeat['id'];
  wavBase64: string;
  durationSec: number;
  lineTimings?: Array<{ startSec: number; endSec: number }>;
}
