import { randomUUID } from 'node:crypto';
import { PLACES } from '../shared/places.js';
import { addDays, pacificDate, weekdayOf, zonedToUtc } from '../shared/time.js';

// Demo data: 12 students, 3 groups, friendships and ~30 outings across every category.
// Times are relative to "now", so the feed is never empty.
// Returns false (and does nothing) if the database already has users.
export async function seed(db) {
  const run = async (text, params = []) => (await db.query(text, params)).rows;
  const [{ n }] = await run('select count(*)::int as n from users');
  if (n > 0) return false;

  const people = [
    ['kaushik', 'Kaushik C.', '1st year', 'EECS'],
    ['maya', 'Maya Rodriguez', '2nd year', 'Data Science'],
    ['jordan', 'Jordan Lee', '2nd year', 'Economics'],
    ['priya', 'Priya Shah', '2nd year', 'Computer Science'],
    ['alex', 'Alex Nguyen', '1st year', 'Molecular & Cell Biology'],
    ['sam', 'Sam Kim', '1st year', null],
    ['dev', 'Dev Patel', '3rd year', 'Mechanical Engineering'],
    ['ana', 'Ana Torres', '1st year', 'Cognitive Science'],
    ['ben', 'Ben Wu', '2nd year', 'Statistics'],
    ['chloe', 'Chloe Han', '3rd year', 'Architecture'],
    ['noah', 'Noah Park', '1st year', 'Physics'],
    ['lily', 'Lily Chen', '4th year', 'Public Health'],
  ];
  const u = {};
  for (const [key, name, year, major] of people) {
    const [row] = await run(
      'insert into users (email, name, year, major) values ($1, $2, $3, $4) returning id',
      [`${key}@berkeley.edu`, name, year, major],
    );
    u[key] = row.id;
  }

  const g = {};
  const groups = [
    ['floor', 'Unit 2, Floor 4', 'K7PQ2X', ['kaushik', 'maya', 'jordan', 'priya', 'sam', 'ana', 'noah']],
    ['foothill', 'Foothill Building B', 'FH8B4M', ['ben', 'kaushik', 'chloe', 'lily', 'dev']],
    ['cs61a', 'CS 61A study crew', 'CS61AA', ['priya', 'kaushik', 'alex', 'ana', 'dev', 'noah']],
  ];
  for (const [key, name, code, members] of groups) {
    const [row] = await run(
      'insert into groups (name, invite_code, created_by) values ($1, $2, $3) returning id',
      [name, code, u[members[0]]],
    );
    g[key] = row.id;
    for (const [i, m] of members.entries()) {
      await run(
        `insert into group_members (group_id, user_id, role, joined_at) values ($1, $2, $3, now() - interval '30 days' + $4 * interval '1 hour')`,
        [row.id, u[m], i === 0 ? 'admin' : 'member', i],
      );
    }
  }

  const accepted = [
    ['kaushik', 'jordan'], ['kaushik', 'priya'], ['kaushik', 'maya'], ['kaushik', 'ana'], ['kaushik', 'ben'],
    ['kaushik', 'chloe'], ['maya', 'jordan'], ['maya', 'priya'], ['maya', 'alex'], ['jordan', 'alex'],
    ['priya', 'alex'], ['jordan', 'priya'], ['ben', 'chloe'], ['maya', 'ana'], ['lily', 'chloe'],
  ];
  for (const [a, b] of accepted) {
    await run(
      `insert into friendships (requester_id, addressee_id, status, accepted_at) values ($1, $2, 'accepted', now())`,
      [u[a], u[b]],
    );
  }
  for (const [a, b] of [['alex', 'kaushik'], ['sam', 'kaushik'], ['kaushik', 'dev']]) {
    await run('insert into friendships (requester_id, addressee_id) values ($1, $2)', [u[a], u[b]]);
  }

  const today = pacificDate();
  const todayDow = weekdayOf(today);
  const place = (name) => PLACES.find((p) => p.name === name) || { name, lat: null, lng: null };
  // when: ['in', minutes] | ['day', offsetDays, 'HH:MM'] | ['dow', 0-6, 'HH:MM'] (next such weekday, today included)
  const resolve = (when) => {
    if (when[0] === 'in') return new Date(Date.now() + when[1] * 60000);
    const offset = when[0] === 'day' ? when[1] : (when[1] - todayDow + 7) % 7;
    let at = zonedToUtc(addDays(today, offset), when[2]);
    // Already more than an hour ago today: push it a day (or a week) on so it still shows up.
    if (at.getTime() < Date.now() - 3600000) at = zonedToUtc(addDays(today, offset + (when[0] === 'day' ? 1 : 7)), when[2]);
    return at;
  };

  const insertOuting = async (o, at, seriesId = null) => {
    const p = place(o.place);
    const [row] = await run(
      `insert into outings (host_id, what, category, place_name, lat, lng, starts_at, expected_size, hard_limit,
         is_public, share_with_friends, estimated_cost, repeat_days, series_id, requires_approval)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::int[], $14, $15) returning id`,
      [u[o.host], o.what, o.cat, o.placeLabel || p.name, p.lat, p.lng, at.toISOString(), o.size, Boolean(o.hard),
        !o.friends && !o.groups, Boolean(o.friends), o.cost ?? null, `{${(o.repeat || []).join(',')}}`, seriesId,
        Boolean(o.approve)],
    );
    for (const key of o.groups || []) {
      await run('insert into outing_groups (outing_id, group_id) values ($1, $2)', [row.id, g[key]]);
    }
    for (const [i, who] of [o.host, ...(o.going || [])].entries()) {
      await run(
        `insert into outing_members (outing_id, user_id, status, joined_at) values ($1, $2, 'joined', now() - interval '1 day' + $3 * interval '1 minute')`,
        [row.id, u[who], i],
      );
    }
    for (const who of o.requested || []) {
      await run(`insert into outing_members (outing_id, user_id, status) values ($1, $2, 'requested')`, [row.id, u[who]]);
    }
  };

  const outings = [
    { host: 'kaushik', what: 'Boba run on Telegraph', cat: 'Food', place: 'Asha Tea House', when: ['day', 0, '20:00'], size: 6, hard: true, cost: 6, friends: true, groups: ['floor'], going: ['maya', 'jordan', 'priya'] },
    { host: 'maya', what: 'Target run on Shattuck', cat: 'Errands', place: 'Target Berkeley Central', when: ['day', 0, '18:30'], size: 4, hard: true, cost: 0, going: ['jordan'] },
    { host: 'jordan', what: 'South Bay trip to Santana Row', cat: 'Trips', place: 'Santana Row', placeLabel: 'Santana Row (leaving from Unit 2, by car)', when: ['dow', 6, '10:00'], size: 4, hard: true, cost: 15, going: ['priya', 'ben'] },
    { host: 'priya', what: 'CS 61A problem set grind', cat: 'Study', place: 'Moffitt Library', placeLabel: 'Moffitt Library, 4th floor', when: ['day', 0, '19:00'], size: 8, cost: 0, going: ['kaushik', 'alex', 'ana', 'dev', 'noah'] },
    { host: 'alex', what: 'Morning run up Fire Trail', cat: 'Active', place: 'Memorial Stadium', when: ['day', 1, '07:00'], size: 6, hard: true, cost: 0, going: ['sam', 'noah'] },
    { host: 'sam', what: 'Board games and pizza', cat: 'Social', place: 'Unit 2 lounge', when: ['dow', 5, '21:00'], size: 11, hard: true, cost: 5, going: ['maya', 'jordan', 'priya', 'ana', 'noah', 'kaushik'] },
    { host: 'jordan', what: 'Late-night ramen run', cat: 'Food', place: 'Ramen Shop', when: ['dow', 5, '23:00'], size: 6, cost: 18, groups: ['floor'], going: ['kaushik', 'maya', 'priya', 'sam'] },
    { host: 'sam', what: 'Movie night in the lounge', cat: 'Social', place: 'Unit 2 lounge', when: ['dow', 6, '20:00'], size: 10, cost: 0, groups: ['floor'], going: ['maya', 'jordan', 'priya', 'ana', 'noah', 'kaushik'] },
    { host: 'maya', what: 'Data 8 study session', cat: 'Study', place: 'Moffitt Library', when: ['dow', 0, '14:00'], size: 6, hard: true, cost: 0, going: ['jordan', 'priya', 'ana'] },
    { host: 'maya', what: 'Lunch at Crossroads', cat: 'Food', place: 'Crossroads Dining', when: ['dow', 4, '12:30'], size: 4, going: ['kaushik', 'jordan'] },
    { host: 'maya', what: 'Ferry to SF Ferry Building', cat: 'Trips', place: 'SF Ferry Building', placeLabel: 'SF Ferry Building (leaving from Downtown Berkeley BART)', when: ['dow', 6, '11:00'], size: 6, hard: true, cost: 12, friends: true, going: ['jordan', 'priya', 'alex', 'kaushik'] },
    { host: 'ben', what: 'Costco run, splitting a Zipcar', cat: 'Errands', place: 'Costco Richmond', when: ['day', 1, '16:00'], size: 4, hard: true, cost: 8, going: ['chloe'] },
    { host: 'chloe', what: 'Sketching at the Marina', cat: 'Other', place: 'Berkeley Marina', when: ['dow', 0, '10:00'], size: 5, cost: 0, friends: true, going: ['ben'] },
    { host: 'lily', what: 'Cal game watch party', cat: 'Events', place: 'Haas Pavilion', when: ['dow', 6, '17:00'], size: 12, cost: 10, going: ['chloe', 'dev', 'ben'] },
    { host: 'dev', what: 'Indian Rock sunset hike', cat: 'Active', place: 'Indian Rock Park', when: ['day', 1, '16:30'], size: 8, cost: 0, going: ['alex', 'lily'] },
    { host: 'noah', what: 'Late dinner at Cafe 3', cat: 'Food', place: 'Cafe 3', when: ['in', 45], size: 4, going: ['sam'] },
    { host: 'ana', what: 'Coffee and midterm review', cat: 'Study', place: 'MLK Student Union', when: ['in', 20], size: 5, cost: 0, going: ['maya'] },
    { host: 'ben', what: "Trader Joe's grocery run", cat: 'Errands', place: "Trader Joe's", when: ['day', 1, '11:00'], size: 3, hard: true, cost: 0 },
    { host: 'chloe', what: 'BAMPFA free first Thursday', cat: 'Events', place: 'BAMPFA', when: ['dow', 4, '18:00'], size: 6, cost: 0, going: ['lily'] },
    { host: 'lily', what: 'Tilden picnic', cat: 'Social', place: 'Tilden Regional Park', when: ['dow', 0, '12:00'], size: 10, hard: true, cost: 5, approve: true, going: ['chloe'], requested: ['dev'] },
    { host: 'dev', what: '61A exam prep with past papers', cat: 'Study', place: 'Soda Hall', when: ['day', 1, '19:00'], size: 8, cost: 0, groups: ['cs61a'], going: ['priya', 'noah'] },
    { host: 'ben', what: 'Foothill floor dinner', cat: 'Food', place: 'Foothill Dining', when: ['day', 0, '18:00'], size: 8, groups: ['foothill'], going: ['chloe', 'lily'] },
    { host: 'kaushik', what: 'IKEA trip for dorm stuff', cat: 'Errands', place: 'IKEA Emeryville', when: ['dow', 6, '13:00'], size: 4, hard: true, cost: 10, going: ['ben'], approve: true, requested: ['noah'] },
    { host: 'alex', what: 'Pickup basketball at the RSF', cat: 'Active', place: 'Recreational Sports Facility', when: ['day', 0, '21:00'], size: 10, cost: 0, going: ['dev', 'noah', 'jordan'] },
    { host: 'chloe', what: 'Thrifting on Telegraph', cat: 'Other', place: 'Sproul Plaza', when: ['dow', 6, '14:00'], size: 5, going: ['lily', 'maya'] },
    { host: 'noah', what: 'Concert at the Greek, grabbing seats together', cat: 'Events', place: 'Greek Theatre', when: ['dow', 5, '19:30'], size: 6, hard: true, cost: 45, going: ['sam', 'ana'] },
    { host: 'lily', what: 'Yogurt Park after class', cat: 'Food', place: 'Yogurt Park', when: ['day', 1, '15:00'], size: 5, cost: 6, going: ['chloe'] },
  ];
  for (const o of outings) await insertOuting(o, resolve(o.when));

  // A repeating outing: one row per matching date over the next 4 weeks, linked by series_id.
  const gym = { host: 'priya', what: 'Gym session at the RSF', cat: 'Active', place: 'Recreational Sports Facility', size: 4, hard: true, cost: 0, groups: ['floor'], repeat: [1, 3, 5] };
  const seriesId = randomUUID();
  let first = true;
  for (let i = 0; i < 28; i += 1) {
    const day = addDays(today, i);
    if (!gym.repeat.includes(weekdayOf(day))) continue;
    const at = zonedToUtc(day, '07:00');
    if (at.getTime() <= Date.now()) continue;
    await insertOuting({ ...gym, going: first ? ['maya', 'sam'] : [] }, at, seriesId);
    first = false;
  }
  return true;
}
