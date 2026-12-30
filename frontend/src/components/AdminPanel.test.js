import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';
import AdminPanel from './AdminPanel';
import storeStorage from '../storeStorage';
import { formatWhen } from '../format';

const order = (id, status, total = '100.00') => ({
  invoice_id: id, payment_status: status, total_amount: total, created_at: new Date().toISOString(), first_name: 'נועה', last_name: `לוי ${id}`,
});
let orders, lowStock, products, put, patch;

beforeEach(() => {
  window.scrollTo = () => Promise.resolve(); // כמו בדפדפן חדש
  storeStorage.setItem('adminToken', 't');
  orders = [order(1, 'Pending', '328.00'), order(2, 'Paid'), order(3, 'Canceled')];
  lowStock = [{ product_id: 7, product_name: 'שעון', quantity_in_stock: 0, recommended_quantity: 5 }];
  products = [{ product_id: 7 }];
  jest.spyOn(axios, 'get').mockImplementation(async (url) => {
    if (url.endsWith('/verify')) return { data: { admin: { isMainAdmin: true, twoStepLogin: false }, accessCode: '' } };
    if (url.endsWith('/orders')) return { data: orders };
    if (url.endsWith('/reports')) return { data: { lowStock, topProducts: [], summary: {} } };
    if (url.endsWith('/settings')) return { data: { accessCode: '', isLocked: false, demoNotice: true } };
    return { data: products };
  });
  put = jest.spyOn(axios, 'put').mockImplementation(async (url, { status }) => {
    if (status) orders = orders.map((item) => (url.includes(`/${item.invoice_id}/`) ? { ...item, payment_status: status } : item));
    return { data: {} };
  });
  patch = jest.spyOn(axios, 'patch');
});
afterEach(() => { jest.restoreAllMocks(); localStorage.clear(); });

const open = (path = '/adminPanel') => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/adminPanel/:section?" element={<AdminPanel />} /><Route path="*" element={<p>החנות</p>} /></Routes>
  </MemoryRouter>
);

test('דף הפתיחה: סימון הזמנה כשולמה וביטול הסימון', async () => {
  open();
  expect(await screen.findByRole('heading', { name: '2 דברים מחכים לך' })).toBeInTheDocument();
  expect(screen.getByText(/2 הזמנות, ₪428/)).toBeInTheDocument(); // בלי ההזמנה שבוטלה
  fireEvent.click(screen.getByRole('button', { name: 'סימון הזמנה 1 כשולמה' }));
  expect(await screen.findByRole('heading', { name: 'דבר אחד מחכה לך' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'ביטול' }));
  expect(await screen.findByRole('heading', { name: '2 דברים מחכים לך' })).toBeInTheDocument();
  expect(put.mock.calls.map(([, body]) => body.status)).toEqual(['Paid', 'Pending']);
});

test('דף הפתיחה: עדכון מלאי, ושגיאה שמשאירה את מה שהוקלד', async () => {
  patch.mockRejectedValueOnce({ response: { status: 409, data: { message: 'המלאי השתנה' } } });
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'עדכון מלאי של שעון' }));
  const field = screen.getByLabelText('כמה יחידות של שעון יש עכשיו');
  fireEvent.change(field, { target: { value: '12' } });
  fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
  expect(await screen.findByText('המלאי השתנה')).toBeInTheDocument();
  expect(field).toHaveValue(12);
  patch.mockImplementation(async () => { lowStock = []; return { data: {} }; });
  await waitFor(() => expect(screen.getByRole('button', { name: 'שמירה' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
  expect(await screen.findByText('המלאי של שעון עודכן ל-12')).toBeInTheDocument();
  expect(patch.mock.calls[1][1]).toEqual({ quantity_in_stock: '12', expected_quantity: 0 });
});

test('דף הפתיחה: חנות ריקה, והכול מטופל', async () => {
  orders = []; lowStock = []; products = [];
  const { unmount } = open();
  expect(await screen.findByRole('heading', { name: 'החנות מוכנה למוצרים' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'למסך המוצרים' })).toHaveAttribute('href', '/adminPanel/products');
  unmount();
  products = [{ product_id: 1 }];
  open();
  expect(await screen.findByRole('heading', { name: 'הכול מטופל' })).toBeInTheDocument();
});

test('התפריט פותח מסכים לפי כתובת, ויציאה חוזרת לחנות', async () => {
  open('/adminPanel/settings');
  expect(await screen.findByLabelText(/אימות דו-שלבי/)).not.toBeChecked();
  fireEvent.click(screen.getByLabelText(/אימות דו-שלבי/));
  await waitFor(() => expect(screen.getByLabelText(/אימות דו-שלבי/)).toBeChecked());
  const [side] = screen.getAllByRole('navigation', { name: 'ניהול החנות' });
  expect(within(side).getByRole('link', { name: 'הגדרות' })).toHaveAttribute('aria-current', 'page');
  fireEvent.click(within(side).getByRole('link', { name: 'היום' }));
  expect(await screen.findByRole('heading', { name: '2 דברים מחכים לך' })).toBeInTheDocument();
  fireEvent.click(within(side).getByRole('button', { name: 'חזרה לחנות' }));
  expect(await screen.findByText('החנות')).toBeInTheDocument();
  expect(storeStorage.getItem('adminToken')).toBeNull();
});

test('זמן יחסי', () => {
  const now = new Date(2026, 11, 30, 10, 0);
  expect(formatWhen(new Date(2026, 11, 30, 9, 12), now)).toBe('היום, 09:12');
  expect(formatWhen(new Date(2026, 11, 29, 23, 59), now)).toBe('אתמול, 23:59');
  expect(formatWhen(new Date(2026, 11, 25, 23, 0), now)).toBe('לפני 5 ימים');
  expect(formatWhen(new Date(2026, 11, 1), now)).toBe('1.12.2026');
});
