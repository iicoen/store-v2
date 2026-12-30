import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import OrderManagement, { filterOrders, sumOrders, toDateInput } from './OrderManagement';

// שעות מקומיות, כולל רגע לפני חצות ורגע אחרי
const at = (...parts) => new Date(...parts).toISOString();
const orders = [
  { invoice_id: 12, created_at: at(2026, 11, 30, 0, 5), total_amount: '10.10', payment_status: 'Pending', first_name: 'דנה', last_name: 'לוי', email: 'Dana@example.com', phone: '050-1234567' },
  { invoice_id: 11, created_at: at(2026, 11, 29, 23, 55), total_amount: '20.20', payment_status: 'Paid', first_name: 'יוסי', last_name: 'כהן', email: null, phone: null },
  { invoice_id: 5, created_at: at(2026, 10, 1, 12), total_amount: '99.00', payment_status: 'Canceled', first_name: null, last_name: null, email: null, phone: '03-1112222' },
];
const ids = (filters) =>
  filterOrders(orders, { search: '', status: '', from: '', to: '', ...filters }).map((order) => order.invoice_id);

afterEach(() => jest.restoreAllMocks());

test('חיפוש לפי לקוח, טלפון ומספר הזמנה', () => {
  expect(ids()).toEqual([12, 11, 5]);
  expect(ids({ search: ' דנה  לוי ' })).toEqual([12]);
  expect(ids({ search: 'dana@' })).toEqual([12]);
  expect(ids({ search: '0501234' })).toEqual([12]);
  expect(ids({ search: '050-123' })).toEqual([12]);
  expect(ids({ search: '#11' })).toEqual([11]); // לא את הטלפון שמכיל 11
  expect(ids({ search: 'אין כזה' })).toEqual([]);
});

test('סינון לפי סטטוס ותאריך, כולל שני הקצוות', () => {
  expect(ids({ status: 'Paid' })).toEqual([11]);
  expect(ids({ from: '2026-12-30' })).toEqual([12]);
  expect(ids({ to: '2026-12-29' })).toEqual([11, 5]);
  expect(ids({ from: '2026-12-29', to: '2026-12-30' })).toEqual([12, 11]);
  expect(ids({ from: '2026-12-29', status: 'Canceled' })).toEqual([]);
  expect(toDateInput(new Date(2026, 0, 5))).toBe('2026-01-05');
});

test('הסכום לא כולל הזמנות שבוטלו', () => {
  expect(sumOrders(orders)).toBe(30.3);
});

const setup = (path = '/adminPanel/orders') => {
  let data = orders;
  jest.spyOn(axios, 'get').mockImplementation(async (url) => ({
    data: url.endsWith('/items') ? [{ item_id: 1, product_name: 'כוס', quantity: 2, unit_price: '5.05' }] : data,
  }));
  const put = jest.spyOn(axios, 'put').mockImplementation(async (url, { status }) => {
    data = data.map((order) => (url.includes(`/${order.invoice_id}/`) ? { ...order, payment_status: status } : order));
    return { data: {} };
  });
  render(<MemoryRouter initialEntries={[path]}><OrderManagement /></MemoryRouter>);
  return put;
};

test('המסך מסנן, פותח פרטים ומנקה את הסינון', async () => {
  setup();
  fireEvent.change(await screen.findByLabelText('לקוח, טלפון או מספר הזמנה'), { target: { value: 'דנה' } });
  expect(screen.queryByText('יוסי כהן')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /דנה לוי/ }));
  const panel = await screen.findByRole('dialog', { name: 'הזמנה 12' });
  expect(await within(panel).findByText('כוס')).toBeInTheDocument();
  expect(within(panel).getByRole('link', { name: '050-1234567' })).toHaveAttribute('href', 'tel:0501234567');
  fireEvent.click(within(panel).getByRole('button', { name: 'סגירה' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByText('ניקוי הסינון'));
  expect(await screen.findByText('יוסי כהן')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'בוטלו 1' }));
  expect(screen.getByText('לקוח שנמחק')).toBeInTheDocument();
  expect(screen.queryByText('יוסי כהן')).toBeNull();
});

test('הזמנה מהכתובת: תשלום בלחיצה, וביטול רק אחרי אישור', async () => {
  const put = setup('/adminPanel/orders?order=12');
  fireEvent.click(await screen.findByRole('button', { name: 'סימון כשולמה' }));
  expect(await screen.findByText('הזמנה 12 סומנה כשולמה')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'ביטול ההזמנה' })).toBeEnabled());

  expect(screen.getByRole('button', { name: 'החזרה להמתנה לתשלום' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'ביטול ההזמנה' }));
  const question = await screen.findByRole('dialog', { name: 'לבטל את הזמנה 12?' });
  expect(put).toHaveBeenCalledTimes(1);
  fireEvent.click(within(question).getByRole('button', { name: 'ביטול ההזמנה' }));
  expect(await screen.findByText(/הזמנה 12 בוטלה/)).toBeInTheDocument();
  expect(put.mock.calls.map(([, body]) => body.status)).toEqual(['Paid', 'Canceled']);
  // גם חלון השאלה נסגר, עם אנימציה, ולכן מחכים מעט יותר
  await waitFor(() => expect(screen.queryByRole('button', { name: 'ביטול ההזמנה' })).toBeNull(), { timeout: 4000 });
});
