import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import ProductManagement from './ProductManagement';
import { findErrors } from './ProductForm';
import { filterAndSort } from './ProductRows';

const categories = [{ category_id: 1, category_name: 'לבית' }];
const products = [
  { product_id: 1, product_name: 'כוס', category_id: 1, price: '9.00', quantity_in_stock: 3, recommended_quantity: 10 },
  { product_id: 2, product_name: 'אגרטל', category_id: null, price: '100.00', quantity_in_stock: 20, recommended_quantity: 10 },
  { product_id: 3, product_name: 'כוס גדולה', category_id: 1, price: '25.00', quantity_in_stock: 12, recommended_quantity: 10 },
];
const names = (options) => filterAndSort(products, options).map((product) => product.product_name);
const fail = (status, message) => Object.assign(new Error(message), { response: { status, data: { message } } });

let data;
beforeEach(() => {
  data = products;
  jest.spyOn(axios, 'get').mockImplementation(async (url) => ({ data: url.endsWith('/categories') ? categories : data }));
});
afterEach(() => jest.restoreAllMocks());

const show = (query = '') => render(<MemoryRouter initialEntries={[`/adminPanel/products${query}`]}><ProductManagement /></MemoryRouter>);
const type = (input, value) => fireEvent.change(input, { target: { value } });

test('חיפוש, קטגוריה, מלאי נמוך ומיון', () => {
  expect(names({})).toEqual(['אגרטל', 'כוס', 'כוס גדולה']);
  expect(names({ search: ' כוס ' })).toEqual(['כוס', 'כוס גדולה']);
  expect(names({ category: '1' })).toEqual(['כוס', 'כוס גדולה']);
  expect(names({ category: 'none' })).toEqual(['אגרטל']);
  expect(names({ onlyLowStock: true })).toEqual(['כוס']);
  expect(names({ sort: 'cheap' })).toEqual(['כוס', 'כוס גדולה', 'אגרטל']); // מספר ולא טקסט
  expect(names({ sort: 'stock' })).toEqual(['כוס', 'כוס גדולה', 'אגרטל']);
});

test('בדיקת השדות', () => {
  const draft = { product_name: 'כוס', price: '9.5', quantity_in_stock: '', recommended_quantity: '10', image_url: '' };
  expect(findErrors(draft)).toEqual({});
  expect(Object.keys(findErrors({ ...draft, product_name: ' ', price: '', quantity_in_stock: '-1', recommended_quantity: '1.5', image_url: 'a.jpg' })))
    .toEqual(['product_name', 'price', 'quantity_in_stock', 'recommended_quantity', 'image_url']);
});

test('עריכה מהירה נשמרת פעם אחת, ונשלחת עם המלאי שהוצג', async () => {
  const patch = jest.spyOn(axios, 'patch').mockResolvedValue({ data: {} });
  show();
  fireEvent.click(await screen.findByLabelText('מלאי של כוס: 3 במלאי, לעריכה'));
  const input = screen.getByLabelText('מלאי של כוס');
  type(input, '8');
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.blur(input);
  await waitFor(() => expect(screen.queryByLabelText('מלאי של כוס')).toBeNull());
  expect(patch).toHaveBeenCalledTimes(1);
  expect(patch.mock.calls[0][1]).toEqual({ quantity_in_stock: '8', expected_quantity: 3 });
});

test('Escape מבטל, ערך זהה לא נשמר, ושגיאה מוצגת ליד השדה', async () => {
  const patch = jest.spyOn(axios, 'patch').mockRejectedValue(fail(400, 'המחיר אינו תקין'));
  show();
  await screen.findByText('כוס');
  const open = () => {
    fireEvent.click(screen.getByLabelText(/^מחיר של כוס:/));
    return screen.getByLabelText('מחיר של כוס');
  };
  let input = open();
  type(input, '50');
  fireEvent.keyDown(input, { key: 'Escape' });
  input = open();
  fireEvent.blur(input);
  expect(patch).not.toHaveBeenCalled();

  input = open();
  type(input, '-1');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(await screen.findByText('המחיר אינו תקין')).toBeInTheDocument();
  fireEvent.blur(input);
  expect(screen.queryByLabelText('מחיר של כוס')).toBeNull();
  expect(patch).toHaveBeenCalledTimes(1);
});

test('מלאי שהשתנה בזמן העריכה: מה שהוקלד נשאר, והשמירה הבאה נשלחת עם המלאי החדש', async () => {
  const put = jest.spyOn(axios, 'put').mockImplementationOnce(async () => {
    data = products.map((product) => (product.product_id === 1 ? { ...product, quantity_in_stock: 2 } : product));
    throw fail(409, 'המלאי השתנה בינתיים ל-2');
  }).mockResolvedValue({ data: {} });
  show('?product=1');
  const panel = await screen.findByRole('dialog', { name: 'עריכת מוצר' });
  type(within(panel).getByLabelText('כמות במלאי'), '30');
  fireEvent.click(within(panel).getByText('שמירה'));
  expect(await within(panel).findByText('המלאי השתנה בינתיים ל-2')).toBeInTheDocument();
  expect(within(panel).getByLabelText('כמות במלאי')).toHaveValue(30);
  await waitFor(() => expect(within(panel).getByText('שמירה')).toBeEnabled());
  fireEvent.click(within(panel).getByText('שמירה'));
  expect(await screen.findByText('המוצר נשמר')).toBeInTheDocument();
  expect(put.mock.calls.map(([, body]) => [body.quantity_in_stock, body.expected_quantity])).toEqual([['30', 3], ['30', 2]]);
});

test('מוצר חדש: שגיאות ליד השדות, ואזהרה לפני יציאה בלי שמירה', async () => {
  const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: {} });
  show();
  fireEvent.click(await screen.findByText('הוספת מוצר'));
  const panel = await screen.findByRole('dialog', { name: 'מוצר חדש' });
  type(within(panel).getByLabelText('שם המוצר'), 'צלחת');
  fireEvent.click(within(panel).getByText('הוספת המוצר'));
  expect(await within(panel).findByText('צריך מחיר, 0 או יותר')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();

  fireEvent.click(within(panel).getByLabelText('סגירה'));
  fireEvent.click(await screen.findByText('המשך עריכה'));
  type(within(panel).getByLabelText(/^מחיר/), '12');
  fireEvent.click(within(panel).getByText('הוספת המוצר'));
  expect(await screen.findByText('המוצר "צלחת" נוסף')).toBeInTheDocument();
  expect(post.mock.calls[0][1]).toMatchObject({ product_name: 'צלחת', price: '12', category_id: null });
});

test('מחיקה רק אחרי אישור, ושגיאה נשארת בחלון', async () => {
  const remove = jest.spyOn(axios, 'delete').mockRejectedValue(fail(400, 'אי אפשר למחוק מוצר שכבר נמכר'));
  show('?product=1');
  fireEvent.click(await screen.findByText('מחיקת המוצר'));
  const question = await screen.findByRole('dialog', { name: 'למחוק את "כוס"?' });
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(within(question).getByText('מחיקת המוצר'));
  expect(await screen.findByText('אי אפשר למחוק מוצר שכבר נמכר')).toBeInTheDocument();
});
