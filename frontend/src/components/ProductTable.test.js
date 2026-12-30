import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProductTable, { filterAndSort } from './ProductTable';

const categories = [{ category_id: 1, category_name: 'לבית' }];
const products = [
  { product_id: 1, product_name: 'כוס', category_id: 1, price: '9.00', quantity_in_stock: 3, recommended_quantity: 10 },
  { product_id: 2, product_name: 'אגרטל', category_id: null, price: '100.00', quantity_in_stock: 20, recommended_quantity: 10 },
  { product_id: 3, product_name: 'כוס גדולה', category_id: 1, price: '25.00', quantity_in_stock: 12, recommended_quantity: 10 },
];
const names = (options) =>
  filterAndSort(products, { search: '', onlyLowStock: false, sortKey: 'product_name', isDescending: false, ...options })
    .map((product) => product.product_name);
const show = (props) =>
  render(<ProductTable products={products} categories={categories} onEdit={() => {}} onQuickSave={async () => {}} {...props} />);

test('חיפוש, מלאי נמוך ומיון', () => {
  expect(names()).toEqual(['אגרטל', 'כוס', 'כוס גדולה']);
  expect(names({ search: ' כוס ' })).toEqual(['כוס', 'כוס גדולה']);
  expect(names({ onlyLowStock: true })).toEqual(['כוס']);
  expect(names({ sortKey: 'price' })).toEqual(['כוס', 'כוס גדולה', 'אגרטל']); // מספר ולא טקסט
  expect(names({ sortKey: 'quantity_in_stock', isDescending: true })).toEqual(['אגרטל', 'כוס גדולה', 'כוס']);
});

test('עריכה מהירה נשמרת פעם אחת, ונשלחת עם המלאי שהוצג', async () => {
  const onQuickSave = jest.fn().mockResolvedValue();
  show({ onQuickSave });
  fireEvent.click(screen.getByLabelText('עריכת מלאי של כוס'));
  const input = screen.getByLabelText('מלאי של כוס');
  fireEvent.change(input, { target: { value: '8' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.blur(input);
  await waitFor(() => expect(screen.queryByLabelText('מלאי של כוס')).toBeNull());
  expect(onQuickSave).toHaveBeenCalledTimes(1);
  expect(onQuickSave.mock.calls[0][1]).toEqual({ quantity_in_stock: '8', expected_quantity: 3 });
});

test('Escape מבטל, ערך זהה לא נשמר, ושגיאה מוצגת ליד השדה', async () => {
  const onQuickSave = jest.fn().mockRejectedValue(new Error('המחיר אינו תקין'));
  show({ onQuickSave });
  const open = () => {
    fireEvent.click(screen.getByLabelText('עריכת מחיר של כוס'));
    return screen.getByLabelText('מחיר של כוס');
  };
  let input = open();
  fireEvent.change(input, { target: { value: '50' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  input = open();
  fireEvent.blur(input);
  expect(onQuickSave).not.toHaveBeenCalled();

  input = open();
  fireEvent.change(input, { target: { value: '-1' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(await screen.findByText('המחיר אינו תקין')).toBeInTheDocument();
  fireEvent.blur(input);
  expect(screen.queryByLabelText('מחיר של כוס')).toBeNull();
  expect(onQuickSave).toHaveBeenCalledTimes(1);
});
