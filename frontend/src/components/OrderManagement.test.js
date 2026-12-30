import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

test('המסך מסנן, פותח פרטים ומנקה את הסינון', async () => {
  const client = axios.default ?? axios;
  jest.spyOn(client, 'get').mockImplementation(async (url) => ({
    data: url.endsWith('/items') ? [{ item_id: 1, product_name: 'כוס', quantity: 2, unit_price: '5.05' }] : orders,
  }));
  render(<OrderManagement />);
  fireEvent.change(await screen.findByLabelText('לקוח, טלפון או מספר הזמנה'), { target: { value: 'דנה' } });
  expect(screen.queryByText('יוסי כהן')).toBeNull();
  fireEvent.click(screen.getByText('פרטים'));
  expect(await screen.findByText(/כוס - 2 יחידות/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('ניקוי הסינון'));
  await waitFor(() => expect(screen.getByText('יוסי כהן')).toBeInTheDocument());
});
