import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import CategoryManagement from './CategoryManagement';

beforeEach(() => {
  jest.spyOn(axios, 'get').mockImplementation(async (url) => ({
    data: url.endsWith('/categories')
      ? [{ category_id: 1, category_name: 'לבית' }, { category_id: 2, category_name: 'ספורט' }]
      : [{ product_id: 7, product_name: 'כוס', category_id: 1 }, { product_id: 8, product_name: 'צלחת', category_id: 1 }, { product_id: 9, product_name: 'חבל', category_id: null }],
  }));
});
afterEach(() => jest.restoreAllMocks());
const show = () => render(<MemoryRouter initialEntries={['/adminPanel/categories']}><CategoryManagement /></MemoryRouter>);

test('שינוי שם נשלח לקטגוריה הנכונה, ושגיאה משאירה את העריכה פתוחה', async () => {
  const put = jest.spyOn(axios, 'put')
    .mockRejectedValueOnce({ response: { data: { message: 'הקטגוריה כבר קיימת' } } })
    .mockResolvedValueOnce({});
  show();
  fireEvent.click(await screen.findByRole('button', { name: /ספורט/ }));
  fireEvent.change(await screen.findByLabelText('שם הקטגוריה'), { target: { value: 'כושר' } });
  fireEvent.click(screen.getByText('שמירה'));
  expect(await screen.findByText('הקטגוריה כבר קיימת')).toBeInTheDocument();
  expect(screen.getByLabelText('שם הקטגוריה')).toHaveValue('כושר');
  await waitFor(() => expect(screen.getByText('שמירה')).toBeEnabled());
  fireEvent.click(screen.getByText('שמירה'));
  expect(await screen.findByText('השם עודכן')).toBeInTheDocument();
  expect(put.mock.calls[1][0]).toMatch(/\/categories\/2$/);
  expect(put.mock.calls[1][1]).toEqual({ category_name: 'כושר' });
});

test('מחיקה מזהירה כמה מוצרים מושפעים, וחזרה לא מוחקת', async () => {
  const remove = jest.spyOn(axios, 'delete').mockResolvedValue({});
  show();
  expect(await screen.findByText('בלי קטגוריה: מוצר אחד')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /לבית/ }));
  expect(await screen.findByRole('link', { name: 'כוס' })).toHaveAttribute('href', '/adminPanel/products?product=7');
  fireEvent.click(screen.getByText('מחיקת הקטגוריה'));
  let question = await screen.findByRole('dialog', { name: 'למחוק את הקטגוריה "לבית"?' });
  expect(within(question).getByText(/2 מוצרים יישארו בלי קטגוריה/)).toBeInTheDocument();
  fireEvent.click(within(question).getByText('חזרה'));
  await waitFor(() => expect(screen.getAllByText('מחיקת הקטגוריה')).toHaveLength(1), { timeout: 4000 });
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('מחיקת הקטגוריה'));
  question = await screen.findByRole('dialog', { name: 'למחוק את הקטגוריה "לבית"?' });
  fireEvent.click(within(question).getByText('מחיקת הקטגוריה'));
  expect(await screen.findByText('הקטגוריה נמחקה')).toBeInTheDocument();
  expect(remove.mock.calls[0][1].data).toEqual({ expected_products: 2 });
});
