import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Online from './Online';
import storeStorage from '../storeStorage';

const products = [
  { product_id: 1, product_name: 'כוס', category_id: 1, price: '9.90', quantity_in_stock: 3 },
  { product_id: 2, product_name: 'כדור', category_id: 2, price: '20.00', quantity_in_stock: 50 },
  { product_id: 3, product_name: 'שטיח', category_id: 1, price: '80.00', quantity_in_stock: 0 },
];
let cart;
let requests;

// שרת מדומה ששומר סל, עם השהיה כמו ברשת אמיתית
const reply = (data, ok = true) => new Promise((resolve) => setTimeout(() => {
  const response = new Response();
  resolve(Object.assign(response, { ok, json: async () => data }));
}, 10));
const server = (url, { method = 'GET', body } = {}) => {
  const data = body && JSON.parse(body);
  if (url.endsWith('/verify-token')) return reply({ valid: true, userName: 'דנה', canManage: false });
  if (url.endsWith('/api/products')) return reply(products);
  if (url.endsWith('/api/categories')) return reply([{ category_id: 1, category_name: 'לבית' }, { category_id: 2, category_name: 'ספורט' }]);
  if (method === 'GET') return reply({ cartItems: cart.map((item) => ({ ...item })) });
  requests.push([method, url.replace(/.*\/stores\/[^/]*/, ''), data]);
  if (method === 'PUT' && data.quantity > 3) return reply({ code: 'INSUFFICIENT_STOCK', available: 3 }, false);
  if (method === 'PUT') cart[0].quantity = data.quantity;
  if (method === 'DELETE') cart = [];
  return reply({ valid: true });
};

beforeEach(() => {
  global.Response = class {};
  cart = [{ product_id: 1, product_name: 'כוס', price: '9.90', quantity: 1 }];
  requests = [];
  storeStorage.setItem('token', `x.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 }))}.x`);
  global.fetch = jest.fn(server);
  render(<MemoryRouter><Online /></MemoryRouter>);
});

test('חיפוש, קטגוריה, מחירים ומוצר שאזל', async () => {
  expect(await screen.findByText('שטיח')).toBeInTheDocument();
  expect(screen.getByText('₪80')).toBeInTheDocument();
  expect(screen.getByText('נשארו 3')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'אזל מהמלאי' })).toBeDisabled();
  fireEvent.click(await screen.findByRole('button', { name: 'ספורט' }));
  expect(screen.queryByText('שטיח')).toBeNull();
  fireEvent.change(screen.getByLabelText('חיפוש מוצר'), { target: { value: 'כוס' } });
  expect(screen.getByText('לא נמצאו מוצרים.')).toBeInTheDocument();
});

test('שתי לחיצות מהירות על פלוס מוסיפות שתי יחידות', async () => {
  const more = await screen.findByLabelText('עוד כוס');
  fireEvent.click(more);
  fireEvent.click(more);
  await waitFor(() => expect(requests).toHaveLength(2));
  await waitFor(() => expect(cart[0].quantity).toBe(3));
  expect(screen.getByLabelText('כמות של כוס')).toHaveValue('3');

  // מעבר למלאי: הודעה, והסל חוזר לכמות שבשרת
  fireEvent.click(more);
  expect(await screen.findByText('במלאי יש 3 יחידות בלבד.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByLabelText('כמות של כוס')).toHaveValue('3'));
});

test('מינוס בכמות 1 מסיר את המוצר, והוספה שולחת יחידה אחת', async () => {
  fireEvent.click(await screen.findByLabelText('פחות כוס'));
  expect(await screen.findByText('הסל ריק. אפשר להוסיף מוצרים מהרשימה.')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('הוספת כדור לסל'));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests).toEqual([
    ['DELETE', '/api/removeCartItem?productId=1', undefined],
    ['POST', '/updateCart', { product_id: 2, quantity: 1 }],
  ]);
});
