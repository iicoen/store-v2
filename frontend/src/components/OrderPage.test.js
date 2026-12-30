import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OrderPage from './OrderPage';
import storeStorage from '../storeStorage';

let checkoutReply;

beforeEach(() => {
  storeStorage.setItem('token', `x.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 }))}.x`);
  global.fetch = jest.fn(async (url) => ({
    ok: true,
    json: async () => {
      if (url.endsWith('/api/cart')) return { cartItems: [{ product_id: 1, product_name: 'כוס', price: '9.90', quantity: 2 }] };
      if (url.endsWith('/api/validatePayment')) return { success: false, message: 'מספר הכרטיס לא תקין' };
      return checkoutReply;
    },
  }));
  render(<MemoryRouter><OrderPage /></MemoryRouter>);
});

const checkoutCalls = () => global.fetch.mock.calls.filter(([url]) => url.endsWith('/api/checkout'));

test('שגיאה מוצגת בדף, ואחרי הצלחה מופיע אישור במקום הטופס', async () => {
  expect(await screen.findByText(/כוס/)).toBeInTheDocument();
  checkoutReply = { success: false, message: 'המלאי השתנה' };
  fireEvent.click(screen.getByRole('button', { name: 'אישור ההזמנה' }));
  expect(await screen.findByText('המלאי השתנה')).toBeInTheDocument();

  checkoutReply = { success: true, message: 'ההזמנה נשמרה' };
  fireEvent.click(await screen.findByRole('button', { name: 'אישור ההזמנה' }));
  expect(await screen.findByText('ההזמנה נשמרה')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'אישור ההזמנה' })).toBeNull();
  expect(checkoutCalls()).toHaveLength(2);
});

test('כרטיס לא תקין עוצר את ההזמנה', async () => {
  await screen.findByText(/כוס/);
  fireEvent.click(screen.getByLabelText(/כרטיס אשראי \(הדגמה\)/));
  fireEvent.change(screen.getByLabelText('מספר כרטיס אשראי'), { target: { value: '1' } });
  fireEvent.submit(screen.getByRole('button', { name: 'אישור ההזמנה' }).closest('form'));
  expect(await screen.findByText('מספר הכרטיס לא תקין')).toBeInTheDocument();
  expect(checkoutCalls()).toHaveLength(0);
});
