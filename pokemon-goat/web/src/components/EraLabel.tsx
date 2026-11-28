const ERA_LABELS: Record<string, string> = {
  vgc10: 'VGC 2010',
  vgc11: 'VGC 2011',
  vgc12: 'VGC 2012',
  vgc13: 'VGC 2013',
  vgc14: 'VGC 2014',
  vgc15: 'VGC 2015',
  vgc16: 'VGC 2016',
  vgc17: 'VGC 2017',
  vgc18: 'VGC 2018',
  sun: 'Sun Series',
  moon: 'Moon Series',
  ultra: 'Ultra Series',
  swsh2: 'Series 2',
  swsh3: 'Series 3',
  swsh5: 'Series 5',
  swsh7: 'Series 7',
  swsh8: 'Series 8',
  swsh9: 'Series 9',
  vgc22: 'VGC 2022',
  sva: 'Reg A',
  svb: 'Reg B',
  svc: 'Reg C',
  svd: 'Reg D',
  sve: 'Reg E',
  svf: 'Reg F',
  svg: 'Reg G',
  svh: 'Reg H',
  svi: 'Reg I',
  'svi-b': 'Reg I-B',
  'svj': 'Reg J',
  'm-a': 'Reg M-A',
  'm-b': 'Reg M-B',
  'm-c': 'Reg M-C',
};

export function eraLabel(era: string): string {
  return ERA_LABELS[era] ?? era.toUpperCase();
}

export const ERA_ORDER = [
  'vgc10', 'vgc11', 'vgc12', 'vgc13', 'vgc14', 'vgc15', 'vgc16', 'vgc17', 'vgc18',
  'sun', 'moon', 'ultra',
  'swsh2', 'swsh3', 'swsh5', 'swsh7', 'swsh8', 'swsh9',
  'vgc22',
  'sva', 'svb', 'svc', 'svd', 'sve', 'svf', 'svg', 'svh', 'svi',
  'm-a', 'm-b', 'm-c',
];

interface Props {
  era: string;
  className?: string;
}

export function EraLabel({ era, className }: Props) {
  return <span className={className}>{eraLabel(era)}</span>;
}
