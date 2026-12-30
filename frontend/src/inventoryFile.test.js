import { TextDecoder } from 'util';
import { decodeCsv, parseCsv, readInventoryFile, rowsFromSheet } from './inventoryFile';

beforeAll(() => { global.TextDecoder = TextDecoder; });

test('CSV: מירכאות, מפרידים ושורות ריקות', () => {
  expect(parseCsv('a,b\r\n"x, ""y""",2\r\n')).toEqual([['a', 'b'], ['x, "y"', '2']]);
  expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  expect(parseCsv('a,b\n"שורה\nשנייה",2')[1]).toEqual(['שורה\nשנייה', '2']);
});

test('CSV בעברית נקרא גם בקידוד הישן של Excel', () => {
  expect(decodeCsv(new Uint8Array([0xf9, 0xec, 0xe5, 0xed]).buffer)).toBe('שלום');
  expect(decodeCsv(new Uint8Array(Buffer.from('\uFEFFשלום', 'utf8')).buffer)).toBe('שלום');
});

test('שורות: כותרות, מספר שורה ותאים ריקים', () => {
  const rows = rowsFromSheet([
    ['ספק לדוגמה', null],
    ['שם מוצר', 'הערות', 'כמות'],
    ['כוס', 'שביר', 0],
    [null, null, null],
    ['צלחת', null, ''],
  ]);
  expect(rows).toEqual([
    { row: 3, product_name: 'כוס', quantity: 0 },
    { row: 5, product_name: 'צלחת' },
  ]);
});

test('קובץ לא מתאים מקבל הודעה ברורה', async () => {
  expect(() => rowsFromSheet([['א', 'ב'], [1, 2]])).toThrow('שורת כותרות');
  expect(() => rowsFromSheet([['שם מוצר', 'כמות']])).toThrow('אין בקובץ שורות');
  await expect(readInventoryFile({ name: 'old.xls', size: 10 })).rejects.toThrow('xlsx או csv');
  await expect(readInventoryFile({ name: 'big.csv', size: 9e6 })).rejects.toThrow('גדול מדי');
});
