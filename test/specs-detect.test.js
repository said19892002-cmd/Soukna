// Teste le catalogue enrichi (voitures, motos, téléphones, PC, TV)
// et la détection automatique de carburant / boîte / finition depuis une version libre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECS } from '../src/specs.js';
import { detectFromVersion, detectBrandModel } from '../src/attrs-nlp.js';

test('SPECS : au moins 40 marques et 300 modèles de voitures', () => {
  const brands = Object.keys(SPECS.cars);
  const models = brands.reduce((n, b) => n + Object.keys(SPECS.cars[b]).length, 0);
  assert.ok(brands.length >= 40, `attendu ≥ 40 marques, trouvé ${brands.length}`);
  assert.ok(models >= 300, `attendu ≥ 300 modèles, trouvé ${models}`);
});

test('SPECS : chaque modèle voiture porte des trims', () => {
  const peugeot208 = SPECS.cars.peugeot['208'];
  assert.ok(Array.isArray(peugeot208.trims));
  assert.ok(peugeot208.trims.includes('Allure'));
  assert.ok(peugeot208.trims.includes('GT Line'));
});

test('SPECS : catalogue motos avec marques et cylindrées', () => {
  const brands = Object.keys(SPECS.motos);
  assert.ok(brands.length >= 15, `attendu ≥ 15 marques motos, trouvé ${brands.length}`);
  assert.ok(SPECS.motos.yamaha['MT-07'].cc === 689);
  assert.ok(SPECS.motos.honda['PCX 125'].cc === 125);
  assert.ok(SPECS.motos.piaggio['Vespa Primavera 125'].type === 'scooter');
});

test('SPECS : catalogue téléphones enrichi (iPhones anciens, série A complète)', () => {
  // iPhones depuis 2014 jusqu'à 2024
  assert.ok(SPECS.smartphones.apple['iPhone 6']);
  assert.ok(SPECS.smartphones.apple['iPhone 16']);
  // Samsung Galaxy A du A01 au A55
  assert.ok(SPECS.smartphones.samsung['Galaxy A55']);
  assert.ok(SPECS.smartphones.samsung['Galaxy A14']);
  assert.ok(SPECS.smartphones.samsung['Galaxy S22 Ultra']);
  // Xiaomi / Redmi / Poco
  assert.ok(SPECS.smartphones.xiaomi['Redmi Note 13 Pro+']);
  assert.ok(SPECS.smartphones.xiaomi['Poco X6 Pro']);
});

test('SPECS : catalogue PC et TV disponibles', () => {
  assert.ok(Object.keys(SPECS.computers).length >= 10);
  assert.ok(SPECS.computers.apple['MacBook Pro 14 M3']);
  assert.ok(Object.keys(SPECS.tv).length >= 5);
  assert.ok(SPECS.tv.samsung['QN90C']);
});

test('detectFromVersion : Peugeot 208 1.6 HDi 92 ch Allure', () => {
  const r = detectFromVersion('1.6 HDi 92 ch Allure', { brand: 'peugeot', model: '208' });
  assert.equal(r.fuel, 'diesel');
  assert.equal(r.trim, 'Allure');
  assert.equal(r.engineLabel, '1.6 HDi 92 ch');
});

test('detectFromVersion : Golf 7 2.0 TDI DSG GTD → diesel + auto + trim', () => {
  const r = detectFromVersion('2.0 TDI DSG GTD', { brand: 'volkswagen', model: 'Golf' });
  assert.equal(r.fuel, 'diesel');
  assert.equal(r.gearbox, 'auto');
  assert.equal(r.trim, 'GTD');
});

test('detectFromVersion : Clio E-Tech Techno → hybride + trim Techno', () => {
  const r = detectFromVersion('E-Tech 140 Techno', { brand: 'renault', model: 'Clio' });
  assert.equal(r.fuel, 'hybrid');
  assert.equal(r.trim, 'Techno');
});

test('detectFromVersion : BMW 320d M Sport → diesel + auto + trim M Sport', () => {
  const r = detectFromVersion('320d M Sport', { brand: 'bmw', model: 'Série 3' });
  assert.equal(r.fuel, 'diesel');
  assert.equal(r.gearbox, 'auto');
  assert.equal(r.trim, 'M Sport');
});

test('detectFromVersion : Mercedes Classe C 220 d Avantgarde → diesel + auto + trim', () => {
  const r = detectFromVersion('220 d Avantgarde', { brand: 'mercedes', model: 'Classe C' });
  assert.equal(r.fuel, 'diesel');
  assert.equal(r.gearbox, 'auto');
  assert.equal(r.trim, 'Avantgarde');
});

test('detectFromVersion : Audi A4 2.0 TDI S Line → diesel + trim S Line', () => {
  const r = detectFromVersion('2.0 TDI S Line', { brand: 'audi', model: 'A4' });
  assert.equal(r.fuel, 'diesel');
  assert.equal(r.trim, 'S Line');
});

test('detectFromVersion : Dacia Logan 1.5 dCi Stepway → diesel + trim Stepway', () => {
  const r = detectFromVersion('1.5 dCi Stepway', { brand: 'dacia', model: 'Logan' });
  assert.equal(r.fuel, 'diesel');
  assert.equal(r.trim, 'Stepway');
});

test('detectFromVersion : Kia Sportage 1.6 T-GDi GT Line → essence + trim GT Line', () => {
  const r = detectFromVersion('1.6 T-GDi GT Line', { brand: 'kia', model: 'Sportage' });
  assert.equal(r.fuel, 'essence');
  assert.equal(r.trim, 'GT Line');
});

test('detectFromVersion : Toyota Yaris Hybrid 116 Dynamic → hybride + trim Dynamic', () => {
  const r = detectFromVersion('Hybrid 116 Dynamic', { brand: 'toyota', model: 'Yaris' });
  assert.equal(r.fuel, 'hybrid');
  assert.equal(r.trim, 'Dynamic');
});

test('detectFromVersion : Tesla Model 3 → électrique (via mot-clef)', () => {
  const r = detectFromVersion('Model 3');
  assert.equal(r.fuel, 'electric');
});

test('detectFromVersion : texte vide → objet vide', () => {
  assert.deepEqual(detectFromVersion(''), {});
  assert.deepEqual(detectFromVersion(null), {});
});

test('detectFromVersion : jamais de faux positif sur « Rio » (modèle Kia seul)', () => {
  const r = detectFromVersion('Rio', { brand: 'kia', model: 'Rio' });
  // Rio seul : aucune info à déduire, donc pas de fuel/gearbox/trim.
  assert.equal(r.fuel, undefined);
  assert.equal(r.trim, undefined);
});

test('detectBrandModel : « Golf 7 diesel » → VW Golf', () => {
  const r = detectBrandModel('Golf 7 diesel');
  assert.equal(r.brand, 'volkswagen');
  assert.equal(r.model, 'Golf');
});

test('detectBrandModel : « iPhone 13 Pro bleu » → Apple iPhone 13 Pro (catégorie smartphones)', () => {
  const r = detectBrandModel('iPhone 13 Pro bleu', 'smartphones');
  assert.equal(r.brand, 'apple');
  assert.equal(r.model, 'iPhone 13 Pro');
});

test('detectBrandModel : préfère le modèle le plus long (Classe C → pas C)', () => {
  const r = detectBrandModel('Mercedes Classe C 220 d');
  assert.equal(r.brand, 'mercedes');
  assert.equal(r.model, 'Classe C');
});

test('detectBrandModel : catégorie motos reconnaît MT-07', () => {
  const r = detectBrandModel('Yamaha MT-07 2022', 'motos');
  assert.equal(r.brand, 'yamaha');
  assert.equal(r.model, 'MT-07');
});
