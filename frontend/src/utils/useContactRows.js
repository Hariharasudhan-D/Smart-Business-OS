import { useMemo, useState } from 'react';

export function useContactRows(contacts, transactions, contactKey, transactionKey) {
  const [search, setSearch] = useState('');
  const stats = useMemo(() => {
    const totals = new Map();
    for (const transaction of transactions) {
      const key = transaction[transactionKey];
      const entry = totals.get(key) ?? { orders: 0, spent: 0, last: null };
      entry.orders++;
      entry.spent += transaction.total;
      if (!entry.last || transaction.date > entry.last) entry.last = transaction.date;
      totals.set(key, entry);
    }
    return totals;
  }, [transactions, transactionKey]);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.email.toLowerCase().includes(q),
    );
  }, [contacts, search]);

  const rows = useMemo(() => matches.map((contact) => ({
    contact, orders: 0, spent: 0, last: null, ...stats.get(contact[contactKey]),
  })), [matches, stats, contactKey]);
  return { rows, search, setSearch };
}
