import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import CategoryManagement from './CategoryManagement';

const client = axios.default ?? axios;

beforeEach(() => {
  jest.spyOn(client, 'get').mockImplementation(async (url) => ({
    data: url.endsWith('/categories')
      ? [{ category_id: 1, category_name: 'לבית' }, { category_id: 2, category_name: 'ספורט' }]
      : [{ product_id: 7, category_id: 1 }, { product_id: 8, category_id: 1 }],
  }));
});
afterEach(() => jest.restoreAllMocks());

test('שינוי שם נשלח לקטגוריה הנכונה, ושגיאה משאירה את העריכה פתוחה', async () => {
  const put = jest.spyOn(client, 'put')
    .mockRejectedValueOnce({ response: { data: { message: 'הקטגוריה כבר קיימת' } } })
    .mockResolvedValueOnce({});
  render(<CategoryManagement />);
  fireEvent.click((await screen.findAllByText('שינוי שם'))[1]);
  fireEvent.change(screen.getByLabelText('שם חדש לספורט'), { target: { value: 'כושר' } });
  fireEvent.click(screen.getByText('שמירה'));
  expect(await screen.findByText('הקטגוריה כבר קיימת')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText('שמירה')).toBeEnabled());
  fireEvent.click(screen.getByText('שמירה'));
  expect(await screen.findByText('השם עודכן')).toBeInTheDocument();
  expect(put.mock.calls[1][0]).toMatch(/\/categories\/2$/);
  expect(put.mock.calls[1][1]).toEqual({ category_name: 'כושר' });
});

test('מחיקה מזהירה כמה מוצרים מושפעים, וביטול לא מוחק', async () => {
  const remove = jest.spyOn(client, 'delete').mockResolvedValue({});
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<CategoryManagement />);
  const [button] = await screen.findAllByText('מחיקה');
  fireEvent.click(button);
  expect(confirm.mock.calls[0][0]).toMatch(/בלי קטגוריה: 2/);
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(await screen.findByText('הקטגוריה נמחקה')).toBeInTheDocument();
  expect(remove.mock.calls[0][1].data).toEqual({ expected_products: 2 });
});
