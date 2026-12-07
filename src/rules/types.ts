export type Attachment = { filename: string; pcoType: string; contentType: string | null };

export type Key = { name: string | null; startingKey: string; startingMinor: boolean; attachments: Attachment[] };

export type Arrangement = {
  id: string;
  name: string;
  bpm: number | null;
  meter: string | null;
  sequence: string[];
  chordChart: string;
  chordChartKey: string | null;
  controle: string | null;
  keys: Key[];
  attachments: Attachment[];
};

export type Song = {
  id: string;
  title: string;
  ccliNumber: number | null;
  author: string | null;
  copyright: string | null;
  bundel: string | null;
  taal: string | null;
  arrangements: Arrangement[];
};

export type Status = 'pass' | 'warning' | 'error' | 'info';

// rule is a message name in _locales; details are values from the song, not text to translate.
export type Finding = { rule: string; status: Status; details?: string[] };
