// Catégories V1 et gouvernorats (partagés avec le front via /api/meta)
import { addEnglish } from './labels-en.js';
export const CATEGORIES = [
  { id: 'phones', fr: 'Téléphones & électronique', ar: 'هواتف وإلكترونيات' },
  { id: 'vehicles', fr: 'Véhicules', ar: 'سيارات ومركبات' },
  { id: 'realestate', fr: 'Immobilier', ar: 'عقارات' },
  { id: 'home', fr: 'Maison & meubles', ar: 'المنزل والأثاث' },
  { id: 'fashion', fr: 'Mode & beauté', ar: 'موضة وجمال' },
  { id: 'jobs', fr: 'Emploi & services', ar: 'شغل وخدمات' },
  { id: 'leisure', fr: 'Loisirs & sport', ar: 'ترفيه ورياضة' },
  { id: 'other', fr: 'Autres', ar: 'أخرى' },
];

export const GOVERNORATES = [
  ['tunis', 'Tunis', 'تونس'], ['ariana', 'Ariana', 'أريانة'], ['benarous', 'Ben Arous', 'بن عروس'],
  ['manouba', 'La Manouba', 'منوبة'], ['nabeul', 'Nabeul', 'نابل'], ['zaghouan', 'Zaghouan', 'زغوان'],
  ['bizerte', 'Bizerte', 'بنزرت'], ['beja', 'Béja', 'باجة'], ['jendouba', 'Jendouba', 'جندوبة'],
  ['kef', 'Le Kef', 'الكاف'], ['siliana', 'Siliana', 'سليانة'], ['sousse', 'Sousse', 'سوسة'],
  ['monastir', 'Monastir', 'المنستير'], ['mahdia', 'Mahdia', 'المهدية'], ['sfax', 'Sfax', 'صفاقس'],
  ['kairouan', 'Kairouan', 'القيروان'], ['kasserine', 'Kasserine', 'القصرين'], ['sidibouzid', 'Sidi Bouzid', 'سيدي بوزيد'],
  ['gabes', 'Gabès', 'قابس'], ['medenine', 'Médenine', 'مدنين'], ['tataouine', 'Tataouine', 'تطاوين'],
  ['gafsa', 'Gafsa', 'قفصة'], ['tozeur', 'Tozeur', 'توزر'], ['kebili', 'Kébili', 'قبلي'],
].map(([id, fr, ar]) => ({ id, fr, ar }));

export const isCategory = (c) => CATEGORIES.some((x) => x.id === c);
export const isGovernorate = (g) => GOVERNORATES.some((x) => x.id === g);
addEnglish(CATEGORIES); addEnglish(GOVERNORATES);
