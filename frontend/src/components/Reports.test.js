import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import Reports from './Reports';

afterEach(() => jest.restoreAllMocks());
const show = () => render(<MemoryRouter><Reports /></MemoryRouter>);

test('סכומים, אורך הפסים וקישור למוצר, גם כשהמסד מחזיר מספרים כטקסט', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: {
    summary: { orders_count: 3, paid_total: '99.90', pending_total: '426.00', canceled_count: 1 },
    topProducts: [
      { product_id: 1, product_name: 'כוס', units_sold: '10', sales_total: '90.00' },
      { product_id: 2, product_name: 'צלחת', units_sold: '1', sales_total: '30.00' },
    ],
    lowStock: [{ product_id: 5, product_name: 'חבל', quantity_in_stock: 0, recommended_quantity: 10 }],
  } });
  const { container } = show();
  expect(await screen.findByText('₪99.90')).toBeInTheDocument();
  expect(screen.getByText('10 יחידות, ₪90')).toBeInTheDocument();
  expect([...container.querySelectorAll('.bar')].map((bar) => bar.style.width)).toEqual(['100%', '10%']);
  expect(screen.getByRole('link', { name: 'חבל' })).toHaveAttribute('href', '/adminPanel/products?product=5');
  expect(screen.getByText('אזל')).toBeInTheDocument();
});

test('חנות בלי מכירות, ושגיאה עם ניסיון נוסף', async () => {
  jest.spyOn(axios, 'get').mockRejectedValueOnce(new Error('network')).mockResolvedValue({ data: {
    summary: { orders_count: 0, paid_total: 0, pending_total: 0, canceled_count: 0 }, topProducts: [], lowStock: [],
  } });
  show();
  fireEvent.click(await screen.findByText('ניסיון נוסף'));
  expect(await screen.findByText(/עדיין אין מכירות/)).toBeInTheDocument();
  expect(screen.getByText('לכל המוצרים יש מספיק מלאי.')).toBeInTheDocument();
});
