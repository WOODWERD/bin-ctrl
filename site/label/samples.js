// Sample labels for the proofs and test sheets. Believable, not Drew's stock.
const m = (size, len, extra = {}) => ({ kind: 'screw', thread: { system: 'metric', size, pitch: null }, length: len ? { value: len, unit: 'mm' } : null, ...extra });
export const SAMPLES = [
  m('M3', '20', { head: 'socket', drive: 'hex', driveSize: '2.5', material: 'stainless-a2' }),
  m('M3', '8', { head: 'button', drive: 'hex', driveSize: '2', material: '12.9', finish: 'black-oxide' }),
  m('M4', '16', { head: 'flat', drive: 'torx', driveSize: '20', material: 'stainless-a2' }),
  m('M2.5', '6', { head: 'pan', drive: 'cross-ph', driveSize: '1', material: 'steel', finish: 'zinc' }),
  m('M6', '30', { kind: 'bolt', head: 'hex', material: '8.8', finish: 'zinc' }),
  m('M4', '6', { kind: 'set', type: 'cup', drive: 'hex', driveSize: '2', material: '12.9', finish: 'black-oxide' }),
  m('M3', null, { kind: 'nut', type: 'lock', material: 'stainless-a2' }),
  m('M3', null, { kind: 'washer', type: 'flat', material: 'stainless-a2' }),
  m('M3', '5.7', { kind: 'insert', type: 'heat-set', material: 'brass' }),
  m('M3', '10', { kind: 'standoff', type: 'mf', material: 'brass' }),
  { kind: 'screw', thread: { system: 'unified', size: '#8', tpi: 32 }, length: { value: '1/2', unit: 'in' }, head: 'pan', drive: 'cross-ph', driveSize: '2', material: 'steel', finish: 'zinc' },
  { kind: 'screw', thread: { system: 'unified', size: '1/4', tpi: 20 }, length: { value: '1-1/4', unit: 'in' }, head: 'socket', drive: 'hex', driveSize: '3/16', material: 'steel', finish: 'black-oxide' },
  m('M8', '20', { thread: { system: 'metric', size: 'M8', pitch: '1' }, head: 'socket', drive: 'hex', driveSize: '6', material: '12.9', finish: 'black-oxide' })
];
