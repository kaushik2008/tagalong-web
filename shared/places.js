// Built-in Berkeley places: seed data, and the fallback for place search when no Google Places key is set.
export const BERKELEY = { lat: 37.8719, lng: -122.2585 };

export const PLACES = [
  { name: 'Asha Tea House', address: '2086 University Ave', lat: 37.8722, lng: -122.2687 },
  { name: 'Target Berkeley Central', address: '2187 Shattuck Ave', lat: 37.8697, lng: -122.2681 },
  { name: 'Moffitt Library', address: 'UC Berkeley', lat: 37.8726, lng: -122.2608 },
  { name: 'Doe Library', address: 'UC Berkeley', lat: 37.8722, lng: -122.2594 },
  { name: 'Main Stacks', address: 'UC Berkeley', lat: 37.8723, lng: -122.2596 },
  { name: 'Recreational Sports Facility', address: '2301 Bancroft Way', lat: 37.8686, lng: -122.2627 },
  { name: 'Memorial Stadium', address: '2227 Piedmont Ave', lat: 37.8710, lng: -122.2508 },
  { name: 'Memorial Glade', address: 'UC Berkeley', lat: 37.8732, lng: -122.2594 },
  { name: 'Sproul Plaza', address: 'UC Berkeley', lat: 37.8696, lng: -122.2590 },
  { name: 'MLK Student Union', address: '2495 Bancroft Way', lat: 37.8691, lng: -122.2598 },
  { name: 'Crossroads Dining', address: '2415 Bowditch St', lat: 37.8669, lng: -122.2563 },
  { name: 'Cafe 3', address: '2400 Durant Ave', lat: 37.8674, lng: -122.2602 },
  { name: 'Foothill Dining', address: '2700 Hearst Ave', lat: 37.8753, lng: -122.2561 },
  { name: 'Unit 2 lounge', address: '2650 Haste St', lat: 37.8659, lng: -122.2548 },
  { name: 'Unit 1 courtyard', address: '2650 Durant Ave', lat: 37.8676, lng: -122.2547 },
  { name: 'Foothill Building B', address: '2700 Hearst Ave', lat: 37.8756, lng: -122.2557 },
  { name: 'Soda Hall', address: '2599 Hearst Ave', lat: 37.8756, lng: -122.2588 },
  { name: 'Downtown Berkeley BART', address: '2160 Shattuck Ave', lat: 37.8701, lng: -122.2681 },
  { name: 'Berkeley Bowl', address: '2020 Oregon St', lat: 37.8573, lng: -122.2673 },
  { name: "Trader Joe's", address: '1885 University Ave', lat: 37.8718, lng: -122.2733 },
  { name: 'Ramen Shop', address: '5812 College Ave, Oakland', lat: 37.8464, lng: -122.2520 },
  { name: "Sliver Pizzeria", address: '2468 Telegraph Ave', lat: 37.8659, lng: -122.2588 },
  { name: 'Berkeley Thai House', address: '2511 Channing Way', lat: 37.8674, lng: -122.2585 },
  { name: 'Yogurt Park', address: '2433 Durant Ave', lat: 37.8678, lng: -122.2594 },
  { name: 'Big C trailhead', address: 'Centennial Dr', lat: 37.8745, lng: -122.2483 },
  { name: 'Berkeley Marina', address: '201 University Ave', lat: 37.8655, lng: -122.3136 },
  { name: 'Indian Rock Park', address: '950 Indian Rock Ave', lat: 37.8925, lng: -122.2727 },
  { name: 'Tilden Regional Park', address: 'Berkeley Hills', lat: 37.8947, lng: -122.2413 },
  { name: 'Zellerbach Hall', address: 'UC Berkeley', lat: 37.8691, lng: -122.2610 },
  { name: 'Greek Theatre', address: '2001 Gayley Rd', lat: 37.8737, lng: -122.2541 },
  { name: 'Haas Pavilion', address: '2227 Piedmont Ave', lat: 37.8694, lng: -122.2622 },
  { name: 'BAMPFA', address: '2155 Center St', lat: 37.8707, lng: -122.2665 },
  { name: 'Santana Row', address: 'San Jose', lat: 37.3209, lng: -121.9478 },
  { name: 'SF Ferry Building', address: 'San Francisco', lat: 37.7955, lng: -122.3937 },
  { name: 'Costco Richmond', address: '4801 Central Ave, Richmond', lat: 37.8990, lng: -122.3195 },
  { name: 'IKEA Emeryville', address: '4400 Shellmound St', lat: 37.8312, lng: -122.2925 },
];

export function searchLocalPlaces(q, limit = 6) {
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return [];
  return PLACES.filter((p) => `${p.name} ${p.address}`.toLowerCase().includes(needle))
    .slice(0, limit)
    .map((p) => ({ name: p.name, address: p.address, lat: p.lat, lng: p.lng }));
}
