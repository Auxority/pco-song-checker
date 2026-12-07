export const defaults = {
  exemptBundels: ['Eigen', 'Publiek domein'],
  opwekkingBundels: ['Opwekking', 'Opwekking Kids', 'Opwekking Tieners'],
  arrangementNameBundels: ['Opwekking', 'Opwekking Kids', 'Opwekking Tieners', 'Sela', 'Elly & Rikkert', 'Johannes de Heer'],
  maxLinesDutch: 4,
  // ProPresenter shows the Dutch translation under these, so their blocks hold fewer lines.
  otherLanguages: ['Engels', 'Overig'],
  maxLinesOther: 2,
  maxLineLength: 44,
  headers: ['VERSE', 'PRECHORUS', 'CHORUS', 'POST-CHORUS', 'BRIDGE', 'BREAKDOWN', 'INTRO', 'INSTRUMENTAL', 'INTERLUDE', 'TURNAROUND', 'VAMP', 'TAG', 'OUTRO', 'ENDING'],
};

export type Settings = typeof defaults;
