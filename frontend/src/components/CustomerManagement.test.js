import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import CustomerManagement, { filterCustomers } from './CustomerManagement';

const customers = [
  { customer_id: 1, first_name: 'רון', last_name: 'כהן', phone: '050-1234567', email: 'Ron@example.com', identity_number: '111', is_manager: 0 },
  { customer_id: 2, first_name: 'דנה', last_name: 'לוי', phone: null, email: null, identity_number: '222', is_manager: 1 },
];
const ids = (filters) => filterCustomers(customers, { search: '', onlyManagers: false, ...filters }).map((customer) => customer.customer_id);
const show = (query = '', props = {}) =>
  render(<MemoryRouter initialEntries={[`/adminPanel/customers${query}`]}><CustomerManagement {...props} /></MemoryRouter>);

beforeEach(() => jest.spyOn(axios, 'get').mockResolvedValue({ data: customers }));
afterEach(() => jest.restoreAllMocks());

test('חיפוש לפי שם, מייל, טלפון ותעודת זהות', () => {
  expect(ids()).toEqual([2, 1]); // לפי א-ב
  expect(ids({ search: ' רון  כהן ' })).toEqual([1]);
  expect(ids({ search: 'ron@' })).toEqual([1]);
  expect(ids({ search: '0501234' })).toEqual([1]);
  expect(ids({ search: '222' })).toEqual([2]);
  expect(ids({ search: '-' })).toEqual([]);
  expect(ids({ onlyManagers: true })).toEqual([2]);
});

test('עריכה נשמרת עם כל השדות, ושגיאת שרת לא מוחקת את מה שהוקלד', async () => {
  const put = jest.spyOn(axios, 'put')
    .mockRejectedValueOnce({ response: { data: { message: 'המייל או תעודת הזהות כבר רשומים' } } })
    .mockResolvedValue({ data: {} });
  show();
  fireEvent.click(await screen.findByRole('button', { name: /רון כהן/ }));
  const panel = await screen.findByRole('dialog', { name: 'רון כהן' });
  expect(within(panel).queryByText('מינוי למנהל החנות')).toBeNull(); // רק למנהל הראשי
  fireEvent.change(within(panel).getByLabelText('טלפון'), { target: { value: '052-0000000' } });
  fireEvent.click(within(panel).getByText('שמירה'));
  expect(await within(panel).findByText('המייל או תעודת הזהות כבר רשומים')).toBeInTheDocument();
  expect(within(panel).getByLabelText('טלפון')).toHaveValue('052-0000000');
  fireEvent.click(within(panel).getByText('שמירה'));
  expect(await screen.findByText('פרטי הלקוח נשמרו')).toBeInTheDocument();
  expect(put.mock.calls[1][1]).toEqual({
    first_name: 'רון', last_name: 'כהן', phone: '052-0000000', email: 'Ron@example.com', identity_number: '111', address: '', shipping_address: '',
  });
});

test('לקוח חדש: שדות חובה, ואזהרה לפני יציאה בלי שמירה', async () => {
  const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: {} });
  show('?customer=new');
  const panel = await screen.findByRole('dialog', { name: 'לקוח חדש' });
  fireEvent.change(within(panel).getByLabelText('שם פרטי'), { target: { value: 'נועה' } });
  fireEvent.click(within(panel).getByText('הוספת הלקוח'));
  expect(await within(panel).findByText('חסר שם משפחה')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(within(panel).getByLabelText('סגירה'));
  fireEvent.click(await screen.findByText('יציאה בלי שמירה'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 4000 });
});

test('מינוי מנהל רק אחרי אישור, והחלון נשאר פתוח', async () => {
  const put = jest.spyOn(axios, 'put').mockResolvedValue({ data: { message: 'הלקוח מונה למנהל' } });
  show('?customer=1', { isMainAdmin: true });
  fireEvent.click(await screen.findByText('מינוי למנהל החנות'));
  const question = await screen.findByRole('dialog', { name: 'למנות את רון כהן למנהל החנות?' });
  expect(put).not.toHaveBeenCalled();
  fireEvent.click(within(question).getByText('מינוי למנהל'));
  expect(await screen.findByText('הלקוח מונה למנהל')).toBeInTheDocument();
  expect(put.mock.calls[0][1]).toEqual({ is_manager: true });
  expect(screen.getByLabelText('שם פרטי')).toBeInTheDocument();
});
