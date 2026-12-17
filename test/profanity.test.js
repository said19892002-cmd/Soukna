// Filtre anti-grossièretés : ce qui doit être bloqué, et ce qui doit passer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findBadWord } from '../src/profanity.js';

const BAD = ['ya 9a7ba', '9A7BA', 'k@hba', 'z.e.b.i', 'z e b i', 'zebbbi', 'nayek', 'mnayek', 'ya mibon', 'ya zamel', 'kosomek', 'nikomek', 'n1k', 'sorm', 'wled el 9a7ba', 'khra 3lik',
  'yal3an bouk', 'fils de pute', 'pute', 'salope', 'enculé', 'ta gueule', 'fdp', 'nique ta mère', 'connard', 'shit', 'fuck you', 'f*ck', 'bitch', 'b1tch', 'm.e.r.d.e',
  'قحبة', 'ق ح ب ة', 'زبي', 'نيك', 'كسمك', 'شرموط', 'يلعن بو', 'ولد القحبة', 'طحان', 'منيوك', 'عرص', 'ya 7mar', 'ya bhim', 'zab', 'zok', '3asba', 'ka🤬hba', 'قحـــبة'];
const OK = ['Nike Air Max 42', 'chaussures Nike', 'Kosta Boda vase', 'zabadi', 'iPhone 13 128 Go', 'Golf 7 TDI', 'Kahraba sayara', 'appartement S+2 à Tunis', 'vends vélo', 'Kia Picanto',
  'ma voiture est très propre', 'constitution', 'assiette', 'PDG', 'Peugeot 208', 'télévision Samsung', 'ballon de foot', 'Kaaba photo', 'ordinateur portable HP', 'terrain à Nabeul',
  'cocker anglais chiot', 'الكعبة', 'كلب للبيع', 'كرهبة نظيفة', 'شقة للكراء', 'hammamet', 'sousse', 'bit nom kamla', 'Pédale de vélo', 'pédalo', 'Dickens livres', 'Kosovo'];
test('les grossièretés sont bloquées, même déguisées', () => assert.deepEqual(BAD.filter((t) => !findBadWord(t)), []));
test('les phrases normales passent', () => assert.deepEqual(OK.filter((t) => findBadWord(t)).map((t) => `${t} → ${findBadWord(t)}`), []));
