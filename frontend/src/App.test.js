import { fireEvent, render, screen, waitFor } from '@testing-library/react';

// שם החנות נקרא מהכתובת בזמן הטעינה, ולכן קובעים אותה לפני שטוענים את האתר
window.history.pushState({}, '', '/shop-a');
const network = jest.fn();
window.fetch = network; // לפני טעינת האתר, שעוטף את fetch כדי לצרף את קוד החנות
const axios = require('axios');
const App = require('./App').default;
const { default: apiUrl } = require('./config');
const { default: storeStorage } = require('./storeStorage');

afterEach(() => jest.restoreAllMocks());

test('דף הבית מציג כותרת וכפתור התחלת קנייה', async () => {
  const get = jest.spyOn(axios.default ?? axios, 'get').mockResolvedValue({ data: { slug: 'shop-a', store_name: 'חנות הבדיקה' } });
  render(<App />);
  expect(await screen.findByText('ברוכים הבאים לחנות הבדיקה')).toBeInTheDocument();
  expect(document.title).toBe('חנות הבדיקה');
  expect(screen.getByRole('link', { name: 'התחילו לקנות' })).toHaveAttribute('href', '/shop-a/login');
  expect(get).toHaveBeenCalledWith(apiUrl);
  expect(apiUrl).toMatch(/\/stores\/shop-a$/);
});

test('חנות שלא קיימת מציגה הודעה', async () => {
  jest.spyOn(axios.default ?? axios, 'get').mockRejectedValue({ response: { status: 404 } });
  render(<App />);
  expect(await screen.findByText('החנות לא נמצאה')).toBeInTheDocument();
});

test('כתובת הרשמה פותחת את הטופס, וכתובת לא מוכרת לא מציגה דף לבן', async () => {
  jest.spyOn(axios.default ?? axios, 'get').mockResolvedValue({ data: { slug: 'shop-a', store_name: 'חנות הבדיקה' } });
  window.history.pushState({}, '', '/shop-a/register');
  const { unmount } = render(<App />);
  expect(await screen.findByRole('heading', { name: 'הרשמה' })).toBeInTheDocument();
  unmount();
  window.history.pushState({}, '', '/shop-a/no-such-page');
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'הדף לא נמצא' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'לדף הבית' })).toHaveAttribute('href', '/shop-a');
});

test('חנות סגורה: מסך קוד, קוד שגוי, קוד נכון, וקוד שהוחלף', async () => {
  const CODE = 'Friends-2026';
  let rightCode = CODE;
  jest.spyOn(axios.default ?? axios, 'get').mockResolvedValue({
    data: { slug: 'shop-a', store_name: 'חנות הבדיקה', demo_notice: true, is_locked: true },
  });
  network.mockImplementation(async (url, { headers }) => ({ status: headers['X-Store-Code'] === rightCode ? 200 : 423 }));
  window.history.pushState({}, '', '/shop-a');
  const { unmount } = render(<App />);
  const field = await screen.findByLabelText('קוד כניסה');
  expect(screen.getByText('אתר הדגמה.')).toBeInTheDocument();
  expect(screen.queryByText('ברוכים הבאים לחנות הבדיקה')).not.toBeInTheDocument();
  expect(network).not.toHaveBeenCalled(); // בלי קוד אין מה לבדוק

  const submit = (code) => {
    fireEvent.change(field, { target: { value: code } });
    fireEvent.click(screen.getByRole('button', { name: 'כניסה לחנות' }));
  };
  submit('wrong-code');
  expect(await screen.findByText(/הקוד שגוי/)).toBeInTheDocument();
  expect(storeStorage.getItem('accessCode')).toBeNull();
  submit('קוד בעברית');
  await waitFor(() => expect(screen.getByRole('button', { name: 'כניסה לחנות' })).toBeEnabled());
  expect(network).toHaveBeenCalledTimes(1);
  submit(CODE);
  expect(await screen.findByText('ברוכים הבאים לחנות הבדיקה')).toBeInTheDocument();
  unmount();

  rightCode = 'New-Code-1';
  render(<App />);
  expect(await screen.findByLabelText('קוד כניסה')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: 'כניסת מנהל' }));
  expect(await screen.findByRole('heading', { name: 'כניסת מנהל' })).toBeInTheDocument();
  expect(screen.queryByText(/להרשמה/)).not.toBeInTheDocument();
});

test('עיצוב החנות: צבע, גופן ולוגו מהשרת, ונשמרים לכניסה הבאה', async () => {
  const get = jest.spyOn(axios.default ?? axios, 'get').mockResolvedValue({
    data: { slug: 'shop-a', store_name: 'חנות הבדיקה', theme: 'homely', accent_color: '#aa3300', logo_version: 'abc' },
  });
  window.history.pushState({}, '', '/shop-a');
  const { unmount } = render(<App />);
  expect(await screen.findByRole('img', { name: 'חנות הבדיקה' })).toHaveAttribute('src', `${apiUrl}/api/logo?v=abc`);
  const css = Array.from(document.styleSheets).flatMap(({ cssRules }) => Array.from(cssRules, (rule) => rule.cssText)).join('');
  expect(css).toMatch(/--accent:\s*#aa3300/);
  unmount();

  get.mockReturnValue(new Promise(() => {})); // השרת עוד לא ענה
  render(<App />);
  expect(screen.getByText('ברוכים הבאים לחנות הבדיקה').closest('[data-theme]')).toHaveAttribute('data-theme', 'homely');
  storeStorage.removeItem('look');
});

test('הכניסה נשמרת בנפרד לכל חנות', () => {
  localStorage.setItem('shop-b:token', 'b');
  storeStorage.setItem('token', 'a');
  expect(localStorage.getItem('shop-a:token')).toBe('a');
  storeStorage.removeItem('token');
  expect(storeStorage.getItem('token')).toBeNull();
  expect(localStorage.getItem('shop-b:token')).toBe('b');
});
