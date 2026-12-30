import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axios from 'axios';
import StoreDesign from './StoreDesign';
import { readLogo } from '../logoFile';
import { StoreContext } from '../storeContext';

jest.mock('../logoFile', () => ({ readLogo: jest.fn() }));

afterEach(() => jest.restoreAllMocks());

const Screen = ({ saved }) => {
  const [store, setStore] = useState({ store_name: 'חנות', theme: 'clean', accent_color: null, logo_version: 'old', ...saved });
  const [draft, setDraft] = useState(null);
  const updateStore = (changes) => setStore((current) => ({ ...current, ...changes }));
  return (
    <MemoryRouter>
      <StoreContext.Provider value={{ ...store, updateStore }}>
        <StoreDesign draft={draft} onDraftChange={setDraft} />
      </StoreContext.Provider>
    </MemoryRouter>
  );
};
const preview = () => document.querySelector('.design-preview');
const saveButton = () => screen.getByRole('button', { name: 'שמירת העיצוב' });

test('בחירה משנה את התצוגה המקדימה, ונשמרת רק בלחיצה', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: [] });
  const put = jest.spyOn(axios, 'put').mockResolvedValue({ data: { theme: 'homely', accent_color: '#1a6b35', logo_version: null } });
  render(<Screen />);
  expect(saveButton()).toBeDisabled();

  fireEvent.click(screen.getByRole('radio', { name: /ביתי/ }));
  fireEvent.click(screen.getByRole('radio', { name: 'ירוק' }));
  fireEvent.click(screen.getByRole('button', { name: 'הסרת הלוגו' }));
  expect(preview()).toHaveAttribute('data-theme', 'homely');
  expect(preview().style.getPropertyValue('--accent')).toBe('#1a6b35');
  expect(preview().querySelector('.site-logo')).toBeNull();
  expect(screen.getByText('יש שינויים שלא נשמרו')).toBeInTheDocument();
  expect(put).not.toHaveBeenCalled();

  fireEvent.click(saveButton());
  expect(await screen.findByText('העיצוב נשמר ומוצג בחנות')).toBeInTheDocument();
  expect(put.mock.calls[0][1]).toEqual({ theme: 'homely', accentColor: '#1a6b35', logo: null });
  expect(saveButton()).toBeDisabled();
});

test('ביטול, חזרה לבחירה הקודמת ושגיאה', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: [] });
  const put = jest.spyOn(axios, 'put').mockRejectedValue({ response: { data: { message: 'שגיאה מהשרת' } } });
  render(<Screen />);
  fireEvent.click(screen.getByRole('radio', { name: /צבעוני/ }));
  fireEvent.click(screen.getByRole('button', { name: 'ביטול השינויים' }));
  expect(preview()).toHaveAttribute('data-theme', 'clean');
  fireEvent.click(screen.getByRole('radio', { name: /צבעוני/ }));
  fireEvent.click(screen.getByRole('radio', { name: /נקי ומהיר/ }));
  expect(saveButton()).toBeDisabled();

  // שגיאה לא מוחקת את הבחירה, ולוגו שלא השתנה לא נשלח
  fireEvent.click(screen.getByRole('radio', { name: /צבעוני/ }));
  fireEvent.click(saveButton());
  expect(await screen.findByText('שגיאה מהשרת')).toBeInTheDocument();
  expect(put.mock.calls[0][1].logo).toBeUndefined();
  expect(screen.getByRole('radio', { name: /צבעוני/ })).toBeChecked();
  await waitFor(() => expect(saveButton()).toBeEnabled());

  readLogo.mockRejectedValue(new Error('קובץ לא מתאים'));
  fireEvent.change(screen.getByLabelText('קובץ לוגו'), { target: { files: [new File(['x'], 'a.svg')] } });
  expect(await screen.findByText('קובץ לא מתאים')).toBeInTheDocument();
});

test('צבע שנבחר בזמן שהלוגו נטען לא נעלם', async () => {
  jest.spyOn(axios, 'get').mockResolvedValue({ data: [] });
  const put = jest.spyOn(axios, 'put').mockResolvedValue({ data: {} });
  let finish;
  readLogo.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  render(<Screen />);
  fireEvent.change(screen.getByLabelText('קובץ לוגו'), { target: { files: [new File(['x'], 'a.png')] } });
  fireEvent.click(screen.getByRole('radio', { name: 'ירוק' }));
  await act(async () => finish('data:image/webp;base64,QUJD'));
  expect(preview().querySelector('.site-logo')).toHaveAttribute('src', 'data:image/webp;base64,QUJD');
  fireEvent.click(saveButton());
  expect(put.mock.calls[0][1]).toEqual({ theme: 'clean', accentColor: '#1a6b35', logo: 'QUJD' });
  await screen.findByText('העיצוב נשמר ומוצג בחנות');
});
