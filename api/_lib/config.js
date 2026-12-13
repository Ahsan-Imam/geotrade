// Shared by the server function and the browser (display only). No secrets here.

// Alias Google repoints to the newest Flash release (2-week email notice before each swap)
export const MODEL = 'gemini-flash-latest';

// name: how the app and Gemini refer to the stock; symbol: NSE ticker for Yahoo (<symbol>.NS)
export const WATCHLIST = [
  { name: 'BPCL', symbol: 'BPCL' },
  { name: 'HPCL', symbol: 'HINDPETRO' },
  { name: 'IOC', symbol: 'IOC' },
  { name: 'INDIGO', symbol: 'INDIGO' },
  { name: 'ASIAN PAINTS', symbol: 'ASIANPAINT' },
  { name: 'BERGER PAINTS', symbol: 'BERGEPAINT' },
  { name: 'APOLLO TYRES', symbol: 'APOLLOTYRE' },
  { name: 'MRF', symbol: 'MRF' },
  { name: 'BAJAJ FINANCE', symbol: 'BAJFINANCE' },
  { name: 'LT FINANCE', symbol: 'LTF' },
  { name: 'ONGC', symbol: 'ONGC' },
  { name: 'OIL INDIA', symbol: 'OIL' },
  { name: 'ULTRATECH CEMENT', symbol: 'ULTRACEMCO' },
  { name: 'LT', symbol: 'LT' },
];

// Google News search queries, one RSS fetch each
export const TOPICS = [
  'crude oil Brent price',
  'Iran Hormuz Middle East',
  'OPEC supply',
  'India petrol diesel fuel prices',
  WATCHLIST.map(s => s.name).join(' OR '),
];
