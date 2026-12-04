import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COUNTRIES } from '../../data/countries.js';
import { filterCountries, isCorrectAnswer, nextScore, normalize, pickNextCountry, selectionWeight, withinScoreLimit } from '../../src/quiz.js';

test('normalize ignores case, whitespace, diacritics and punctuation', () => {
  assert.equal(normalize('  ÖSTERREICH '), 'osterreich');
  assert.equal(normalize('Großbritannien'), 'grossbritannien');
  assert.equal(normalize('Guinea-Bissau'), 'guineabissau');
});

test('every country accepts its own display name', () => {
  for (const { code, name } of COUNTRIES) assert.ok(isCorrectAnswer(name, code), `${code}: ${name}`);
});

const accepted = [
  ['osterreich', 'AT'],
  ['  ÖSTERREICH ', 'AT'],
  ['USA', 'US'],
  ['Vereinigte Staaten', 'US'],
  ['Amerika', 'US'],
  ['Großbritannien', 'GB'],
  ['Vereinigtes Königreich', 'GB'],
  ['UK', 'GB'],
  ['Tschechien', 'CZ'],
  ['Tschechische Republik', 'CZ'],
  ['Elfenbeinküste', 'CI'],
  ["Côte d'Ivoire", 'CI'],
  ['Kongo', 'CD'],
  ['Kongo', 'CG'],
  ['UAE', 'AE'],
  ['Frankreih', 'FR'],
  ['Hongkong', 'HK'],
  ['Spitzbergen', 'SJ'],
  ['Färöer', 'FO'],
  ['Falkland', 'FK'],
  ['Deutschlnd', 'DE'],
  ['Moldawien', 'MD'],
  ['Moldau', 'MD'],
  ['Moldova', 'MD'],
];
for (const [input, code] of accepted) {
  test(`accepts "${input}" for ${code}`, () => assert.equal(isCorrectAnswer(input, code), true));
}

const rejected = [
  ['', 'DE'],
  ['   ', 'DE'],
  ['Atlantis', 'DE'],
  ['Iran', 'IQ'],
  ['Irak', 'IR'],
  ['Mali', 'MT'],
  ['Niger', 'NG'],
  ['Nigeria', 'NE'],
  ['Slowenien', 'SK'],
  ['Korea', 'KR'],
  ['Ira', 'IR'], // typo that fits Iran and Irak equally
  ['Ira', 'IQ'],
  ['Guam', 'GN'],
  ['Niue', 'NE'],
];
for (const [input, code] of rejected) {
  test(`rejects "${input}" for ${code}`, () => assert.equal(isCorrectAnswer(input, code), false));
}

test('the first answer sets the starting score', () => {
  assert.equal(nextScore(undefined, true), 5);
  assert.equal(nextScore(undefined, false), 3);
});

test('later answers move the score by one within 0 and 10', () => {
  assert.equal(nextScore({ score: 5 }, true), 6);
  assert.equal(nextScore({ score: 3 }, false), 2);
  assert.equal(nextScore({ score: 10 }, true), 10);
  assert.equal(nextScore({ score: 0 }, false), 0);
  assert.equal(nextScore({ score: 0 }, true), 1);
});

test('weights favor weak and never-asked countries over mastered ones', () => {
  const mastered = selectionWeight({ score: 10 });
  assert.ok(mastered > 0, 'mastered countries still come up for review');
  assert.ok(selectionWeight(undefined) > selectionWeight({ score: 5 }));
  assert.ok(selectionWeight({ score: 0 }) > selectionWeight({ score: 9 }));
  assert.ok(selectionWeight({ score: 9 }) > mastered);
});

test('pickNextCountry never repeats the previous country', () => {
  const pool = COUNTRIES.slice(0, 3);
  for (let i = 0; i < 500; i++) {
    assert.notEqual(pickNextCountry(pool, {}, pool[0].code).code, pool[0].code);
  }
});

test('pickNextCountry asks the only country left again', () => {
  const [only] = COUNTRIES;
  assert.equal(pickNextCountry([only], {}, only.code), only);
});

test('withinScoreLimit leaves out countries above the limit, never the new ones', () => {
  const entry = (score) => ({ score, seen: 3, correct: 2, lastSeen: '2026-11-01T10:00:00Z' });
  const progress = { DE: entry(10), FR: entry(8), ES: entry(7), PT: entry(0) };
  const codes = (maxScore) => withinScoreLimit(COUNTRIES, progress, maxScore).map((country) => country.code);
  assert.equal(codes(undefined).length, COUNTRIES.length);
  const upToSeven = codes(7);
  for (const code of ['ES', 'PT', 'IT']) assert.ok(upToSeven.includes(code), code);
  for (const code of ['DE', 'FR']) assert.ok(!upToSeven.includes(code), code);
  assert.ok(!codes(0).includes('ES') && codes(0).includes('PT') && codes(0).includes('IT'));
});

test('filterCountries combines regions and levels', () => {
  const codes = (filters) => filterCountries(COUNTRIES, filters).map((country) => country.code);
  assert.equal(codes().length, COUNTRIES.length);
  assert.equal(codes({}).length, COUNTRIES.length);

  const southAmerica = codes({ regions: ['SA'] });
  assert.ok(southAmerica.includes('BR') && southAmerica.includes('FK') && !southAmerica.includes('DE'));

  const easySouthAmerica = codes({ regions: ['SA'], levels: ['easy'] });
  assert.deepEqual(easySouthAmerica.sort(), ['AR', 'BR', 'CL', 'CO', 'PE', 'VE']);

  const hardOrEasyEurope = codes({ regions: ['EU', 'ME'], levels: ['easy', 'hard'] });
  assert.ok(hardOrEasyEurope.includes('DE') && hardOrEasyEurope.includes('FO') && hardOrEasyEurope.includes('TR'));
  assert.ok(!hardOrEasyEurope.includes('SK'));

  assert.deepEqual(codes({ regions: [] }), []);
  assert.deepEqual(codes({ regions: ['AN'], levels: ['easy'] }), []);
});

test('pickNextCountry follows the weights and stays inside the pool', () => {
  const [weak, strong] = COUNTRIES;
  const progress = { [weak.code]: { score: 0 }, [strong.code]: { score: 10 } };
  const counts = { [weak.code]: 0, [strong.code]: 0 };
  for (let i = 0; i < 2000; i++) counts[pickNextCountry([weak, strong], progress, null).code]++;
  assert.ok(counts[weak.code] > counts[strong.code] * 5);
  assert.ok(counts[strong.code] > 0);
});
