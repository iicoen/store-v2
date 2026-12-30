import { render, screen } from '@testing-library/react';

// שם החנות נקרא מהכתובת בזמן הטעינה, ולכן קובעים אותה לפני שטוענים את האתר
window.history.pushState({}, '', '/shop-a');
const axios = require('axios');
const App = require('./App').default;
const { default: apiUrl } = require('./config');
const { default: storeStorage } = require('./storeStorage');

afterEach(() => jest.restoreAllMocks());

test('דף הבית מציג כותרת וכפתור התחלת קנייה', async () => {
  const get = jest.spyOn(axios.default ?? axios, 'get').mockResolvedValue({ data: {} });
  render(<App />);
  expect(screen.getByText('ברוכים הבאים לחווית קניות חדשה')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'התחילו לקנות עכשיו' })).toBeInTheDocument();
  expect(get).toHaveBeenCalledWith(apiUrl);
  expect(apiUrl).toMatch(/\/stores\/shop-a$/);
});

test('חנות שלא קיימת מציגה הודעה', async () => {
  jest.spyOn(axios.default ?? axios, 'get').mockRejectedValue({ response: { status: 404 } });
  render(<App />);
  expect(await screen.findByText('החנות לא נמצאה')).toBeInTheDocument();
});

test('הכניסה נשמרת בנפרד לכל חנות', () => {
  localStorage.setItem('shop-b:token', 'b');
  storeStorage.setItem('token', 'a');
  expect(localStorage.getItem('shop-a:token')).toBe('a');
  storeStorage.removeItem('token');
  expect(storeStorage.getItem('token')).toBeNull();
  expect(localStorage.getItem('shop-b:token')).toBe('b');
});
