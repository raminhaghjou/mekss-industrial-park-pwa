import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PhoneListInput } from './PhoneListInput';

let latest = [];
const Harness = ({ initial }) => {
  const [values, setValues] = useState(initial);
  latest = values;
  return <PhoneListInput label="شماره‌های نگهبانی" values={values} onChange={setValues} addLabel="افزودن شماره نگهبانی" />;
};

const typeInto = (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('PhoneListInput', () => {
  let container;
  let root;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('adds a box with «+», normalizes typed digits and removes a box', () => {
    act(() => root.render(<Harness initial={['02112345678']} />));
    expect(container.querySelectorAll('input')).toHaveLength(1);
    // A single box has nothing to remove.
    expect(container.querySelector('button[aria-label^="حذف"]')).toBeNull();

    const add = [...container.querySelectorAll('button')].find((button) => button.textContent.includes('افزودن شماره نگهبانی'));
    act(() => add.click());
    const inputs = container.querySelectorAll('input');
    expect(inputs).toHaveLength(2);

    act(() => typeInto(inputs[1], '۰۹۱۲-۱۲۳۴۵۶۷'));
    expect(latest).toEqual(['02112345678', '09121234567']);

    const remove = container.querySelector('button[aria-label="حذف شماره‌های نگهبانی ۱"]');
    act(() => remove.click());
    expect(latest).toEqual(['09121234567']);
  });

  it('stops adding at the maximum', () => {
    act(() => root.render(<Harness initial={Array.from({ length: 10 }, (_, i) => `0912000000${i}`)} />));
    const add = [...container.querySelectorAll('button')].find((button) => button.textContent.includes('افزودن'));
    expect(add.disabled).toBe(true);
  });
});
