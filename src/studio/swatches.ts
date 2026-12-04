/** Small CSS previews for shop rows, keyed by item id (rooms use `room.<id>`). */
const WOOD = 'linear-gradient(135deg, #b07d4f, #7a4b26 55%, #c08a58)';
const DARK_WOOD = 'linear-gradient(135deg, #6b4128, #3b2214 55%, #7a4a2e)';
const GOLD = 'linear-gradient(135deg, #f7e08a, #b8862b 35%, #fff1b0 55%, #a8761c 80%)';
const CORK = 'radial-gradient(circle at 30% 30%, #c79a62 0 8%, transparent 9%), #b98a55';
const PAPER = (color: string) => `linear-gradient(160deg, ${color}, #e8e2d6)`;

const SWATCHES: Record<string, string> = {
  'room.kitchen': 'linear-gradient(90deg, #e9e3d4 30%, #f4f6f7 30% 70%, #e9e3d4 70%)',
  'room.corkboard': CORK,
  'room.gallery': 'linear-gradient(#f4f1ea 72%, #b07d4f 72%)',
  'room.museum': 'linear-gradient(#7a2129 72%, #3b2a22 72%)',

  'kitchen.base.old': 'linear-gradient(90deg, #c9a46e 25%, #efe6cf 25% 75%, #c9a46e 75%)',
  'kitchen.base.white': 'linear-gradient(90deg, #f3f1ec 25%, #ffffff 25% 75%, #f3f1ec 75%)',
  'kitchen.base.retro': 'linear-gradient(90deg, #f6dfa0 25%, #9fd8c9 25% 75%, #f6dfa0 75%)',
  'kitchen.base.steel': 'linear-gradient(90deg, #3d4248 25%, #c3c9cf 25% 75%, #3d4248 75%)',
  'kitchen.holder.button': 'radial-gradient(circle, #d62839 0 30%, #fff 32%)',
  'kitchen.holder.clear-tape': 'linear-gradient(#fff 35%, #e7f0f5 35% 65%, #fff 65%)',
  'kitchen.holder.washi': 'repeating-linear-gradient(45deg, #ff9fb3 0 6px, #ffd666 6px 12px)',
  'kitchen.holder.heart': 'radial-gradient(circle, #e0245e 0 32%, #fff 34%)',
  'kitchen.holder.star': `radial-gradient(circle, transparent 0 1px, #fff 0), ${GOLD}`,
  'kitchen.light.kitchen': '#fff6dc',
  'kitchen.light.night': 'radial-gradient(circle at 70% 30%, #ffd27a 0 12%, #1d2340 40%)',

  'corkboard.base.basic': `linear-gradient(#c9ced3, #c9ced3) 0 0 / 100% 4px no-repeat, ${CORK}`,
  'corkboard.base.pine': `linear-gradient(#e6c48f, #e6c48f) 0 0 / 100% 6px no-repeat, ${CORK}`,
  'corkboard.base.oak': `linear-gradient(#5a3a22, #5a3a22) 0 0 / 100% 8px no-repeat, ${CORK}`,
  'corkboard.base.grand': `${GOLD} 0 0 / 10px 10px no-repeat, ${CORK}`,
  'corkboard.holder.pushpin': 'radial-gradient(circle, #e63946 0 22%, #fff 24%)',
  'corkboard.holder.map':
    'radial-gradient(circle at 30% 50%, #2f80ed 0 16%, transparent 18%), radial-gradient(circle at 70% 50%, #27ae60 0 16%, #fff 18%)',
  'corkboard.holder.brass': `radial-gradient(circle, #d9a93c 0 20%, #fff 22%)`,
  'corkboard.holder.pearl': 'radial-gradient(circle at 45% 40%, #fff 0 8%, #efe7f3 14%, #cfc6d6 22%, #fff 24%)',
  'corkboard.light.room': '#fffbea',
  'corkboard.light.desk': 'radial-gradient(circle at 20% 90%, #ffd27a, #6b4a2a 70%)',
  'corkboard.light.fairy':
    'radial-gradient(circle at 20% 30%, #ffe08a 0 6%, transparent 8%), radial-gradient(circle at 50% 22%, #ffe08a 0 6%, transparent 8%), radial-gradient(circle at 80% 30%, #ffe08a 0 6%, #3a2c22 8%)',
  'corkboard.light.night': 'linear-gradient(135deg, #a7c0ff, #1d2340 70%)',

  'gallery.base.plain': 'linear-gradient(#ececea 72%, #9b9b98 72%)',
  'gallery.base.painted': 'linear-gradient(#ddd3c2 72%, #c69a6a 72%)',
  'gallery.base.whitecube': 'linear-gradient(#333 0 6%, #fbfbfa 6% 72%, #d6b48a 72%)',
  'gallery.base.loft': 'repeating-linear-gradient(#a0533b 0 7px, #e2d6c6 7px 8px)',
  'gallery.frame.thin-black':
    'linear-gradient(#fff, #fff) 4px 4px / calc(100% - 8px) calc(100% - 8px) no-repeat, #18181b',
  'gallery.frame.pine': `linear-gradient(#fff, #fff) 8px 8px / calc(100% - 16px) calc(100% - 16px) no-repeat, linear-gradient(135deg, #f1d6a6, #d6ad73)`,
  'gallery.frame.oak': `linear-gradient(#fff, #fff) 10px 10px / calc(100% - 20px) calc(100% - 20px) no-repeat, ${WOOD}`,
  'gallery.frame.float':
    'linear-gradient(#d8dde2, #d8dde2) 9px 9px / calc(100% - 18px) calc(100% - 18px) no-repeat, linear-gradient(#333, #333) 5px 5px / calc(100% - 10px) calc(100% - 10px) no-repeat, #18181b',
  'gallery.surface.print': PAPER('#ffffff'),
  'gallery.surface.thin-canvas':
    'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.08) 0 1px, transparent 1px 3px), #f6f2ea',
  'gallery.surface.wrap':
    'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.08) 0 1px, transparent 1px 3px), linear-gradient(90deg, #6aa1c9 20%, #f6f2ea 20%)',
  'gallery.light.daylight': '#fffbea',
  'gallery.light.spotlight': 'radial-gradient(circle, #fff1c8 0 30%, #2b2b30 75%)',
  'gallery.light.sunset': 'linear-gradient(135deg, #ffcf8a, #c8572a)',
  'gallery.plate.label': PAPER('#ffffff'),
  'gallery.plate.acrylic': 'linear-gradient(160deg, #3a3a40, #0d0d10)',
  'gallery.plate.aluminum': 'repeating-linear-gradient(90deg, #c7ccd1 0 2px, #b3b9bf 2px 3px)',

  'museum.base.plain': 'linear-gradient(#d8d6d2 72%, #b9b3a8 72%)',
  'museum.base.panelled': 'linear-gradient(#7a2129 60%, #f3efe6 60% 64%, #7a2129 64% 72%, #3b2a22 72%)',
  'museum.base.marble': 'linear-gradient(#efe6d6 72%, #f4f1ec 72%)',
  'museum.base.gilded': `linear-gradient(#1f3d33 66%, transparent 66%), ${GOLD}`,
  'museum.rope.plain': 'linear-gradient(transparent 45%, #c9a96e 45% 55%, transparent 55%), #fff',
  'museum.rope.velvet': 'linear-gradient(transparent 42%, #a3122a 42% 58%, transparent 58%), #fff',
  'museum.rope.royal': `linear-gradient(transparent 38%, #7d0a1c 38% 62%, transparent 62%), ${GOLD}`,
  'museum.frame.walnut': `linear-gradient(#fff, #fff) 10px 10px / calc(100% - 20px) calc(100% - 20px) no-repeat, ${DARK_WOOD}`,
  'museum.frame.gilt': `linear-gradient(#fff, #fff) 10px 10px / calc(100% - 20px) calc(100% - 20px) no-repeat, ${GOLD}`,
  'museum.frame.ornate': `linear-gradient(#fff, #fff) 12px 12px / calc(100% - 24px) calc(100% - 24px) no-repeat, repeating-radial-gradient(circle, #f7e08a 0 2px, #a8761c 2px 4px)`,
  'museum.frame.baroque': `linear-gradient(#fff, #fff) 14px 14px / calc(100% - 28px) calc(100% - 28px) no-repeat, repeating-conic-gradient(#f7e08a 0 15deg, #8a5d12 15deg 30deg)`,
  'museum.surface.fine': 'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.06) 0 1px, transparent 1px 2px), #f8f5ee',
  'museum.surface.linen': 'repeating-linear-gradient(90deg, rgb(0 0 0 / 0.1) 0 1px, transparent 1px 3px), #d9ccb3',
  'museum.surface.deep': 'linear-gradient(90deg, #111 22%, #f8f5ee 22%)',
  'museum.light.daytime': '#fffbea',
  'museum.light.spotlight': 'radial-gradient(circle, #fff1c8 0 30%, #2b2b30 75%)',
  'museum.light.double':
    'radial-gradient(circle at 30% 50%, #fff1c8 0 22%, transparent 40%), radial-gradient(circle at 70% 50%, #fff1c8 0 22%, #2b2b30 60%)',
  'museum.plate.brass': 'linear-gradient(160deg, #f0d27a, #b8862b)',
  'museum.plate.bronze': 'linear-gradient(160deg, #b0703a, #5c3419)',
  'museum.plate.goldleaf': GOLD,
};

const PAPER_SWATCHES: Record<string, string> = {
  printer: PAPER('#ffffff'),
  sketch: PAPER('#f7f1e3'),
  cardstock: PAPER('#fbf8f0'),
  laminated: 'linear-gradient(125deg, #ffffff 30%, #e6f1f8 45%, #ffffff 60%), #fff',
  art: 'radial-gradient(circle at 30% 30%, rgb(0 0 0 / 0.05) 0 1px, transparent 2px) 0 0 / 5px 5px, #f3ead6',
};

const FALLBACK = '#ffffff';

export function swatch(id: string): string {
  if (SWATCHES[id]) return SWATCHES[id];
  const paper = /^(kitchen|corkboard)\.surface\.(.+)$/.exec(id);
  return (paper && PAPER_SWATCHES[paper[2]]) || FALLBACK;
}
