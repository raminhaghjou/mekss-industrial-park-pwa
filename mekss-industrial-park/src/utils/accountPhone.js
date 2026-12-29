/**
 * Guild and company seat accounts sign in with a username; their `phoneNumber` is an internal
 * placeholder that must never reach the screen.
 */
export const accountPhone = (account) => {
  const phone = account?.phoneNumber || '';
  return /^(guild|company)-/.test(phone) ? account?.contactPhone || account?.username || '—' : phone;
};
