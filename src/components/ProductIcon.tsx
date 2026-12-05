import { useState } from 'react';
import {
  Coffee,
  Cookie,
  CupSoda,
  Droplets,
  Egg,
  Flame,
  Milk,
  Package,
  ShoppingBasket,
  Sparkles,
  Wheat,
} from 'lucide-react';
import { ProductCategory } from '../types/store';

export const PRODUCT_PHOTO_PRESETS = {
  riceGrains: '/src/assets/images/prod_rice_grains_1796451860333.jpg',
  cookingOil: '/src/assets/images/prod_cooking_oil_1796451860672.jpg',
  onionSpices: '/src/assets/images/prod_onion_spices_1796451860072.jpg',
  teaSnacks: '/src/assets/images/prod_tea_snacks_1796451861422.jpg',
  eggsDairy: '/src/assets/images/prod_eggs_dairy_1796451861780.jpg',
  soapDetergent: '/src/assets/images/prod_soap_detergent_1796451862230.jpg',
} as const;

export function resolveProductImage(
  nameBn: string,
  nameEn: string,
  category: ProductCategory,
  customImageUrl?: string
): string {
  if (customImageUrl && customImageUrl.trim()) {
    return customImageUrl.trim();
  }
  const text = `${nameBn} ${nameEn}`.toLowerCase();

  if (text.includes('তেল') || text.includes('oil')) {
    return PRODUCT_PHOTO_PRESETS.cookingOil;
  }
  if (
    text.includes('পেঁয়াজ') ||
    text.includes('onion') ||
    text.includes('চিনি') ||
    text.includes('sugar') ||
    text.includes('লবণ') ||
    text.includes('salt') ||
    text.includes('মসলা') ||
    text.includes('spice')
  ) {
    return PRODUCT_PHOTO_PRESETS.onionSpices;
  }
  if (category === 'grains' || text.includes('চাল') || text.includes('আটা') || text.includes('ডাল')) {
    return PRODUCT_PHOTO_PRESETS.riceGrains;
  }
  if (category === 'dairy_eggs' || text.includes('ডিম') || text.includes('দুধ') || text.includes('egg') || text.includes('milk')) {
    return PRODUCT_PHOTO_PRESETS.eggsDairy;
  }
  if (category === 'toiletries' || text.includes('সাবান') || text.includes('হুইল') || text.includes('soap') || text.includes('detergent')) {
    return PRODUCT_PHOTO_PRESETS.soapDetergent;
  }
  if (category === 'snacks_drinks' || text.includes('চা') || text.includes('নুডলস') || text.includes('মোজো')) {
    return PRODUCT_PHOTO_PRESETS.teaSnacks;
  }
  if (category === 'oil_spices') {
    return PRODUCT_PHOTO_PRESETS.onionSpices;
  }
  return PRODUCT_PHOTO_PRESETS.riceGrains;
}

interface ProductIconProps {
  nameBn: string;
  nameEn: string;
  category: ProductCategory;
  imageUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ProductIcon({
  nameBn,
  nameEn,
  category,
  imageUrl,
  size = 'md',
}: ProductIconProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = resolveProductImage(nameBn, nameEn, category, imageUrl);
  const text = `${nameBn} ${nameEn}`.toLowerCase();

  let Icon = ShoppingBasket;
  let tone = 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';

  if (text.includes('ডিম') || text.includes('egg')) {
    Icon = Egg;
    tone = 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
  } else if (text.includes('দুধ') || text.includes('milk')) {
    Icon = Milk;
    tone = 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60';
  } else if (text.includes('চা') || text.includes('tea') || text.includes('coffee')) {
    Icon = Coffee;
    tone = 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60';
  } else if (
    text.includes('মোজো') ||
    text.includes('mojo') ||
    text.includes('drink') ||
    text.includes('পানীয়') ||
    text.includes('cola') ||
    text.includes('water') ||
    text.includes('পানি')
  ) {
    Icon = CupSoda;
    tone = 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60';
  } else if (
    text.includes('নুডলস') ||
    text.includes('noodle') ||
    text.includes('বিস্কুট') ||
    text.includes('biscuit') ||
    text.includes('চানাচুর')
  ) {
    Icon = Cookie;
    tone = 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200/80 dark:border-orange-800/60';
  } else if (text.includes('তেল') || text.includes('oil')) {
    Icon = Droplets;
    tone = 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
  } else if (
    text.includes('পেঁয়াজ') ||
    text.includes('onion') ||
    text.includes('মসলা') ||
    text.includes('spice') ||
    text.includes('মরিচ') ||
    text.includes('হলুদ')
  ) {
    Icon = Flame;
    tone = 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60';
  } else if (category === 'grains' || text.includes('চাল') || text.includes('আটা') || text.includes('ডাল')) {
    Icon = Wheat;
    tone = 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
  } else if (category === 'toiletries' || text.includes('সাবান') || text.includes('soap') || text.includes('হুইল')) {
    Icon = Sparkles;
    tone = 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-200/80 dark:border-cyan-800/60';
  } else if (category === 'oil_spices') {
    Icon = Package;
    tone = 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  } else if (category === 'snacks_drinks') {
    Icon = Cookie;
    tone = 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200/80 dark:border-orange-800/60';
  } else if (category === 'dairy_eggs') {
    Icon = Milk;
    tone = 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60';
  }

  const boxSize =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-lg' : 'h-9 w-9 rounded-lg';

  if (!imgFailed && resolvedSrc) {
    return (
      <div
        className={`relative overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shrink-0 ${boxSize}`}
      >
        <img
          src={resolvedSrc}
          alt={nameEn || nameBn}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center justify-center border shrink-0 ${boxSize} ${tone}`}
      aria-hidden="true"
    >
      <Icon className="h-4 w-4" />
    </div>
  );
}
